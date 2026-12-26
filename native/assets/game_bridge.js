/* 烽火复盘原生版 · 单机四国对局桥（QuickJS 内运行真实 JQ.Game，AI 只读取 observe/eventsSince） */
var __GAME = null;        // { g: JQ.Game.Game, cellByRC:{}, rcByCellId:{} }
var __GAME_AI = null;     // 异步星火/三军会商状态
var F_SEAT = [0, 3, 2, 1];   // 界面座位(0下/1右/2上/3左) -> 引擎座位
var UI_OF_JS = [0, 3, 2, 1]; // 反向映射（该映射恰好自反）
var KIND_BY_TYPE = ['', 'siling', 'junzhang', 'shizhang', 'lvzhang', 'tuanzhang', 'yingzhang', 'lianzhang', 'paizhang', 'gongbing', 'zhadan', 'dilei', 'junqi'];
var TYPE_BY_KIND = { siling: 1, junzhang: 2, shizhang: 3, lvzhang: 4, tuanzhang: 5, yingzhang: 6, lianzhang: 7, paizhang: 8, gongbing: 9, zhadan: 10, dilei: 11, junqi: 12 };

function __gameRng(seed) {
  var s = (seed >>> 0) || 123456789;
  return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function __gameMaps(g) {
  var cellByRC = {}, rcByCellId = {};
  for (var i = 0; i < g.board.cells.length; i++) {
    var c = g.board.cells[i], r = c.y - 1, cc = c.x - 1;
    cellByRC[r * 17 + cc] = c.id;
    rcByCellId[c.id] = { r: r, c: cc };
  }
  return { cellByRC: cellByRC, rcByCellId: rcByCellId };
}

function __gameBattleCode(b) {
  if (!b) return 0;
  if (b.result === 'flag') return 6;
  if (b.result === 'digMine') return 4;
  if (b.result === 'hitMine') return 5;
  if (b.result === 'mutual') return 3;
  if (b.result === 'win') return 1;
  if (b.result === 'lose' || b.result === 'flagDeny' || b.result === 'bombSelfOnFlag') return 2;
  if (b.atkDies && b.defDies) return 3;
  if (b.atkDies) return 2;
  if (b.defDies) return 1;
  return 0;
}

function __gameVisibleKinds(ev, observerJs, kn) {
  var b = ev.battle;
  if (!b) return { atk: 0, def: 0 };
  // 严格暗棋：对局中只公开己方（座位 0）军衔；队友和对手都不揭示，终局复盘才全亮。
  var atkKnown = (b.atkSide === observerJs);
  var defKnown = (b.defSide === observerJs);
  return {
    atk: atkKnown ? (TYPE_BY_KIND[b.atkKind] || 0) : 0,
    def: defKnown ? (TYPE_BY_KIND[b.defKind] || 0) : 0
  };
}

/* 界面视角（人类座位 0）：只从 observe(0) 与观察者知识库构造，绝不输出未揭示的敌方军衔 */
function __gameMakeView(g, extra) {
  var maps = __GAME ? __GAME.maps : __gameMaps(g);
  var obs = g.observe(0);
  var kn = g.knowledge[0] || { known: {}, flagCells: {} };
  var overNow = (g.phase === 'over') || !!(g.result && g.result.over);
  var revealAll = !!(__GAME && __GAME.revealAll && overNow);
  // 严格暗棋：对局中只显示己方棋子军衔；队友、对手一律空白暗子；终局并点复盘后才全亮。
  var truthKind = {};
  if (revealAll) { try { (g.pieces || []).forEach(function (tp) { truthKind[String(tp.id)] = tp.kind; }); } catch (_) {} }
  // 司令阵亡亮旗：只公开该方军旗所在格，不公开任何其他暗子。
  var flagReveals = [];
  if (!revealAll && obs.flagCells) {
    Object.keys(obs.flagCells).forEach(function (k) {
      var side = parseInt(k, 10);
      if (isNaN(side) || side === 0 || UI_OF_JS[side] === undefined) return;
      var cellId = obs.flagCells[k];
      var fp = null;
      for (var fi = 0; fi < obs.pieces.length; fi++) {
        var qp = obs.pieces[fi];
        if (qp.side === side && qp.cell === cellId && qp.alive) { fp = qp; break; }
      }
      var frc = maps.rcByCellId[cellId];
      if (!fp || !frc) return;
      flagReveals.push({
        seat: UI_OF_JS[side], r: frc.r, c: frc.c,
        pieceId: parseInt(String(fp.id).replace(/^p/, ''), 10)
      });
    });
  }
  var pieces = [];
  obs.pieces.forEach(function (p) {
    var rc = maps.rcByCellId[p.cell] || { r: -1, c: -1 };
    var o = {
      id: parseInt(String(p.id).replace(/^p/, ''), 10),
      seat: UI_OF_JS[p.side], r: rc.r, c: rc.c,
      alive: !!p.alive, dead: !p.alive, hasMoved: !!p.hasMoved
    };
    var flagPublic = !!(p.alive && p.side !== 0 && obs.flagCells && obs.flagCells[String(p.side)] === p.cell);
    var kk = revealAll ? truthKind[String(p.id)] : ((p.side === 0 || (p.side === 2 && __GAME && __GAME.allyPublic)) ? p.kind : (flagPublic ? 'junqi' : null));
    if (kk && TYPE_BY_KIND[kk]) o.type = TYPE_BY_KIND[kk];
    if (flagPublic) o.flagRevealed = true;
    pieces.push(o);
  });

  var last = null, log = [];
  for (var i = 0; i < g.history.length; i++) {
    var ev = g.history[i];
    if (!ev || ev.type !== 'move') continue;
    var fr = maps.rcByCellId[ev.from] || { r: -1, c: -1 };
    var to = maps.rcByCellId[ev.to] || { r: -1, c: -1 };
    var vk = __gameVisibleKinds(ev, 0, kn);
    if (revealAll && ev.battle) { vk = { atk: TYPE_BY_KIND[ev.battle.atkKind] || 0, def: TYPE_BY_KIND[ev.battle.defKind] || 0 }; }
    if (!ev.battle && ev.seat === 0 && ev.pieceId) {
      // 己方普通走子显示真实军衔；队友/敌方普通走子保持未知
      try {
        var tp = (g.pieces || []).find(function (q) { return String(q.id) === String(ev.pieceId); });
        if (tp) vk.atk = TYPE_BY_KIND[tp.kind] || 0;
      } catch (_) {}
    }
    var code = __gameBattleCode(ev.battle);
    var row = {
      no: ev.moveNo || (i + 1), seat: UI_OF_JS[ev.seat],
      fy: fr.r, fx: fr.c, ty: to.r, tx: to.c, code: code,
      atk: vk.atk, def: vk.def
    };
    if (ev.battle) row.defSeat = UI_OF_JS[ev.battle.defSide];
    log.push(row);
    last = row;
  }

  var legal = [];
  if (g.phase === 'play' && g.turnSeat === 0 && !g.eliminated[0]) {
    var ms = [];
    try { ms = JQ.Rules.allMoves(g, 0) || []; } catch (_) { ms = []; }
    ms.forEach(function (m) {
      var a = maps.rcByCellId[m.from], b = maps.rcByCellId[m.to];
      if (a && b) legal.push({ fr: a.r, fc: a.c, tr: b.r, tc: b.c });
    });
  }

  var over = (g.phase === 'over') || !!(g.result && g.result.over);
  var draw = false, winners = [];
  if (over && g.result) {
    if (g.result.winners === 'draw' || !g.result.winners) draw = true;
    else winners = g.result.winners.map(function (s) { return UI_OF_JS[s]; });
  }
  var out = {
    ok: true, phase: g.phase, turnSeat: UI_OF_JS[g.turnSeat], moveNo: g.moveNo,
    eliminated: [!!g.eliminated[0], !!g.eliminated[3], !!g.eliminated[2], !!g.eliminated[1]],
    over: over, draw: draw, winners: winners, reason: (g.result && g.result.reason) || '',
    pieces: pieces, flagReveals: flagReveals, legal: legal, last: last, log: log, spectator: !!obs.spectator
  };
  if (extra) Object.keys(extra).forEach(function (k) { out[k] = extra[k]; });
  return out;
}

function __gameError(e) {
  return JSON.stringify({ ok: false, error: String(e && e.stack ? e.stack : e) });
}

function __gameNew(req) {
  var C = JQ.C, Rules = JQ.Rules, Game = JQ.Game.Game;
  var sw = Object.assign({}, C.defaultSwitches(), {
    revealLevel: 0,
    allyShareIntel: false,
    flagRevealOnCommanderDeath: true,
    engineerInheritance: false
  });
  var fm = (req.mode === 'chaos') ? 'chaos' : 'allies';
  var g = new Game({ mode: C.MODE.PVE4, fourMode: fm, sw: sw });
  var rng = __gameRng(req.seed || Date.now());
  var humanSetup = req.setup || {};
  var errs = g.setSetup(0, humanSetup);
  if (errs && errs.length) throw new Error('我方布阵不合法：' + errs.join('；'));
  var usedLayouts = {};
  for (var ui = 1; ui < 4; ui++) {
    var js = F_SEAT[ui], st = null;
    // v5.2.8：取消随机布阵，AI 全部从导入的布局模板中选取合法布阵。
    st = JQ.AISetups.pickFor(js, g.board, sw, rng, { avoid: usedLayouts });
    var e2 = g.setSetup(js, st);
    if (e2 && e2.length) throw new Error('AI 布局模板布阵不合法：' + e2.join('；'));
  }
  if (!g.startIfReady()) throw new Error('四国开局初始化失败');
  var maps = __gameMaps(g);
  var initPieces = (g.pieces || []).map(function (p) {
    var rc = maps.rcByCellId[p.cell] || { r: -1, c: -1 };
    return { id: String(p.id), side: UI_OF_JS[p.side], kind: p.kind, typ: TYPE_BY_KIND[p.kind] || 0, r: rc.r, c: rc.c };
  });
  __GAME = { g: g, maps: maps, revealAll: false, mode: fm, engines: req.engines || null, allyPublic: !!req.allyPublic, initPieces: initPieces, aiTrace: [] };
  var ex = { engine: req.engine || 'xinghuo', mode: fm };
  if (req.engines) ex.engines = req.engines;
  return JSON.stringify(__gameMakeView(g, ex));
}

/* 对局结束后导出为复盘页可直接载入的 Game 结构 */
function __gameExport() {
  var g = __GAME.g, maps = __GAME.maps;
  var initPieces = __GAME.initPieces || [];
  var info = {};
  initPieces.forEach(function (p, i) { info[String(p.id)] = { idx: i, seat: p.side, typ: p.typ || 1 }; });
  var init = [], posts = [[]];
  initPieces.forEach(function (p, i) { init.push({ id: i, seat: p.side, typ: p.typ || 1, r: p.r, c: p.c }); });
  var moves = [], lastFlag = -1, flagSeat = null;
  var hist = g.history || [];
  for (var hi = 0; hi < hist.length; hi++) {
    var ev = hist[hi];
    if (!ev || ev.type !== 'move') continue;
    var fr = maps.rcByCellId[ev.from] || { r: -1, c: -1 };
    var to = maps.rcByCellId[ev.to] || { r: -1, c: -1 };
    var ai = info[String(ev.pieceId)] || { seat: UI_OF_JS[ev.seat], typ: 1 };
    var def = null;
    if (ev.battle) {
      def = { seat: UI_OF_JS[ev.battle.defSide], typ: TYPE_BY_KIND[ev.battle.defKind] || 11 };
      if (ev.battle.defSide !== undefined && ev.battle.defSide !== null) {
        var ds = UI_OF_JS[ev.battle.defSide];
        if (ds !== undefined) def.seat = ds;
      }
    }
    var code = __gameBattleCode(ev.battle);
    var m = { rec: hi, seat: ai.seat, type: ai.typ, fy: fr.r, fx: fr.c, ty: to.r, tx: to.c, code: code, def: def, var: false };
    moves.push(m);
    posts.push([]);
    if (code === 6) { lastFlag = moves.length - 1; flagSeat = def ? def.seat : null; }
  }
  var over = (g.phase === 'over') || !!(g.result && g.result.over);
  var draw = false, winners = [], reason = '';
  if (over && g.result) {
    reason = g.result.reason || '';
    if (g.result.winners === 'draw' || !g.result.winners) draw = true;
    else winners = g.result.winners.map(function (s) { return UI_OF_JS[s]; }).filter(function (s) { return s !== undefined; }).sort();
  }
  if (over && flagSeat !== null && lastFlag >= 0) {
    posts[moves.length].push({ typ: 'dead', seat: flagSeat, rec: lastFlag, sub: null });
  }
  var kind = draw ? 'draw' : (lastFlag >= 0 ? 'flag' : (over ? 'normal' : 'partial'));
  var winnerSeat = (lastFlag >= 0 && moves[lastFlag]) ? moves[lastFlag].seat : (winners.length ? winners[0] : null);
  var endInfo = {
    kind: kind, winners: draw ? null : winners, winner_seat: winnerSeat, flag_seat: flagSeat,
    at: lastFlag >= 0 ? lastFlag : Math.max(0, moves.length - 1),
    reason: reason || (draw ? '和棋' : (over ? '对局结束' : '对局进行中')), quit_seat: null, sub: null
  };
  var now = new Date();
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var title = '我的对局 ' + now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes());
  var enames = { player: '玩家（你）', fenghuo: '烽火', xinghuo: '星火', liaoyuan: '燎原' };
  var eng = __GAME.engines || {};
  var players = [0, 1, 2, 3].map(function (s) {
    return { seat: s, name: s === 0 ? '玩家（你）' : (enames[eng[String(s)]] || ('电脑' + s)), qq: 0, recorder: s === 0, first: s === 0 };
  });
  var out = {
    key: '', filename: '我的对局', title: title, format: 'jgs', format_label: over ? '单机对局' : '单机对局·未终局诊断', date: '', note: '',
    players: players, record_total: moves.length, move_total: moves.length, init: init, moves: moves, posts: posts,
    end: endInfo, warnings: [], extra_line: over ? '单机四国暗棋' : '单机四国暗棋（未终局导出，含完整布阵，仅供排查）', recorder_seat: 0, first_seat: 0,
    four_mode: (__GAME.mode === 'chaos' ? 'chaos' : 'allies'), variations: [], user_tags: [], user_note: '',
    fhDiagnostics: {
      appVersion: '5.2.9', exportedAt: new Date().toISOString(), finished: over,
      engineMode: __GAME.mode || 'allies', engines: __GAME.engines || null,
      aiTrace: (__GAME.aiTrace || []).slice(-300),
      intelConflicts: __gameCollectIntelConflicts(g),
      disclosures: __gameCollectDisclosures(g)
    }
  };
  return JSON.stringify(out);
}

function __gameCollectIntelConflicts(g) {
  var all = [], seen = {};
  for (var seat = 0; seat < 4; seat++) {
    try {
      var it = __gameBuildIntel(g, seat);
      (it.conflicts || []).forEach(function (c) {
        var key = String(c.pieceId) + '|' + c.type;
        if (seen[key]) return;
        seen[key] = 1;
        all.push(Object.assign({ seat: UI_OF_JS[seat] }, c));
      });
    } catch (_) {}
  }
  return all;
}

function __gameCollectDisclosures(g) {
  var all = [], seen = {};
  for (var seat = 0; seat < 4; seat++) {
    try {
      var it = __gameBuildIntel(g, seat);
      (it.disclosures || []).forEach(function (d) {
        var key = String(d.moveNo) + '|' + d.type + '|' + String(d.targetId);
        if (seen[key]) return;
        seen[key] = 1;
        all.push(Object.assign({ seat: UI_OF_JS[seat] }, d));
      });
    } catch (_) {}
  }
  return all;
}

function __gameApplyMove(fromCell, toCell) {
  var g = __GAME.g;
  if (g.phase !== 'play') throw new Error('对局已结束');
  g.applyMove(fromCell, toCell);
}

function __gameDoMove(req) {
  var g = __GAME.g;
  if (g.turnSeat !== 0) throw new Error('还没有轮到你');
  var maps = __GAME.maps;
  var from = maps.cellByRC[req.from.r * 17 + req.from.c];
  var to = maps.cellByRC[req.to.r * 17 + req.to.c];
  if (!from || !to) throw new Error('坐标无效');
  __gameApplyMove(from, to);
  return JSON.stringify(__gameMakeView(g));
}


/* 走法推断：沿铁路必须拐弯才能到达的走法，按规则只有工兵能走 → AI 可合法推断该子为工兵。 */
function __gameMoveNeedsRailTurn(board, fromId, toId) {
  var fi = board.idx[fromId], ti = board.idx[toId];
  if (fi === undefined || ti === undefined || fi === ti) return false;
  var adj = board.adj[fi] || [];
  for (var a = 0; a < adj.length; a++) {
    var ae = adj[a];
    var an = (ae && typeof ae === 'object') ? ae.to : ae;
    if (an === ti) return false;
  }
  var stack = [{ cur: fi, prev: -1 }], seen = {};
  while (stack.length) {
    var st = stack.pop(); var cur = st.cur, prev = st.prev;
    var key = prev + '>' + cur; if (seen[key]) continue; seen[key] = 1;
    var rn = board.railAdj[cur] || [];
    for (var k = 0; k < rn.length; k++) {
      var nb = rn[k]; if (nb === prev) continue;
      if (prev >= 0) {
        var tm = board.turns && board.turns[cur];
        var cls = 'str';
        if (tm) {
          var tv = tm.get(prev + ',' + nb);
          cls = (tv === undefined) ? 'rt' : tv;
        }
        if (cls === 'rt') continue;
      }
      if (nb === ti) return false;
      stack.push({ cur: nb, prev: cur });
    }
  }
  return true;
}
function __gameKindRank(k) {
  if (!k) return 0;
  if (typeof k === 'number') return [0, 40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29][k] || 0;
  var C = JQ.C;
  if (C && C.PIECE_MAP && C.PIECE_MAP[k] && C.PIECE_MAP[k].rank) return C.PIECE_MAP[k].rank;
  return 0;
}

function __gameIsHighKind(k) {
  return __gameKindRank(k) >= 39; // 司令40、军长39
}

/*
 * 严格暗棋证据链：只生成候选范围/行为约束，不回填真实 kind。
 * 1. 吃掉已知子后存活：攻击子严格大于被吃子。
 * 2. 铁路转弯只能是工兵；当前关闭工兵继承后，成功排雷也只能是工兵。
 * 3. 两枚高于师长的子都先有战胜师长及以上的证据、之后再确认死亡，
 *    才把该方剩余常规子最高范围压到师长；未知身份被炸死不计数。
 */
function __gameBuildIntel(g, seat) {
  var intel = {
    rankGt: {}, railEngineer: {}, mineEngineer: {},
    ordinary: {}, notMine: {}, notBomb: {}, notFlag: {},
    allowedKinds: {}, exactKind: {}, flagCells: {},
    disclosures: [],
    highProof: {}, highDead: {}, exactHighDead: {},
    highDeadCount: {}, highExhausted: {}, memory: {},
    conflicts: []
  };
  var railEvidence = {}, winEvidence = {}, battleEvents = [];
  var sideById = {};
  (g.pieces || []).forEach(function (p) {
    if (p && p.id != null) sideById[p.id] = p.side;
  });
  function pieceSide(id) {
    if (sideById[id] != null) return sideById[id];
    var p = g.pieceById && g.pieceById[id];
    return p ? p.side : null;
  }
  function addWinRank(id, defeatedRank, evidence) {
    if (id == null || defeatedRank < 32) return;
    intel.rankGt[id] = Math.max(intel.rankGt[id] || 0, defeatedRank);
    if (defeatedRank >= 38) intel.highProof[id] = true;
    var prev = winEvidence[id];
    if (!prev || defeatedRank >= (prev.defeatedRank || 0)) winEvidence[id] = evidence || null;
  }
  function markDead(id, kind) {
    if (id == null) return;
    if (intel.highProof[id]) intel.highDead[id] = true;
    if (__gameIsHighKind(kind)) intel.exactHighDead[id] = true;
  }

  try {
    (g.history || []).forEach(function (mv) {
      if (!mv || mv.pieceId == null || !mv.from || !mv.to) return;
      if (__gameMoveNeedsRailTurn(g.board, mv.from, mv.to)) {
        intel.railEngineer[mv.pieceId] = true;
        if (!railEvidence[mv.pieceId]) railEvidence[mv.pieceId] = { moveNo: mv.moveNo || null, from: mv.from, to: mv.to };
      }
    });
  } catch (_) {}

  try {
    var events = (g.eventsSince ? g.eventsSince(seat, 0) : []) || [];
    events.forEach(function (ev) {
      // 引擎 eventsSince() 直接返回战斗字段（无 kind 包装）；测试/旧记录可能带 kind:'battle'。
      if (!ev || (!ev.atkId && !ev.defId)) return;
      if (ev.kind && ev.kind !== 'battle') return;
      var atkDies = !!ev.atkDies, defDies = !!ev.defDies;
      var result = ev.result || '';
      if (ev.atkId != null && ev.defId != null) {
        battleEvents.push({
          moveNo: ev.moveNo || null, atkId: ev.atkId, defId: ev.defId,
          atkSide: ev.atkSide, defSide: ev.defSide,
          atkDies: atkDies, defDies: defDies, result: result, cell: ev.cell || null,
          flagReveals: Array.isArray(ev.flagReveals) ? ev.flagReveals.map(function (x) { return { side: x.side, cell: x.cell }; }) : []
        });
      }

      if ((result === 'digMine' || result === 'mine') && ev.atkId != null && !atkDies) {
        intel.mineEngineer[ev.atkId] = true;
      }
      if (atkDies) markDead(ev.atkId, ev.atkKind);
      if (defDies) markDead(ev.defId, ev.defKind);

      // 只有常规大小战胜负才构成军衔下界；挖雷、撞雷、碰旗等特殊死亡不能反推大小。
      if (!atkDies && defDies && result === 'win') {
        var dr = __gameKindRank(ev.defKind);
        addWinRank(ev.atkId, dr, { moveNo: ev.moveNo || null, wonAgainst: ev.defKind || null, wonAgainstRank: dr, result: result });
      }
      if (atkDies && !defDies && result === 'lose') {
        var ar = __gameKindRank(ev.atkKind);
        addWinRank(ev.defId, ar, { moveNo: ev.moveNo || null, wonAgainst: ev.atkKind || null, wonAgainstRank: ar, result: result });
      }
    });
  } catch (_) {}

  // 证据一致性断言：铁路拐弯/成功排雷都只能是工兵（rank 32），
  // 而“战胜排长及以上”要求攻击子严格更大；同一枚子同时命中两者只可能是
  // 软件把普通走法误判成铁路拐弯或走法数据错误，属于软件 bug，不是引擎问题。
  // 冲突时不把工兵标签交给引擎（避免重演司令被当工兵送掉），保留 rankGt 供诊断。
  var conflictSeen = {};
  function flagConflict(id) {
    if (id == null || conflictSeen[id]) return;
    var gt = intel.rankGt[id] || 0;
    if (!gt) return;
    var byRail = !!intel.railEngineer[id], byMine = !!intel.mineEngineer[id];
    if (!byRail && !byMine) return;
    conflictSeen[id] = true;
    intel.conflicts.push({
      pieceId: id,
      type: byRail ? 'railEngineer_rankGt' : 'mineEngineer_rankGt',
      railEngineer: byRail, mineEngineer: byMine,
      rankGt: gt,
      memoryMinRank: gt + 1,
      railMove: byRail ? (railEvidence[id] || null) : null,
      winEvent: winEvidence[id] || null
    });
    if (byRail) delete intel.railEngineer[id];
    if (byMine) delete intel.mineEngineer[id];
  }
  Object.keys(intel.railEngineer).forEach(flagConflict);
  Object.keys(intel.mineEngineer).forEach(flagConflict);

  /*
   * v5.2.8 公开披露规则（全部只依据公开走法、公开交战结果和公开亮旗）：
   * 1) 已公开为工兵（铁路转弯/排雷）发起攻击：
   *    - 工兵阵亡、守方存活(lose) → 守方为普通作战子且严格大于工兵（非雷/炸/旗）；
   *    - 同归于尽(mutual) → 守方为炸弹或同级工兵（关闭工兵挖雷存活时含地雷）；
   *    - 工兵排雷存活(digMine) → 守方确定为地雷。
   * 2) 司令对撞同归于尽：一方司令阵亡亮旗，而另一方没有亮旗 → 另一方确定为炸弹。
   * 3) 撞雷(hitMine) → 守方确定为地雷，攻方为非工兵、非炸弹的普通子。
   * 4) 碰旗被拒(flagDeny) → 守方确定为军旗，攻方为非工兵、非炸弹的普通子。
   * 5) 炸弹撞旗自毁(bombSelfOnFlag) → 守方确定为军旗，攻方确定为炸弹。
   * 以上事实对所有座位一致披露，只写候选集合/区间，不把真实隐藏 kind 注入。
   */
  var regularAllKinds = ['gongbing', 'paizhang', 'lianzhang', 'yingzhang', 'tuanzhang', 'lvzhang', 'shizhang', 'junzhang', 'siling'];
  var regularAboveEngineer = ['paizhang', 'lianzhang', 'yingzhang', 'tuanzhang', 'lvzhang', 'shizhang', 'junzhang', 'siling'];
  var engineerActionOff = !g.sw || g.sw.engineerInheritance === false;
  var combatNonEngineerKinds = engineerActionOff ? ['paizhang', 'lianzhang', 'yingzhang', 'tuanzhang', 'lvzhang', 'shizhang', 'junzhang', 'siling'] : regularAllKinds;
  function publicEngineer(id) {
    return !!(intel.railEngineer[id] || intel.mineEngineer[id]);
  }
  function markExact(id, kind) {
    if (id == null) return;
    intel.exactKind[id] = kind;
    intel.allowedKinds[id] = [kind];
    intel.notMine[id] = kind !== 'dilei';
    intel.notBomb[id] = kind !== 'zhadan';
    intel.notFlag[id] = kind !== 'junqi';
  }
  function markOrdinaryNonEngineer(id) {
    if (id == null) return;
    intel.ordinary[id] = true;
    intel.notMine[id] = true;
    intel.notBomb[id] = true;
    intel.notFlag[id] = true;
    intel.allowedKinds[id] = combatNonEngineerKinds.slice();
  }
  function pushDisclosure(ev, type, extra) {
    var d = {
      moveNo: ev.moveNo || null, type: type,
      attackerId: ev.atkId, targetId: ev.defId, targetSide: ev.defSide, result: ev.result,
      allowedKinds: (intel.allowedKinds[ev.defId] || []).slice(),
      ordinary: !!intel.ordinary[ev.defId],
      notMine: !!intel.notMine[ev.defId], notBomb: !!intel.notBomb[ev.defId], notFlag: !!intel.notFlag[ev.defId],
      exactKind: intel.exactKind[ev.defId] || null,
      rankGt: intel.rankGt[ev.defId] || 0
    };
    if (extra) Object.keys(extra).forEach(function (k) { d[k] = extra[k]; });
    intel.disclosures.push(d);
  }
  battleEvents.forEach(function (ev) {
    var revealedNow = {};
    (ev.flagReveals || []).forEach(function (r) { if (r && r.side != null) revealedNow[r.side] = true; });
    // 司令阵亡亮旗本身公开了阵亡方参战子的身份：确定是司令。
    if (ev.atkDies && revealedNow[ev.atkSide] && ev.atkSide !== ev.defSide) {
      markExact(ev.atkId, 'siling');
      pushDisclosure(ev, 'commander_death_identity', { exactAttackerKind: 'siling' });
    }
    if (ev.defDies && revealedNow[ev.defSide]) {
      markExact(ev.defId, 'siling');
      pushDisclosure(ev, 'commander_death_identity', { exactTargetKind: 'siling' });
    }

    // 工兵公开身份后的三类交战披露
    if (publicEngineer(ev.atkId)) {
      if (ev.result === 'digMine' && !ev.atkDies && ev.defDies) {
        markExact(ev.defId, 'dilei');
        pushDisclosure(ev, 'engineer_dig_mine_target_is_mine', { exactTargetKind: 'dilei' });
      } else if (ev.result === 'lose' && ev.atkDies && !ev.defDies) {
        intel.ordinary[ev.defId] = true;
        intel.notMine[ev.defId] = true;
        intel.notBomb[ev.defId] = true;
        intel.notFlag[ev.defId] = true;
        intel.allowedKinds[ev.defId] = regularAboveEngineer.slice();
        intel.rankGt[ev.defId] = Math.max(intel.rankGt[ev.defId] || 0, 32);
        pushDisclosure(ev, 'engineer_lost_target_not_mine_bomb');
      } else if (ev.result === 'mutual' && ev.atkDies && ev.defDies) {
        var allow = ['zhadan', 'gongbing'];
        if (g.sw && g.sw.gongbingSurviveMine === false) allow.push('dilei');
        intel.allowedKinds[ev.defId] = allow;
        if (allow.indexOf('dilei') < 0) intel.notMine[ev.defId] = true;
        intel.notFlag[ev.defId] = true;
        pushDisclosure(ev, 'engineer_mutual_target_bomb_or_engineer');
      }
    }

    // 司令与未知棋子同归于尽：对方未亮旗（或对方司令早已阵亡）→ 对方必为炸弹
    if (ev.result === 'mutual' && ev.atkDies && ev.defDies) {
      var atkIsCmd = !!revealedNow[ev.atkSide];
      var defIsCmd = !!revealedNow[ev.defSide];
      if (atkIsCmd && !defIsCmd) {
        markExact(ev.defId, 'zhadan');
        pushDisclosure(ev, 'commander_mutual_target_is_bomb', { exactTargetKind: 'zhadan' });
      } else if (defIsCmd && !atkIsCmd) {
        markExact(ev.atkId, 'zhadan');
        pushDisclosure(ev, 'commander_mutual_target_is_bomb', { exactAttackerKind: 'zhadan' });
      }
    }

    // 撞雷阵亡：守方是雷；攻方是普通非工兵、非炸弹子
    if (ev.result === 'hitMine' && ev.atkDies && !ev.defDies) {
      markExact(ev.defId, 'dilei');
      markOrdinaryNonEngineer(ev.atkId);
      pushDisclosure(ev, 'hit_mine_target_is_mine', { exactTargetKind: 'dilei' });
    }

    // 碰旗被拒：守方是军旗；攻方是普通非工兵、非炸弹子
    if (ev.result === 'flagDeny' && ev.atkDies && !ev.defDies) {
      markExact(ev.defId, 'junqi');
      markOrdinaryNonEngineer(ev.atkId);
      if (ev.cell && ev.defSide != null) intel.flagCells[ev.defSide] = ev.cell;
      pushDisclosure(ev, 'flag_deny_target_is_flag', { exactTargetKind: 'junqi', flagCell: ev.cell || null });
    }

    // 炸弹撞旗自毁：守方是军旗；攻方是炸弹
    if (ev.result === 'bombSelfOnFlag' && ev.atkDies && !ev.defDies) {
      markExact(ev.defId, 'junqi');
      markExact(ev.atkId, 'zhadan');
      if (ev.cell && ev.defSide != null) intel.flagCells[ev.defSide] = ev.cell;
      pushDisclosure(ev, 'bomb_self_on_flag', { exactTargetKind: 'junqi', exactAttackerKind: 'zhadan', flagCell: ev.cell || null });
    }
  });

  var counted = {};
  function countDead(id) {
    if (id == null || counted[id]) return;
    counted[id] = true;
    var s = pieceSide(id);
    if (s == null || s === seat) return;
    intel.highDeadCount[s] = (intel.highDeadCount[s] || 0) + 1;
    if (intel.highDeadCount[s] >= 2) intel.highExhausted[s] = true;
  }
  Object.keys(intel.highDead).forEach(countDead);
  Object.keys(intel.exactHighDead).forEach(countDead);
  return intel;
}

function __gameApplyIntel(g, o, seat, intel) {
  o.__intel = intel;
  var staticRegular = ['gongbing', 'paizhang', 'lianzhang', 'yingzhang', 'tuanzhang', 'lvzhang', 'shizhang', 'junzhang', 'siling'];
  function intersectKinds(a, b) {
    if (!a || !a.length) return (b || []).slice();
    if (!b || !b.length) return a.slice();
    return a.filter(function (k) { return b.indexOf(k) >= 0; });
  }
  (o.pieces || []).forEach(function (p) {
    if (p && p.side !== seat && intel.flagCells && intel.flagCells[p.side] && p.alive &&
        p.cell === intel.flagCells[p.side] && !p.kind) {
      if (!o.flagCells) o.flagCells = {};
      if (!o.flagCells[p.side]) o.flagCells[p.side] = p.cell;
    }
  });
  (o.pieces || []).forEach(function (p) {
    if (!p || p.side === seat || p.kind) return;
    var inf = {};
    if (intel.exactKind[p.id]) inf.exactKind = intel.exactKind[p.id];
    if (intel.allowedKinds[p.id]) inf.allowedKinds = intel.allowedKinds[p.id].slice();
    if (intel.ordinary[p.id]) inf.ordinary = true;
    if (intel.notMine[p.id]) inf.notMine = true;
    if (intel.notBomb[p.id]) inf.notBomb = true;
    if (intel.notFlag[p.id]) inf.notFlag = true;
    if (!p.alive) {
      if (Object.keys(inf).length) p.inf = inf;
      return;
    }
    var gt = intel.rankGt[p.id];
    if (gt) inf.rankGt = gt;
    if (intel.railEngineer[p.id]) inf.railEngineer = true;
    if (intel.mineEngineer[p.id] && (!g.sw || g.sw.engineerInheritance === false)) inf.mineEngineer = true;
    if (intel.highExhausted[p.side]) inf.highExhausted = true;

    // v5.2.8 布阵位置公开约束（只依据己方布阵规则 + 是否移动过的公开信息）：
    // 移动过的子不可能是雷/旗；未动且仍在己方布阵区的子按行次排除非法兵种。
    var cell = (g.board && g.board.cells && p.cell && g.board.idx && g.board.idx[p.cell] != null)
      ? g.board.cells[g.board.idx[p.cell]] : null;
    if (!intel.exactKind[p.id]) {
      if (p.hasMoved) {
        inf.notMine = true;
        inf.notFlag = true;
      } else if (cell && cell.owner === p.side) {
        if (cell.row === 1) {
          // 第一排（锋线）：炸弹禁放，且地雷/军旗也不在锋线 → 只能是普通作战子
          inf.ordinary = true;
          inf.notMine = true;
          inf.notBomb = true;
          inf.notFlag = true;
          var merged = intersectKinds(intel.allowedKinds[p.id] || inf.allowedKinds, staticRegular);
          if (!merged.length) merged = staticRegular.slice();
          intel.allowedKinds[p.id] = merged;
          inf.allowedKinds = merged.slice();
        } else if (cell.row < 5) {
          inf.notMine = true;
          inf.notFlag = true;
        } else if (cell.row === 5) {
          inf.notFlag = true;
        } else if (cell.row === 6 && cell.type !== 'hq') {
          inf.notFlag = true;
        }
      }
      if (cell && cell.type !== 'hq') inf.notFlag = true;
    }
    if (Object.keys(inf).length) p.inf = inf;

    var rb = { minRank: 0, maxRank: 99 };
    if (gt) rb.minRank = gt + 1;
    if (intel.allowedKinds[p.id]) {
      var ak = intel.allowedKinds[p.id], lo = 99, hi = -1, allRegular = true;
      ak.forEach(function (k) {
        var rk = (JQ.C && JQ.C.PIECE_MAP && JQ.C.PIECE_MAP[k]) ? JQ.C.PIECE_MAP[k].rank : -1;
        if (rk < 0) allRegular = false;
        else { if (rk < lo) lo = rk; if (rk > hi) hi = rk; }
      });
      if (allRegular && hi > 0) {
        rb.minRank = Math.max(rb.minRank, lo);
        rb.maxRank = Math.min(rb.maxRank, hi);
      }
    }
    if (inf.railEngineer || inf.mineEngineer) { rb.minRank = 32; rb.maxRank = 32; }
    if (intel.highExhausted[p.side]) rb.maxRank = Math.min(rb.maxRank, 38);
    if (rb.minRank || rb.maxRank !== 99) intel.memory[p.id] = rb;
  });
}

/* 公开披露的地雷清除同样影响“该方是否还有雷”的观察口径：
   初始雷数 - 已确认阵亡雷；若 Game.observe 原本已给出更小的精确值则不抬高。 */
function __gameApplyIntelMineCounts(o, intel) {
  if (!o || !o.mineCounts) return;
  var initial = 3;
  try { initial = (JQ.C && JQ.C.PIECE_MAP && JQ.C.PIECE_MAP.dilei && JQ.C.PIECE_MAP.dilei.count) || 3; } catch (_) {}
  var deadMines = {};
  (o.pieces || []).forEach(function (p) {
    if (!p || p.alive) return;
    if (p.kind === 'dilei' || (p.inf && p.inf.exactKind === 'dilei')) {
      deadMines[p.side] = (deadMines[p.side] || 0) + 1;
    }
  });
  Object.keys(o.mineCounts).forEach(function (k) {
    var side = parseInt(k, 10);
    if (isNaN(side) || side === o.seat) return;
    var cap = Math.max(0, initial - (deadMines[side] || 0));
    if (Number(o.mineCounts[k]) > cap) o.mineCounts[k] = cap;
  });
}

/* 诊断用：列出当前方可合法吃掉“已有工兵行为证据”的目标。
   这里只记录和给出保守候选，不在缺少整局评分时强行覆盖原引擎选择，避免把吃营长/撞埋伏误改成硬换工兵。 */
function __gameEngineerCaptureOptions(g, seat, intel) {
  var out = [];
  try {
    var moves = g.movesForTurn ? g.movesForTurn() : [];
    (moves || []).forEach(function (m) {
      var d = m && m.capture;
      if (!d || d.side === seat) return;
      var knownEngineer = intel && ((intel.railEngineer && intel.railEngineer[d.id]) ||
        (intel.mineEngineer && intel.mineEngineer[d.id]));
      if (!knownEngineer) return;
      var a = g.pieceById && g.pieceById[m.piece];
      if (!a) return;
      var cellType = 0;
      try { cellType = g.board.cells[g.board.idx[m.to]].type; } catch (_) {}
      var res = JQ.Rules.resolveBattle(a.kind, 'gongbing', cellType, g.sw, true);
      out.push({
        from: m.from, to: m.to, attackerId: a.id, attackerKind: a.kind,
        targetId: d.id, immediateWin: !res.attackerDies && !!res.defenderDies,
        attackerDies: !!res.attackerDies, defenderDies: !!res.defenderDies,
        suicide: !!m.suicide
      });
    });
  } catch (_) {}
  return out;
}

function __gameObserveForAi(g, seat) {
  var o = g.observe(seat);
  var intel = __gameBuildIntel(g, seat);
  __gameApplyIntel(g, o, seat, intel);
  __gameApplyIntelMineCounts(o, intel);
  // 不把真实暗子 kind 暴露给桥接层候选；inf 只是推断约束。
  o.pieces = (o.pieces || []).map(function (p) {
    if (p.side === seat) return p;
    var q = {
      id: p.id, side: p.side, cell: p.cell, alive: p.alive,
      hasMoved: !!p.hasMoved, mark: p.mark || null, inf: p.inf || null
    };
    if (!p.alive) q.dead = true;
    return q;
  });
  return o;
}
function __gameFenghuoMove(g, seat) {
  var agent = new JQ.AIAgent.AIAgent({
    observe: function () { return __gameObserveForAi(g, seat); },
    eventsSince: function (cursor) { return { events: g.eventsSince(seat, cursor), cursor: g.events.length }; },
    board: g.board, seat: seat, tierKey: 'commander',
    persona: (JQ.Persona && JQ.Persona.pick) ? JQ.Persona.pick(Math.random) : null,
    rng: Math.random
  });
  // 桌面端：相比手机/旧版 420ms，把算力提高到 1800ms，同时覆盖 4 国预算
  agent.params.budgetMs = 1800;
  if (agent.params.budgetMs4p !== undefined) agent.params.budgetMs4p = 1800;
  var gen = agent.think(), guard = Date.now() + 9000;
  while (true) {
    var r = gen.next();
    if (r.done) return r.value || null;
    if (Date.now() > guard) return null;
  }
}

function __gameLiaoyuanMove(g, seat) {
  try { if (JQ.Liaoyuan && JQ.Liaoyuan.init) JQ.Liaoyuan.init({ C: JQ.C, Rules: JQ.Rules }); } catch (_) {}
  // 桌面端：旧版 360ms -> 1800ms，深度 7
  var obs = __gameObserveForAi(g, seat);
  var origObs = g.observe;
  g.observe = function () { return obs; };
  try {
    return JQ.Liaoyuan.choose(g, seat, {
      budgetMs: 1800, depth: 7, qdepth: 1,
      memory: obs.__intel && obs.__intel.memory ? obs.__intel.memory : {}
    });
  } finally { g.observe = origObs; }
}

function __gameStartXinghuo(cur, g, seat) {
  var agent = new JQ.Xinghuo.FourAgent({
    observe: function () { return __gameObserveForAi(g, seat); },
    eventsSince: function (cursor) { return g.eventsSince(seat, cursor); },
    seat: seat, rng: Math.random, sw: g.sw,
    // 桌面端：旧版 420ms/worlds4/depth6 -> 2600ms/worlds8/depth7
    budgetMs: 2600, worlds: 8, depth: 7, rootK: 12, rootK2: 6, qdepth: 1, risk: 0.12
  });
  cur.asyncDone = false; cur.asyncErr = null; cur.xingResult = null;
  agent.think().then(function (v) { cur.xingResult = v; cur.asyncDone = true; }, function (e) { cur.asyncErr = String(e && e.stack || e); cur.asyncDone = true; });
}

/* 公开情报下，某枚敌方棋子是否仍可能是指定兵种。只读桥接层已公开约束，不读真实 kind。 */
function __gameTargetCanBeKind(g, intel, def, kind) {
  try {
    if (!def || !def.alive || !intel) return true;
    if (intel.exactKind && intel.exactKind[def.id]) return intel.exactKind[def.id] === kind;
    if (intel.allowedKinds && intel.allowedKinds[def.id] && intel.allowedKinds[def.id].length) {
      if (intel.allowedKinds[def.id].indexOf(kind) < 0) return false;
    }
    var idx = g.board.idx[def.cell], cell = idx != null ? g.board.cells[idx] : null;
    var hasMoved = !!def.hasMoved;
    var myCell = !!(cell && cell.owner === def.side);
    var row = cell ? cell.row : 0;
    var explicitNotMine = !!(intel.notMine && intel.notMine[def.id]);
    var explicitNotBomb = !!(intel.notBomb && intel.notBomb[def.id]);
    var explicitNotFlag = !!(intel.notFlag && intel.notFlag[def.id]);
    // 与 __gameApplyIntel 相同的公开位置约束：动过不可能是雷/旗；未动锋线不可能是炸/雷/旗；雷限最后两排；旗只在大本营。
    if (hasMoved || !myCell) {
      if (kind === 'dilei' || kind === 'junqi') return false;
    } else {
      if (kind === 'zhadan' && row === 1) return false;
      if ((kind === 'dilei' || kind === 'junqi') && row < 5) return false;
      if (kind === 'junqi' && row < 6) return false;
    }
    var CC = (JQ.C && JQ.C.CELL) || {};
    if (cell && cell.type !== CC.HQ && kind === 'junqi') return false;
    if (cell && cell.type === CC.HQ && kind === 'junqi' && intel.flagCells && intel.flagCells[def.side] && intel.flagCells[def.side] !== def.cell) return false;
    if (kind === 'dilei') return !(explicitNotMine || hasMoved);
    if (kind === 'zhadan') return !(explicitNotBomb || (myCell && row === 1 && !hasMoved));
    if (kind === 'junqi') return !(explicitNotFlag || hasMoved || !cell || cell.type !== CC.HQ);
    return true;
  } catch (_) { return true; }
}

/* 工兵无收益撞子：目标是已排除地雷/炸弹/军旗的普通子时，工兵不能获胜也不能排雷/换炸，
   属于白送工兵；有别的合法走法时直接降权剔除，只有无其他走法时才兜底。 */
function __gameWastefulEngineerAttack(g, seat, intel, m) {
  try {
    if (!m || !m.from || !m.to || !intel) return false;
    var ai = g.board.idx[m.from], di = g.board.idx[m.to];
    if (ai == null || di == null) return false;
    var atk = g.occ[ai], def = g.occ[di];
    if (!atk || !def || !atk.alive || !def.alive) return false;
    if (atk.kind !== 'gongbing' || def.side === atk.side) return false;
    return !__gameTargetCanBeKind(g, intel, def, 'dilei') &&
      !__gameTargetCanBeKind(g, intel, def, 'zhadan') &&
      !__gameTargetCanBeKind(g, intel, def, 'junqi');
  } catch (_) { return false; }
}

/* 铁路拐弯的明确收益：可能排雷、可能撞炸弹、可能扛旗、进空行营、抢铁路枢纽。 */
function __gameRailTurnHasClearBenefit(g, seat, intel, m, atk) {
  try {
    var ti = g.board.idx[m.to], dest = ti != null ? g.board.cells[ti] : null;
    var def = ti != null ? g.occ[ti] : null;
    if (def && def.alive && def.side !== atk.side) {
      if (__gameTargetCanBeKind(g, intel, def, 'dilei') ||
          __gameTargetCanBeKind(g, intel, def, 'zhadan') ||
          __gameTargetCanBeKind(g, intel, def, 'junqi')) return true;
    }
    var CC = (JQ.C && JQ.C.CELL) || {};
    if (dest && dest.type === CC.CAMP && !def) return true;
    if (ti != null && g.board.railAdj && g.board.railAdj[ti] && g.board.railAdj[ti].length >= 3) return true;
    return false;
  } catch (_) { return true; }
}

/* 未暴露工兵的铁路拐弯会公开暴露身份，作为高风险步降权；已公开为工兵的棋子不再重复计费。 */
function __gameEngineerExposureRisk(g, seat, intel, m) {
  try {
    if (!m || !m.from || !m.to || !intel) return false;
    var ai = g.board.idx[m.from];
    var atk = ai != null ? g.occ[ai] : null;
    if (!atk || !atk.alive || atk.kind !== 'gongbing') return false;
    if (!__gameMoveNeedsRailTurn(g.board, m.from, m.to)) return false;
    if (intel.railEngineer && intel.railEngineer[atk.id]) return false;
    if (intel.mineEngineer && intel.mineEngineer[atk.id]) return false;
    return !__gameRailTurnHasClearBenefit(g, seat, intel, m, atk);
  } catch (_) { return false; }
}

/* 统一的安全选步判定：返回空串表示通过，否则返回被拦截原因。 */
function __gameUnsafeAiMove(g, seat, intel, m) {
  if (__gameKnownLosingAttack(g, seat, intel, m)) return 'known_losing';
  if (__gameWastefulEngineerAttack(g, seat, intel, m)) return 'wasteful_engineer';
  if (__gameEngineerExposureRisk(g, seat, intel, m)) return 'engineer_exposure';
  return '';
}

/* 安全校验：守方已被明确推断“比自己大”（rankGt 严格更大）时，禁止普通棋子送死。
   炸弹允许（1换1可能是有意战术）；只有确实没有其他合法走法时，兜底才放行。 */
function __gameKnownLosingAttack(g, seat, intel, m) {
  try {
    if (!m || m.from == null || m.to == null) return false;
    if (g.turnSeat !== seat) return false;
    var atk = g.occ[g.board.idx[m.from]];
    var def = g.occ[g.board.idx[m.to]];
    if (!atk || !def || def.side === seat) return false;
    if (atk.kind === 'zhadan') return false;
    var gt = intel && intel.rankGt ? intel.rankGt[def.id] : 0;
    if (!gt) return false;
    var ar = __gameKindRank(atk.kind);
    if (ar <= 0) return false;
    return ar <= gt;
  } catch (_) { return false; }
}

function __gameFinishAi(cur) {
  var g = __GAME.g;
  var cands = cur.candidates.slice();
  if (cur.engine === 'xinghuo') {
    if (cur.asyncErr) throw new Error(cur.asyncErr);
    cands.push({ label: '星火', move: cur.xingResult });
  } else {
    if (!cur.asyncErr && cur.xingResult) cands.push({ label: '星火', move: cur.xingResult });
  }
  var moves = g.movesForTurn();
  var legal = {};
  moves.forEach(function (m) { legal[m.from + '>' + m.to] = m; });
  var valid = [];
  cands.forEach(function (c) {
    if (!c || !c.move) return;
    var f = c.move.from || (c.move.move && c.move.move.from);
    var t = c.move.to || (c.move.move && c.move.move.to);
    if (f && t && legal[f + '>' + t]) valid.push({ label: c.label, from: f, to: t });
  });
  var safeIntel = null;
  try { safeIntel = __gameBuildIntel(g, cur.seat); } catch (_) {}
  // v5.2.7：拦截“已知对方比自己大还去送死”的普通攻击步；炸弹不拦。
  // v5.2.9：同时剔除白送工兵的无收益撞子、以及未暴露工兵无明确收益的铁路拐弯。
  if (valid.length) {
    var safeValid = valid.filter(function (v) {
      var lm = legal[v.from + '>' + v.to];
      return !__gameUnsafeAiMove(g, cur.seat, safeIntel, lm || v);
    });
    valid = safeValid.length ? safeValid : [];
  }
  var pick = null, label = cur.engine;
  if (cur.engine === 'council') {
    var groups = [];
    valid.forEach(function (v) {
      var key = v.from + '>' + v.to, grp = null;
      for (var i = 0; i < groups.length; i++) if (groups[i].key === key) { grp = groups[i]; break; }
      if (!grp) { grp = { key: key, from: v.from, to: v.to, labels: [] }; groups.push(grp); }
      if (grp.labels.indexOf(v.label) < 0) grp.labels.push(v.label);
    });
    var order = ['烽火', '星火', '燎原'];
    groups.sort(function (a, b) {
      if (b.labels.length !== a.labels.length) return b.labels.length - a.labels.length;
      var ra = 99, rb = 99;
      a.labels.forEach(function (l) { var p = order.indexOf(l); if (p >= 0 && p < ra) ra = p; });
      b.labels.forEach(function (l) { var p = order.indexOf(l); if (p >= 0 && p < rb) rb = p; });
      return ra - rb;
    });
    if (groups.length) { pick = groups[0]; label = '三军 · ' + pick.labels.join('/') + ' ' + pick.labels.length + '票'; }
  } else if (valid.length) {
    pick = valid[0]; label = pick.label;
  }
  if (!pick && moves.length) {
    // 极少数保底：优先选不吃亏、无白送、无身份暴露风险的合法步；全被拦时才逐级兜底。
    var pool = moves.filter(function (m) {
      return !m.suicide && !__gameUnsafeAiMove(g, cur.seat, safeIntel, m);
    });
    if (!pool.length) pool = moves.filter(function (m) {
      return !__gameUnsafeAiMove(g, cur.seat, safeIntel, m);
    });
    if (!pool.length) pool = moves.filter(function (m) {
      return !__gameKnownLosingAttack(g, cur.seat, safeIntel, m) && !__gameWastefulEngineerAttack(g, cur.seat, safeIntel, m);
    });
    if (!pool.length) pool = moves.filter(function (m) {
      return !__gameWastefulEngineerAttack(g, cur.seat, safeIntel, m);
    });
    if (!pool.length) pool = moves;
    // 优先非炸弹吃子；其次普通走子；再用随机避免每局雷同
    var scored = pool.map(function (m) {
      var atk = g.occ[g.board.idx[m.from]], def = g.occ[g.board.idx[m.to]];
      var sc = 0;
      if (def) sc += (atk && atk.kind === 'zhadan') ? -3 : 2;
      if (m.suicide) sc -= 5;
      return { m: m, sc: sc + Math.random() * 0.5 };
    });
    scored.sort(function (a, b) { return b.sc - a.sc; });
    pick = scored[0].m;
    var nm = { fenghuo: '烽火', xinghuo: '星火', liaoyuan: '燎原', council: '三军会商' }[cur.engine] || '引擎';
    label = nm + '·补步';
  }
  if (!pick) throw new Error('当前没有合法走法');
  try {
    var traceIntel = safeIntel || __gameBuildIntel(g, cur.seat);
    var engineerOptions = __gameEngineerCaptureOptions(g, cur.seat, traceIntel);
    var pickedLegal = legal[pick.from + '>' + pick.to] || null;
    if (!__GAME.aiTrace) __GAME.aiTrace = [];
    __GAME.aiTrace.push({
      moveNo: g.moveNo + 1, seat: UI_OF_JS[cur.seat], engine: cur.engine, label: label,
      from: pick.from, to: pick.to,
      pickedCapture: !!(pickedLegal && pickedLegal.capture),
      pickedTargetId: pickedLegal && pickedLegal.capture ? pickedLegal.capture.id : null,
      engineerCaptureOptions: engineerOptions,
      intelConflicts: (traceIntel.conflicts || []).slice()
    });
    if (__GAME.aiTrace.length > 300) __GAME.aiTrace.splice(0, __GAME.aiTrace.length - 300);
  } catch (_) {}
  g.applyMove(pick.from, pick.to);
  return JSON.stringify(__gameMakeView(g, { aiLabel: label }));
}

function __gameAiStart(engine) {
  var g = __GAME.g;
  if (g.phase !== 'play') throw new Error('对局已结束');
  if (g.turnSeat === 0) throw new Error('当前是人类回合');
  var seat = g.turnSeat;
  var cur = { engine: engine, seat: seat, candidates: [], asyncDone: true, asyncErr: null, xingResult: null };
  __GAME_AI = cur;
  if (engine === 'fenghuo') {
    cur.candidates.push({ label: '烽火', move: __gameFenghuoMove(g, seat) });
    return __gameFinishAi(cur);
  }
  if (engine === 'liaoyuan') {
    cur.candidates.push({ label: '燎原', move: __gameLiaoyuanMove(g, seat) });
    return __gameFinishAi(cur);
  }
  if (engine === 'xinghuo') {
    __gameStartXinghuo(cur, g, seat);
    return '__PENDING__';
  }
  // 三军会商：烽火 + 燎原同步，星火异步
  cur.candidates.push({ label: '烽火', move: __gameFenghuoMove(g, seat) });
  cur.candidates.push({ label: '燎原', move: __gameLiaoyuanMove(g, seat) });
  __gameStartXinghuo(cur, g, seat);
  return '__PENDING__';
}

globalThis.__gameCommand = function (reqJson) {
  try {
    var req = JSON.parse(reqJson || '{}');
    var maps = __GAME ? __GAME.maps : null;
    if (req.cmd === 'new') return __gameNew(req);
    if (!__GAME) throw new Error('尚未开始对局');
    var g = __GAME.g;
    if (req.cmd === 'view') return JSON.stringify(__gameMakeView(g));
    if (req.cmd === 'move') return __gameDoMove(req);
    if (req.cmd === 'ai') {
      var eng = req.engine;
      if (!eng && __GAME.engines) eng = __GAME.engines[String(UI_OF_JS[g.turnSeat])] || __GAME.engines[UI_OF_JS[g.turnSeat]];
      return __gameAiStart(eng || 'fenghuo');
    }
    if (req.cmd === 'review') {
      if (g.phase !== 'over' && !(g.result && g.result.over)) throw new Error('对局尚未结束');
      __GAME.revealAll = true; return JSON.stringify(__gameMakeView(g, { fullReveal: true }));
    }
    if (req.cmd === 'export') {
      // 允许未终局导出当前进度，便于把问题棋谱发给开发者；文件内会标注含完整布阵。
      return __gameExport();
    }
    if (req.cmd === 'selftest_end') {
      g.phase = 'over'; g.result = { over: true, winners: [0, 2], reason: '自测结束' };
      return JSON.stringify({ ok: true });
    }
    if (req.cmd === 'resign') { g.resign(0, false); return JSON.stringify(__gameMakeView(g)); }
    if (req.cmd === 'draw') { g.draw('drawAgreed'); return JSON.stringify(__gameMakeView(g)); }
    if (req.cmd === 'end') {
      // 玩家主动结束：无论对局进行到何种程度（含已出局观战、轮到 AI），都按玩家意见立即终止
      if (g.phase === 'play') {
        g.phase = 'over';
        g.result = { over: true, winners: [], reason: 'playerEnded' };
        __GAME_AI = null;
      }
      return JSON.stringify(__gameMakeView(g));
    }
    if (req.cmd === 'debugTruth') {
      // 仅自测脚本使用：返回真实棋子军衔，供隐藏信息自动化测试比对（绝不供界面调用）
      var truth = g.pieces.map(function (p) { var rc = (maps || __gameMaps(g)).rcByCellId[p.cell] || {r:-1,c:-1}; return { id: parseInt(String(p.id).replace(/^p/,''),10), side: UI_OF_JS[p.side], kind: p.kind, alive: p.alive, r: rc.r, c: rc.c }; });
      return JSON.stringify({ ok: true, pieces: truth, turnSeat: UI_OF_JS[g.turnSeat], phase: g.phase, moveNo: g.moveNo, result: g.result });
    }
    throw new Error('未知指令：' + req.cmd);
  } catch (e) { return __gameError(e); }
};

globalThis.__gameFinish = function () {
  try {
    var cur = __GAME_AI;
    if (!cur) return __gameError(new Error('没有进行中的 AI 请求'));
    if (!cur.asyncDone) return '__PENDING__';
    __GAME_AI = null;
    return __gameFinishAi(cur);
  } catch (e) { __GAME_AI = null; return __gameError(e); }
};
