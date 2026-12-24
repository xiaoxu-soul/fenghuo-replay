/* 烽火复盘原生版 · 四国引擎桥（QuickJS 内运行原始 fenghuo_bundle.js） */
var __QCUR = null;
var F_SEAT = [0, 3, 2, 1];
var KIND_BY_TYPE = ['', 'siling', 'junzhang', 'shizhang', 'lvzhang', 'tuanzhang', 'yingzhang', 'lianzhang', 'paizhang', 'gongbing', 'zhadan', 'dilei', 'junqi'];
function __qcBuildCtx(req) {
  var C = JQ.C;
  var sw = Object.assign({}, C.defaultSwitches(), {
    revealLevel: (C.REVEAL && C.REVEAL.ALL) || 3,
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
  for (var s = 0; s < 4; s++) {
    var kn = fg.knowledge[s];
    fg.pieces.forEach(function (fp) { kn.known[fp.id] = fp.kind; });
    Object.keys(flagCellBySide).forEach(function (sd) { kn.flagCells[sd] = flagCellBySide[sd]; });
  }
  for (var os = 0; os < 4; os++) {
    var fs2 = F_SEAT[os];
    var aliveSeat = (req.state.status[os] === 'alive') && req.state.pieces.some(function (p) { return p.seat === os && !p.dead; });
    fg.eliminated[fs2] = !aliveSeat;
  }
  fg.eliminated[fg.turnSeat] = false;
  return { fg: fg, rcByCellId: rcByCellId, fs: F_SEAT[req.seat], mode: req.fourMode || 'allies' };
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
    observe: function () { return ctx.fg.observe(ctx.fs); },
    eventsSince: function (cursor) { return { events: ctx.fg.eventsSince(ctx.fs, cursor), cursor: ctx.fg.events.length }; },
    board: ctx.fg.board, seat: ctx.fs, tierKey: 'commander',
    persona: (JQ.Persona && JQ.Persona.pick) ? JQ.Persona.pick(Math.random) : null,
    rng: Math.random
  });
  agent.params.budgetMs = 420;
  if (agent.params.budgetMs4p !== undefined) agent.params.budgetMs4p = 420;
  var gen = agent.think(), guard = Date.now() + 4500;
  while (true) {
    var r = gen.next();
    if (r.done) return r.value || null;
    if (Date.now() > guard) return null;
  }
}
function __qcEngineLiaoyuan(ctx) {
  try { if (JQ.Liaoyuan && JQ.Liaoyuan.init) JQ.Liaoyuan.init({ C: JQ.C, Rules: JQ.Rules }); } catch (_) {}
  return JQ.Liaoyuan.choose(ctx.fg, ctx.fs, { budgetMs: 360, depth: 6, qdepth: 1 });
}
function __qcStartXinghuo(cur) {
  var agent = new JQ.Xinghuo.FourAgent({
    observe: function () { return cur.ctx.fg.observe(cur.ctx.fs); },
    eventsSince: function (cursor) { return cur.ctx.fg.eventsSince(cur.ctx.fs, cursor); },
    seat: cur.ctx.fs, rng: Math.random, sw: cur.ctx.fg.sw,
    budgetMs: 420, worlds: 4, depth: 6, rootK: 10, rootK2: 5, qdepth: 1, risk: 0.15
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
