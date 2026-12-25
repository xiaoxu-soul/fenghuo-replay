/* 烽火复盘原生版 · 四国引擎桥（QuickJS 内运行原始 fenghuo_bundle.js） */
var __QCUR = null;
var F_SEAT = [0, 3, 2, 1];
var KIND_BY_TYPE = ['', 'siling', 'junzhang', 'shizhang', 'lvzhang', 'tuanzhang', 'yingzhang', 'lianzhang', 'paizhang', 'gongbing', 'zhadan', 'dilei', 'junqi'];

/* 公共走法推断：如果一步棋沿铁路必须经过拐点（rt），按规则只有工兵能拐弯。 */
function __qcMoveNeedsRailTurn(board, fromId, toId) {
  var fi = board.idx[fromId], ti = board.idx[toId];
  if (fi === undefined || ti === undefined || fi === ti) return false;
  var adj = board.adj[fi] || [];
  for (var a = 0; a < adj.length; a++) if (adj[a] === ti) return false; // 公路一步可达
  var stack = [{ cur: fi, prev: -1 }], seen = {};
  while (stack.length) {
    var st = stack.pop(); var cur = st.cur, prev = st.prev;
    var key = prev + '>' + cur; if (seen[key]) continue; seen[key] = 1;
    var rn = board.railAdj[cur] || [];
    for (var k = 0; k < rn.length; k++) {
      var nb = rn[k]; if (nb === prev) continue;
      if (prev >= 0) {
        var tm = board.turns && board.turns[cur];
        var cls = tm ? tm.get(prev + ',' + nb) : undefined;
        if (cls === 'rt') continue; // 该方向必须拐弯，非工兵排除
      }
      if (nb === ti) return false; // 不拐弯即可直达
      stack.push({ cur: nb, prev: cur });
    }
  }
  return true;
}
function __qcBuildCtx(req) {
  var C = JQ.C;
  var sw = Object.assign({}, C.defaultSwitches(), {
    revealLevel: (C.REVEAL && C.REVEAL.LOSER) || 2,
    onlyGongbingCarryFlag: false, flagNeedMinesCleared: false, flagRevealOnCommanderDeath: false,
    bombCanKillFlag: true, gongbingRailTurn: true, gongbingSurviveMine: true,
    hqCapturable: true, allyEnterCamps: false, drawNoCaptureMoves: 0, stuckLose: false
  });
  var fg = new JQ.Game.Game({ mode: C.MODE.PVE4, fourMode: req.fourMode || 'allies', sw: sw });
  var cellByRC = {}, rcByCellId = {};
  for (var i = 0; i < fg.board.cells.length; i++) {
    var c = fg.board.cells[i], r = c.y - 1, cc = c.x - 1;
    cellByRC[r * 17 + cc] = c.id; rcByCellId[c.id] = { r: r, c: cc };
  }
  fg.phase = 'play'; fg.turnSeat = F_SEAT[req.seat]; fg.moveNo = req.moveNo || 0;
  fg.noCapture = 0; fg.history = []; fg.events = []; fg.result = null;
  fg.pieces = []; fg.pieceById = {}; fg.occ = new Array(fg.board.N).fill(null);
  var flagCellBySide = {};
  req.state.pieces.forEach(function (p) {
    var fs = F_SEAT[p.seat], kind = KIND_BY_TYPE[p.type];
    var cell = cellByRC[p.r * 17 + p.c];
    if (!cell || !kind) return;
    var alive = !p.dead;
    var fp = { id: 'p' + p.id, side: fs, kind: kind, cell: cell, alive: alive, hasMoved: true };
    fg.pieces.push(fp); fg.pieceById[fp.id] = fp;
    if (alive) fg.occ[fg.board.idx[cell]] = fp;
    if (kind === 'junqi') flagCellBySide[fs] = cell;
  });
  /* 关键：不得把全盘棋子军衔塞进所有座位的 knowledge（那是全明牌开挂）。
   * 这里从原始布阵 + 历史走法，按真实的“败方揭示 / 同盟共享”规则重建各座位知识；
   * 没交过手的敌方棋子始终保持未知，AI 只能像人一样从己方阵亡棋子与战果推断。 */
  var posMap = {};
  var engProofUi = {};
  (req.init || []).forEach(function (ip) { posMap[ip.r * 17 + ip.c] = ip.id; });
  function learn(obsSeat, pieceId, kind) {
    if (obsSeat === undefined || obsSeat === null || !kind) return;
    if (!fg.knowledge[obsSeat]) return;
    fg.knowledge[obsSeat].known[pieceId] = kind;
  }
  function shareTeamIntel() {
    var pairs = [[0, 2], [1, 3]];
    pairs.forEach(function (a) {
      var ka = fg.knowledge[a[0]], kb = fg.knowledge[a[1]];
      Object.assign(ka.known, kb.known); Object.assign(kb.known, ka.known);
    });
  }
  var hist = req.history || [];
  for (var hi = 0; hi < hist.length; hi++) {
    var hm = hist[hi];
    var atkUi = posMap[hm.fy * 17 + hm.fx];
    if (atkUi === undefined) continue;
    var defUi = hm.def ? posMap[hm.ty * 17 + hm.tx] : null;
    var atkJs = 'p' + atkUi;
    var defJs = (defUi !== null && defUi !== undefined) ? ('p' + defUi) : null;
    var jsAtk = F_SEAT[hm.seat];
    var atkKind = KIND_BY_TYPE[hm.typ];
    // 走法推断：只要这一步是合法的铁路拐弯（或需拐弯才能到达），该子必为工兵
    var fromCellId = cellByRC[hm.fy * 17 + hm.fx], toCellId = cellByRC[hm.ty * 17 + hm.tx];
    if (fromCellId && toCellId && __qcMoveNeedsRailTurn(fg.board, fromCellId, toCellId)) engProofUi[atkUi] = true;
    if (hm.def && defJs) {
      var jsDef = F_SEAT[hm.def.seat];
      var defKind = KIND_BY_TYPE[hm.def.typ];
      var code = hm.code;
      if (code === 1 || code === 4 || code === 6) learn(jsAtk, defJs, defKind);
      if (code === 2 || code === 5) learn(jsDef, atkJs, atkKind);
      if (code === 3) { learn(jsAtk, defJs, defKind); learn(jsDef, atkJs, atkKind); }
      if (code === 4 || code === 5) learn(jsAtk, defJs, defKind); // 挖雷/撞雷：进攻方获知该格是雷
      shareTeamIntel();
      var result = code === 6 ? 'flag' : code === 4 ? 'digMine' : code === 5 ? 'hitMine' : code === 3 ? 'mutual' : code === 2 ? 'lose' : code === 1 ? 'win' : '';
      if (result) {
        var cellId = cellByRC[hm.ty * 17 + hm.tx];
        fg.events.push({
          type: 'move', seat: jsAtk, moveNo: hi + 1,
          battle: {
            atkId: atkJs, defId: defJs, atkSide: jsAtk, defSide: jsDef,
            atkKind: atkKind, defKind: defKind, cell: cellId,
            result: result, atkDies: (code === 2 || code === 3 || code === 5), defDies: (code === 1 || code === 3 || code === 4 || code === 6)
          }
        });
      }
    }
    // 走子后的位置追踪（仅用于后续交战双方 id 对齐）
    if (hm.def) {
      if (hm.code === 1 || hm.code === 4 || hm.code === 6) { delete posMap[hm.fy * 17 + hm.fx]; posMap[hm.ty * 17 + hm.tx] = atkUi; }
      else if (hm.code === 2 || hm.code === 5) { delete posMap[hm.fy * 17 + hm.fx]; }
      else if (hm.code === 3) { delete posMap[hm.fy * 17 + hm.fx]; delete posMap[hm.ty * 17 + hm.tx]; }
    } else {
      delete posMap[hm.fy * 17 + hm.fx]; posMap[hm.ty * 17 + hm.tx] = atkUi;
    }
  }
  for (var os = 0; os < 4; os++) {
    var fs2 = F_SEAT[os];
    var aliveSeat = (req.state.status[os] === 'alive') && req.state.pieces.some(function (p) { return p.seat === os && !p.dead; });
    fg.eliminated[fs2] = !aliveSeat;
  }
  fg.__engProofUi = engProofUi;
  fg.eliminated[fg.turnSeat] = false;
  return { fg: fg, rcByCellId: rcByCellId, fs: F_SEAT[req.seat], mode: req.fourMode || 'allies' };
}
function __qcApplyMoveInference(fg, o, seat) {
  if (o && o.pieces && fg.__engProofUi) {
    o.pieces.forEach(function (p) {
      var uiId = String(p.id).replace(/^p/, '');
      if (p.side !== seat && p.alive && fg.__engProofUi[uiId] && !p.kind) p.kind = 'gongbing';
    });
  }
  return o;
}
function __qcObserveWithMoveInference(fg, seat) {
  return __qcApplyMoveInference(fg, fg.observe(seat), seat);
}
function __qcToOurs(res, ctx) {
  if (!res) return null;
  var f = res.from, t = res.to;
  if (res.move) { f = res.move.from; t = res.move.to; }
  if (f === undefined || t === undefined || f === null || t === null) return null;
  var a = ctx.rcByCellId[f], b = ctx.rcByCellId[t];
  if (!a || !b) return null;
  return { from: { r: a.r, c: a.c }, to: { r: b.r, c: b.c } };
}
function __qcEngineFenghuo(ctx) {
  var agent = new JQ.AIAgent.AIAgent({
    observe: function () { return __qcObserveWithMoveInference(ctx.fg, ctx.fs); },
    eventsSince: function (cursor) { return { events: ctx.fg.eventsSince(ctx.fs, cursor), cursor: ctx.fg.events.length }; },
    board: ctx.fg.board, seat: ctx.fs, tierKey: 'commander',
    persona: (JQ.Persona && JQ.Persona.pick) ? JQ.Persona.pick(Math.random) : null,
    rng: Math.random
  });
  agent.params.budgetMs = 1800;
  if (agent.params.budgetMs4p !== undefined) agent.params.budgetMs4p = 1800;
  var gen = agent.think(), guard = Date.now() + 4500;
  while (true) {
    var r = gen.next();
    if (r.done) return r.value || null;
    if (Date.now() > guard) return null;
  }
}
function __qcEngineLiaoyuan(ctx) {
  try { if (JQ.Liaoyuan && JQ.Liaoyuan.init) JQ.Liaoyuan.init({ C: JQ.C, Rules: JQ.Rules }); } catch (_) {}
  var origObs = ctx.fg.observe;
  ctx.fg.observe = function (seat) { return __qcApplyMoveInference(ctx.fg, origObs.call(ctx.fg, seat), seat); };
  try { return JQ.Liaoyuan.choose(ctx.fg, ctx.fs, { budgetMs: 1800, depth: 7, qdepth: 1 }); }
  finally { ctx.fg.observe = origObs; }
}
function __qcStartXinghuo(cur) {
  var agent = new JQ.Xinghuo.FourAgent({
    observe: function () { return __qcObserveWithMoveInference(cur.ctx.fg, cur.ctx.fs); },
    eventsSince: function (cursor) { return cur.ctx.fg.eventsSince(cur.ctx.fs, cursor); },
    seat: cur.ctx.fs, rng: Math.random, sw: cur.ctx.fg.sw,
    budgetMs: 2600, worlds: 8, depth: 7, rootK: 12, rootK2: 6, qdepth: 1, risk: 0.12
  });
  cur.asyncDone = false;
  agent.think().then(function (v) { cur.xingResult = v; cur.asyncDone = true; }, function (e) { cur.asyncErr = String(e && e.stack || e); cur.asyncDone = true; });
}
function __qcOk(cands) {
  var clean = [];
  for (var i = 0; i < cands.length; i++) { if (cands[i] && cands[i].move) { cands[i].move.engine = cands[i].label; clean.push(cands[i]); } }
  return JSON.stringify({ ok: true, candidates: clean });
}
function __qcMake(label, res, ctx) { var mv = __qcToOurs(res, ctx); return { label: label, move: mv }; }
globalThis.__startChoose = function (reqJson) {
  try {
    var req = JSON.parse(reqJson);
    if (req.engine === 'qianchen' || req.engine === 'acg') throw new Error('该引擎仅支持二人 60 格棋局，不能用于四国 129 格棋盘');
    var ctx = __qcBuildCtx(req);
    __QCUR = { req: req, ctx: ctx, asyncDone: true, candidates: [] };
    if (req.engine === 'fenghuo') {
      var rf = __qcEngineFenghuo(ctx);
      return __qcOk([__qcMake('烽火', rf, ctx)]);
    }
    if (req.engine === 'liaoyuan') {
      var rl = __qcEngineLiaoyuan(ctx);
      return __qcOk([__qcMake('燎原', rl, ctx)]);
    }
    if (req.engine === 'xinghuo') {
      __qcStartXinghuo(__QCUR); return '__PENDING__';
    }
    // 三引擎会商：烽火 + 燎原同步算出，星火异步完成后合并
    var fh = __qcEngineFenghuo(ctx);
    var ly = __qcEngineLiaoyuan(ctx);
    __QCUR.candidates.push(__qcMake('烽火', fh, ctx));
    __QCUR.candidates.push(__qcMake('燎原', ly, ctx));
    __qcStartXinghuo(__QCUR);
    return '__PENDING__';
  } catch (e) {
    return JSON.stringify({ ok: false, error: String(e && e.stack ? e.stack : e) });
  }
};
globalThis.__finishChoose = function () {
  try {
    var cur = __QCUR; if (!cur) return JSON.stringify({ ok: false, error: '没有进行中的引擎请求' });
    if (!cur.asyncDone) return '__PENDING__';
    if (cur.req.engine === 'xinghuo') {
      if (cur.asyncErr) throw new Error(cur.asyncErr);
      return __qcOk([__qcMake('星火', cur.xingResult, cur.ctx)]);
    }
    // council
    if (cur.asyncErr) { cur.candidates.push({ label: '星火', move: null }); }
    else { cur.candidates.push(__qcMake('星火', cur.xingResult, cur.ctx)); }
    __QCUR = null;
    return __qcOk(cur.candidates);
  } catch (e) {
    __QCUR = null;
    return JSON.stringify({ ok: false, error: String(e && e.stack ? e.stack : e) });
  }
};
