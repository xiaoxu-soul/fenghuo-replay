/* 烽火军棋核心 + 烽火/星火/燎原 引擎（由 fenghuo_ref 源码内联打包） */

/* ===== core/const.js ===== */
/* ============================================================
 * 烽火军棋 —— 常量定义
 * 依据《军棋软件功能与规则说明书》表4/表5/表6/表7/表8
 * ============================================================ */
(function (global) {
  'use strict';

  // 军衔定义（rank 值越大军衔越高，普通吃子按此比较）
  const RANKS = {
    SILING:    { id: 'siling',    name: '司令', rank: 40, count: 1, score: 100 },
    JUNZHANG:  { id: 'junzhang',  name: '军长', rank: 39, count: 1, score: 80 },
    SHIZHANG:  { id: 'shizhang',  name: '师长', rank: 38, count: 2, score: 65 },
    LVZHANG:   { id: 'lvzhang',   name: '旅长', rank: 37, count: 2, score: 50 },
    TUANZHANG: { id: 'tuanzhang', name: '团长', rank: 36, count: 2, score: 40 },
    YINGZHANG: { id: 'yingzhang', name: '营长', rank: 35, count: 2, score: 32 },
    LIANZHANG: { id: 'lianzhang', name: '连长', rank: 34, count: 3, score: 24 },
    PAIZHANG:  { id: 'paizhang',  name: '排长', rank: 33, count: 3, score: 18 },
    GONGBING:  { id: 'gongbing',  name: '工兵', rank: 32, count: 3, score: 22 },
    ZHADAN:    { id: 'zhadan',    name: '炸弹', rank: -1, count: 2, score: 45 },
    DILEI:     { id: 'dilei',     name: '地雷', rank: -2, count: 3, score: 26 },
    JUNQI:     { id: 'junqi',     name: '军旗', rank: -3, count: 1, score: 0 }
  };
  const PIECE_ORDER = ['siling', 'junzhang', 'shizhang', 'lvzhang', 'tuanzhang',
    'yingzhang', 'lianzhang', 'paizhang', 'gongbing', 'zhadan', 'dilei', 'junqi'];
  const PIECE_MAP = {};
  PIECE_ORDER.forEach(function (k) { PIECE_MAP[k] = RANKS[k.toUpperCase()]; });
  // 每方 25 枚自检（表4）
  const TOTAL_PER_SIDE = PIECE_ORDER.reduce(function (s, k) { return s + PIECE_MAP[k].count; }, 0); // 25

  // AI 子力分值（文档9.4），军旗单独用 ±10000
  const EVAL_SCORE = {};
  PIECE_ORDER.forEach(function (k) { EVAL_SCORE[k] = PIECE_MAP[k].score; });

  // 格子类型
  const CELL = { STATION: 'station', CAMP: 'camp', HQ: 'hq', XING: 'xing', BIAN: 'bian', ZHONG: 'zhong' };

  // 16 项规则开关（表7）—— id、默认值、含义
  const SWITCHES = [
    { id: 'flagRevealOnCommanderDeath', name: '司令阵亡亮旗', def: true,  desc: '司令一死，该方军旗位置必须亮出' },
    { id: 'flagNeedMinesCleared',       name: '扛旗前须挖光地雷', def: true,  desc: '必须先清除该方全部地雷才能扛旗' },
    { id: 'onlyGongbingCarryFlag',      name: '工兵职能扛旗', def: true,  desc: '工兵阵亡后，当前最小常规子继承排雷与扛旗资格；无资格棋子碰军旗判阵亡' },
    { id: 'bombCanKillFlag',            name: '炸弹可炸军旗', def: false, desc: '炸弹撞军旗时炸弹自毁，军旗无损（关闭时）' },
    { id: 'revealLevel',                name: '军衔揭示强度', def: 2,    desc: '0只报胜负 1同尽揭示 2败方揭示（默认） 3全部揭示', isNum: true },
    { id: 'hqCapturable',               name: '大本营内子可被吃', def: true,  desc: '大本营内的普通棋子可以被吃' },
    { id: 'mineMinRow',                 name: '地雷行次下限', def: 5,    desc: '地雷只能放在第5、6行', isNum: true },
    { id: 'bombBannedRow',              name: '炸弹禁用行次', def: 1,    desc: '炸弹不能放在第1行（锋线）', isNum: true },
    { id: 'allyShareIntel',             name: '四国同盟共享情报', def: true,  desc: '同盟之间互见已探明的敌方军衔' },
    { id: 'allyEnterCamps',             name: '同盟可入本方行营', def: false, desc: '同盟棋子不得进入本方行营与大本营（关闭时）' },
    { id: 'moveTimeLimit',              name: '每步思考时限(秒)', def: 25,   desc: '单步超过时限记一次超时', isNum: true },
    { id: 'timeoutLossCount',           name: '超时判负次数', def: 5,    desc: '累计超时达到此次数判负', isNum: true },
    { id: 'drawNoCaptureMoves',         name: '无吃子和棋回合数', def: 120,  desc: '连续无吃子回合数判和，0为不启用', isNum: true },
    { id: 'gongbingRailTurn',           name: '工兵铁路任意转弯', def: true,  desc: '工兵可在铁路拐角处转弯' },
    { id: 'gongbingSurviveMine',        name: '工兵挖雷后存活', def: true,  desc: '工兵与地雷相遇后工兵存活并占格' },
    { id: 'stuckLose',                  name: '无子可动判负', def: true,  desc: '一方无任何合法走法即判负' }
  ];
  const SWITCH_MAP = {};
  SWITCHES.forEach(function (s) { SWITCH_MAP[s.id] = s; });
  function defaultSwitches() {
    const o = {};
    SWITCHES.forEach(function (s) { o[s.id] = s.def; });
    return o;
  }

  // 布子校验提示语（表6，逐字沿用）
  const SETUP_ERRORS = {
    total: '棋子数量必须为 25 枚',
    quota: '棋子种类与规定配额不符',
    campCell: '行营内不能摆子',
    flagHq: '军旗必须放在大本营',
    flagOnly: '军旗只能有一枚',
    mineRows: '地雷只能放在最后两行',
    bombRow: '炸弹不能放在第一行',
    duplicate: '同一格不能放两枚棋子',
    ownSide: '只能在本方阵营内布子'
  };

  // 信息揭示级别（表8）
  const REVEAL = { WINLOSE: 0, MUTUAL: 1, LOSER: 2, ALL: 3 };

  const TIER = { NOVICE: 'novice', VETERAN: 'veteran', COMMANDER: 'commander' };
  // 三档参数（表9）——共用决策流程，仅参数分级
  // v1.0.2 棋力增强：老兵/司令接入多重确定化深搜，预算按两人/四国分档
  const AI_TIERS = {
    novice:    { label: '新手', depth: 1, budgetMs: 10,  blunder: 0.30, topK: 3, temp: 0.20, memory: 0,  method: 'greedy', criticalDepth: 1 },
    veteran:   { label: '老兵', depth: 3, budgetMs: 160, blunder: 0.12, topK: 3, temp: 0.08, memory: 10, method: 'expectimax', criticalDepth: 3 },
    commander: { label: '司令', depth: 4, budgetMs: 900, budgetMs4p: 450, blunder: 0.04, topK: 2, temp: 0.02, memory: 25, method: 'mcts', criticalDepth: 6 }
  };

  // 段位称号（隐藏分映射，本地娱乐数据）
  const TITLES = [
    { min: -1e9, name: '新兵' }, { min: 1000, name: '列兵' }, { min: 1200, name: '中士' },
    { min: 1400, name: '少尉' }, { min: 1600, name: '上尉' }, { min: 1800, name: '少校' },
    { min: 2000, name: '上校' }, { min: 2200, name: '大校' }, { min: 2400, name: '少将' },
    { min: 2600, name: '上将' }, { min: 2800, name: '元帅' }
  ];

  const MODE = { PVE: 'pve', HOTSEAT: 'hotseat', LAN: 'lan', PVE4: 'pve4' };

  const NS = {
    RANKS: RANKS, PIECE_MAP: PIECE_MAP, PIECE_ORDER: PIECE_ORDER, TOTAL_PER_SIDE: TOTAL_PER_SIDE,
    EVAL_SCORE: EVAL_SCORE, CELL: CELL, SWITCHES: SWITCHES, SWITCH_MAP: SWITCH_MAP,
    defaultSwitches: defaultSwitches, SETUP_ERRORS: SETUP_ERRORS, REVEAL: REVEAL,
    AI_TIERS: AI_TIERS, TIER: TIER, TITLES: TITLES, MODE: MODE
  };
  global.JQ = global.JQ || {};
  global.JQ.C = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== core/board.js ===== */
/* ============================================================
 * 烽火军棋 —— 棋盘拓扑（两人 60 格 / 四国 129 格）
 *
 * 几何基准（v1.0.3 起以实物棋盘照片为准）：
 *  - 单方阵营 6 行 5 列；行营自锋线数第 2 行(c2/c4)、第 3 行(c3)、
 *    第 4 行(c2/c4)，共 5 个，呈"二一二"梅花分布；
 *  - 行营八向连通（含 4 条斜线，行营之间可斜连）；
 *  - 大本营位于端线第 6 行 c2/c4；
 *  - 铁路：双方锋线行(r1)整行 + 各方第 5 行(r5)整行为横向铁路；
 *    两侧边列(c1/c5)自 r1 至 r5 为纵向铁路（r5-r6 段为公路）；
 *    前线仅 c1/c3/c5 三列跨界贯通（均为铁路），c2/c4 不跨界；
 *  - 拐点表（文档 4.3）：跨线直角=rt（仅工兵可转）、同线直通=str；
 *    中线桥与锋线相交为直角。
 * ============================================================ */
(function (global) {
  'use strict';
  const C = (typeof require !== 'undefined') ? require('./const.js') : global.JQ.C;

  /* 单方阵营格子（照片基准）：6 行 5 列。
   * row 1 = 锋线（朝向棋盘中心/对方），row 6 = 端线（大本营行） */
  const CAMP_LAYOUT = {
    1: { 1: 'station', 2: 'station', 3: 'station', 4: 'station', 5: 'station' },
    2: { 1: 'station', 2: 'camp', 3: 'station', 4: 'camp', 5: 'station' },
    3: { 1: 'station', 2: 'station', 3: 'camp', 4: 'station', 5: 'station' },
    4: { 1: 'station', 2: 'camp', 3: 'station', 4: 'camp', 5: 'station' },
    5: { 1: 'station', 2: 'station', 3: 'station', 4: 'station', 5: 'station' },
    6: { 1: 'station', 2: 'hq', 3: 'station', 4: 'hq', 5: 'station' }
  };
  const CAMP_NAME = {
    '2,2': '左前营', '2,4': '右前营', '3,3': '中营', '4,2': '左后营', '4,4': '右后营',
    '6,2': '大本营A', '6,4': '大本营B'
  };

  function slotName(type, row, col) {
    if (type === 'camp' || type === 'hq') return CAMP_NAME[row + ',' + col];
    return null;
  }

  function cid(seat, r, c) { return 's' + seat + 'r' + r + 'c' + c; }

  /* 阵营内部连线（照片基准）：
   * 纵向 (r,c)-(r+1,c)：c1/c5 在 r1..r4 段（即 r1-r5 之间）为铁路，
   *   r5-r6 段及其余列均为公路；
   * 横向 (r,c)-(r,c+1)：第 1 行（锋线）与第 5 行为铁路，其余公路；
   * 行营斜线：每个行营与 8 向邻格均有连线（4 斜 + 4 正交，斜线
   *   含行营互连；非行营格之间无斜线）。 */
  function campInternalEdges(seat, out, seen) {
    seen = seen || new Set();
    function add(a, b, kind) {
      const k = a + '|' + b, k2 = b + '|' + a;
      if (seen.has(k) || seen.has(k2)) return;
      seen.add(k); seen.add(k2);
      out.push({ a: a, b: b, kind: kind });
    }
    for (let r = 1; r <= 6; r++) {
      for (let c = 1; c <= 5; c++) {
        if (r < 6) add(cid(seat, r, c), cid(seat, r + 1, c), ((c === 1 || c === 5) && r <= 4) ? 'rail' : 'road');
        if (c < 5) add(cid(seat, r, c), cid(seat, r, c + 1), (r === 1 || r === 5) ? 'rail' : 'road');
        if (CAMP_LAYOUT[r][c] === 'camp') {
          [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (d) {
            const rr = r + d[0], cc = c + d[1];
            if (rr < 1 || rr > 6 || cc < 1 || cc > 5) return;
            add(cid(seat, r, c), cid(seat, rr, cc), 'road');
          });
        }
      }
    }
  }

  /* 通用：构建邻接表 + 索引 */
  function build(def) {
    const ids = def.cells.map(function (cc) { return cc.id; });
    const idx = {};
    ids.forEach(function (id, i) { idx[id] = i; });
    const adj = def.cells.map(function () { return []; });
    const railAdj = def.cells.map(function () { return []; });
    def.edges.forEach(function (e) {
      const ia = idx[e.a], ib = idx[e.b];
      adj[ia].push({ to: ib, kind: e.kind });
      adj[ib].push({ to: ia, kind: e.kind });
      if (e.kind === 'rail') { railAdj[ia].push(ib); railAdj[ib].push(ia); }
    });
    // 拐点表转成 index 形式 { cellIdx: Map("ia,ib" -> class) }
    const turnMap = {};
    Object.keys(def.turns).forEach(function (cellId) {
      const t = def.turns[cellId], m = new Map(), ci = idx[cellId];
      Object.keys(t).forEach(function (pair) {
        const p = pair.split('|');
        m.set(idx[p[0]] + ',' + idx[p[1]], t[pair]);
        m.set(idx[p[1]] + ',' + idx[p[0]], t[pair]);
      });
      turnMap[ci] = m;
    });
    return {
      id: def.id, is4p: def.is4p, cellIds: ids, idx: idx, cells: def.cells,
      adj: adj, railAdj: railAdj, turns: turnMap, edges: def.edges,
      N: def.cells.length
    };
  }

  /* ---------------- 两人陆战棋（60 格，照片基准） ----------------
   * 座位 0=南方（玩家/红），座位 1=北方（蓝），双方正面相对。
   * 北方为镜像视角：北方的 c1 在南方视角的右侧。
   * 前线跨界（均为铁路）：西桥 s0r1c1—s1r1c5；中桥 s0r1c3—s1r1c3；
   * 东桥 s0r1c5—s1r1c1。c2/c4 列不跨界。
   * 铁路枢纽：锋线角 4 处 T 型（纵线↔桥直通；锋线转出为直角）、
   * 锋线中点 2 处 T 型（锋线直通；转桥为直角）、第 5 行角 4 处 L 型
   * （纵线↔横线直角）。 */
  function build2p() {
    const cells = [], edges = [], turns = {};
    for (let seat = 0; seat <= 1; seat++) {
      for (let r = 1; r <= 6; r++) for (let c = 1; c <= 5; c++) {
        const t = CAMP_LAYOUT[r][c];
        // 渲染坐标：北营在上、南营在下；北营镜像（其c1在右）
        let x, y;
        if (seat === 0) { x = c; y = 6 + r; } else { x = 6 - c; y = 7 - r; }
        cells.push({ id: cid(seat, r, c), type: t, owner: seat, seat: seat, row: r, col: c, name: slotName(t, r, c), x: x, y: y });
      }
      campInternalEdges(seat, edges);
    }
    edges.push({ a: 's0r1c1', b: 's1r1c5', kind: 'rail' }); // 西桥（a 列贯通）
    edges.push({ a: 's0r1c3', b: 's1r1c3', kind: 'rail' }); // 中桥（c 列跨界段）
    edges.push({ a: 's0r1c5', b: 's1r1c1', kind: 'rail' }); // 东桥（e 列贯通）

    // 拐点表——锋线角 T 枢纽（4 处）：本方边路纵线 直通 桥线；
    // 锋线与桥/与本方纵线均为直角（仅工兵可转）
    function corner(seat, side) { // side: 'L'=c1侧, 'R'=c5侧（己方坐姿视角）
      const cell = side === 'L' ? cid(seat, 1, 1) : cid(seat, 1, 5);
      const frontNb = side === 'L' ? cid(seat, 1, 2) : cid(seat, 1, 4);
      const colNb = cid(seat, 2, side === 'L' ? 1 : 5);
      // 北方镜像：其 c1（东侧）接东桥 s0r1c5，其 c5（西侧）接西桥 s0r1c1
      const bridgeNb = seat === 0
        ? (side === 'L' ? 's1r1c5' : 's1r1c1')
        : (side === 'L' ? 's0r1c5' : 's0r1c1');
      turns[cell] = {};
      turns[cell][colNb + '|' + bridgeNb] = 'str';
      turns[cell][frontNb + '|' + bridgeNb] = 'rt';
      turns[cell][frontNb + '|' + colNb] = 'rt';
    }
    corner(0, 'L'); corner(0, 'R'); corner(1, 'L'); corner(1, 'R');

    // 拐点表——锋线中点 T 枢纽（2 处）：锋线直通；转中桥为直角
    [['s0r1c3', 's0r1c2', 's0r1c4', 's1r1c3'], ['s1r1c3', 's1r1c2', 's1r1c4', 's0r1c3']].forEach(function (j) {
      turns[j[0]] = {};
      turns[j[0]][j[1] + '|' + j[2]] = 'str';
      turns[j[0]][j[1] + '|' + j[3]] = 'rt';
      turns[j[0]][j[2] + '|' + j[3]] = 'rt';
    });

    // 拐点表——第 5 行角 L 枢纽（4 处）：边路纵线与第 5 行横线直角
    [['s0r5c1', 's0r4c1', 's0r5c2'], ['s0r5c5', 's0r4c5', 's0r5c4'],
     ['s1r5c1', 's1r4c1', 's1r5c2'], ['s1r5c5', 's1r4c5', 's1r5c4']].forEach(function (j) {
      turns[j[0]] = {};
      turns[j[0]][j[1] + '|' + j[2]] = 'rt';
    });

    return build({ id: '2p', is4p: false, cells: cells, edges: edges, turns: turns });
  }

  /* ---------------- 四国军棋（129 格） ----------------
   * 座位按顺时针编号：0=南(下) 1=西(左) 2=北(上) 3=东(右)
   * 行棋顺序逆时针（边锋口径）：0→3→2→1 轮转。
   * 同盟：0-2（南北）、1-3（东西）。
   * 阵营几何与两人局同构（照片基准）：行营第2/3/4行+斜线、
   * r1/r5 横向铁路、边列 r1-r5 纵向铁路。
   * 中央九宫：4星位(角) + 4边宫(边中点) + 1中宫(天元)。
   * 大直线（工兵/直行通路）：
   *   西线 x=7：  南.c1 ─ 西南星 ─ 西边宫 ─ 西北星 ─ 北.c5
   *   东线 x=11： 南.c5 ─ 东南星 ─ 东边宫 ─ 东北星 ─ 北.c1
   *   南线 y=11： 西.c5 ─ 西南星 ─ 南边宫 ─ 东南星 ─ 东.c1
   *   北线 y=7：  西.c1 ─ 西北星 ─ 北边宫 ─ 东北星 ─ 东.c5
   * 渲染坐标：17×17 抽象格（中心 3×3 位于 7/9/11，星位与各边路对齐） */
  function build4p() {
    const cells = [], edges = [], turns = {};
    const seen = new Set();
    // —— 四个阵营（每个阵营 6×5，按各自坐姿视角定义 c1..c5）——
    function posOf(seat, r, c) {
      switch (seat) {
        case 0: return { x: 6 + c, y: 11 + r };          // 南：向下延伸，c1 在西；r1 与南边宫相邻
        case 1: return { x: 7 - r, y: 6 + c };           // 西：向左延伸，c1 在北；r1 与西边宫相邻
        case 2: return { x: 12 - c, y: 7 - r };          // 北：向上延伸，c1 在东（镜像）；r1 与北边宫相邻
        case 3: return { x: 11 + r, y: 12 - c };         // 东：向右延伸，c1 在南（镜像）；r1 与东边宫相邻
      }
    }
    for (let seat = 0; seat <= 3; seat++) {
      for (let r = 1; r <= 6; r++) for (let c = 1; c <= 5; c++) {
        const t = CAMP_LAYOUT[r][c], p = posOf(seat, r, c);
        cells.push({ id: cid(seat, r, c), type: t, owner: seat, seat: seat, row: r, col: c, name: slotName(t, r, c), x: p.x, y: p.y });
      }
      campInternalEdges(seat, edges, seen);
    }
    // —— 中央九宫 ——
    const X = {
      'x-SW': { x: 7, y: 11 }, 'x-S': { x: 9, y: 11 }, 'x-SE': { x: 11, y: 11 },
      'x-W': { x: 7, y: 9 }, 'x-C': { x: 9, y: 9 }, 'x-E': { x: 11, y: 9 },
      'x-NW': { x: 7, y: 7 }, 'x-N': { x: 9, y: 7 }, 'x-NE': { x: 11, y: 7 }
    };
    const XNAME = { 'x-SW': '西南星', 'x-S': '南边宫', 'x-SE': '东南星', 'x-W': '西边宫', 'x-C': '中宫', 'x-E': '东边宫', 'x-NW': '西北星', 'x-N': '北边宫', 'x-NE': '东北星' };
    Object.keys(X).forEach(function (id) {
      const t = id.indexOf('SW') >= 0 || id.indexOf('SE') >= 0 || id.indexOf('NW') >= 0 || id.indexOf('NE') >= 0 ? C.CELL.XING :
        (id === 'x-C' ? C.CELL.ZHONG : C.CELL.BIAN);
      cells.push({ id: id, type: t, owner: -1, seat: -1, row: -1, col: -1, name: XNAME[id], x: X[id].x, y: X[id].y });
    });
    // 九宫环线（铁路）+ 中宫十字（铁路）
    ['x-SW|x-S', 'x-S|x-SE', 'x-SE|x-E', 'x-E|x-NE', 'x-NE|x-N', 'x-N|x-NW', 'x-NW|x-W', 'x-W|x-SW',
      'x-S|x-C', 'x-N|x-C', 'x-W|x-C', 'x-E|x-C'].forEach(function (p) {
        const q = p.split('|'); edges.push({ a: q[0], b: q[1], kind: 'rail' });
      });
    // —— 各方锋线与九宫的连接 ——
    // 铁路（边路纵线直通星位）：南: c1→西南星, c5→东南星；西: c1→西北星, c5→西南星；
    // 北: c1→东北星, c5→西北星；东: c1→东南星, c5→东北星
    edges.push({ a: 's0r1c1', b: 'x-SW', kind: 'rail' }); edges.push({ a: 's0r1c5', b: 'x-SE', kind: 'rail' });
    edges.push({ a: 's1r1c1', b: 'x-NW', kind: 'rail' }); edges.push({ a: 's1r1c5', b: 'x-SW', kind: 'rail' });
    edges.push({ a: 's2r1c1', b: 'x-NE', kind: 'rail' }); edges.push({ a: 's2r1c5', b: 'x-NW', kind: 'rail' });
    edges.push({ a: 's3r1c1', b: 'x-SE', kind: 'rail' }); edges.push({ a: 's3r1c5', b: 'x-NE', kind: 'rail' });
    // 相邻两家锋线角之间的斜向铁路（四国交界切角）。
    [
      ['s0r1c1', 's1r1c5'], ['s0r1c5', 's3r1c1'],
      ['s1r1c1', 's2r1c5'], ['s2r1c1', 's3r1c5']
    ].forEach(function (p) { edges.push({ a: p[0], b: p[1], kind: 'rail' }); });
    // 公路（锋线中路直连边宫）
    edges.push({ a: 's0r1c3', b: 'x-S', kind: 'rail' }); edges.push({ a: 's1r1c3', b: 'x-W', kind: 'rail' });
    edges.push({ a: 's2r1c3', b: 'x-N', kind: 'rail' }); edges.push({ a: 's3r1c3', b: 'x-E', kind: 'rail' });

    // ——拐点表——
    // 星位（4条铁路交汇）：相对方向两两直通；其余成对为直角
    function star(id, n, s, w, e) {
      turns[id] = {};
      turns[id][n + '|' + s] = 'str'; turns[id][w + '|' + e] = 'str';
      [n, s].forEach(function (a) { [w, e].forEach(function (b) { turns[id][a + '|' + b] = 'rt'; }); });
    }
    star('x-SW', 'x-W', 's0r1c1', 's1r1c5', 'x-S');
    star('x-SE', 'x-E', 's0r1c5', 'x-S', 's3r1c1');
    star('x-NW', 's2r1c5', 'x-W', 's1r1c1', 'x-N');
    star('x-NE', 's2r1c1', 'x-E', 'x-N', 's3r1c5');
    // 边宫（3条铁路 + 1条公路）：沿环线两星位直通；向中宫为直角
    function bian(id, w, e, c, railNb) {
      turns[id] = {};
      turns[id][w + '|' + e] = 'str';
      turns[id][railNb + '|' + c] = 'str';
      turns[id][w + '|' + c] = 'rt'; turns[id][e + '|' + c] = 'rt';
      turns[id][w + '|' + railNb] = 'rt'; turns[id][e + '|' + railNb] = 'rt';
    }
    bian('x-S', 'x-SW', 'x-SE', 'x-C', 's0r1c3');
    bian('x-N', 'x-NW', 'x-NE', 'x-C', 's2r1c3');
    bian('x-W', 'x-SW', 'x-NW', 'x-C', 's1r1c3');
    bian('x-E', 'x-SE', 'x-NE', 'x-C', 's3r1c3');
    // 锋线中点与边宫直连（铁路）：锋线横线直通，转入中央为直角
    [['s0r1c3', 's0r1c2', 's0r1c4', 'x-S'], ['s1r1c3', 's1r1c2', 's1r1c4', 'x-W'],
     ['s2r1c3', 's2r1c2', 's2r1c4', 'x-N'], ['s3r1c3', 's3r1c2', 's3r1c4', 'x-E']].forEach(function (j) {
      turns[j[0]] = {};
      turns[j[0]][j[1] + '|' + j[2]] = 'str';
      turns[j[0]][j[1] + '|' + j[3]] = 'rt'; turns[j[0]][j[2] + '|' + j[3]] = 'rt';
    });
    // 中宫（4铁路）：南北直通、东西直通，交叉直角
    turns['x-C'] = {
      'x-N|x-S': 'str', 'x-W|x-E': 'str',
      'x-N|x-W': 'rt', 'x-N|x-E': 'rt', 'x-S|x-W': 'rt', 'x-S|x-E': 'rt'
    };
    // 各方锋线两端 T 枢纽：本方边路纵线 直通 星位；锋线转出为直角
    function campCorner(seat, side) {
      const cell = side === 'L' ? cid(seat, 1, 1) : cid(seat, 1, 5);
      const frontNb = side === 'L' ? cid(seat, 1, 2) : cid(seat, 1, 4);
      const colNb = cid(seat, 2, side === 'L' ? 1 : 5);
      const starNb = starOfCampSide(seat, side);
      const diagNb = adjacentCorner(seat, side);
      turns[cell] = {};
      turns[cell][colNb + '|' + starNb] = 'str';
      turns[cell][frontNb + '|' + starNb] = 'rt';
      turns[cell][frontNb + '|' + colNb] = 'rt';
      // 四国仅四条交界外切弧形铁路允许普通棋子通过：
      // 它连接的是双方外侧边路（r2 方向），不是本方中央锋线。
      // 斜铁路接锋线、接内侧星位均按直角分叉处理，只有工兵可转。
      turns[cell][diagNb + '|' + colNb] = 'str';
      turns[cell][diagNb + '|' + frontNb] = 'rt';
      turns[cell][diagNb + '|' + starNb] = 'rt';
    }
    for (let seat = 0; seat <= 3; seat++) { campCorner(seat, 'L'); campCorner(seat, 'R'); }
    // 各方第 5 行角 L 枢纽：边路纵线与第 5 行横线直角（4 方 × 2）
    for (let seat = 0; seat <= 3; seat++) {
      turns[cid(seat, 5, 1)] = {};
      turns[cid(seat, 5, 1)][cid(seat, 4, 1) + '|' + cid(seat, 5, 2)] = 'rt';
      turns[cid(seat, 5, 5)] = {};
      turns[cid(seat, 5, 5)][cid(seat, 4, 5) + '|' + cid(seat, 5, 4)] = 'rt';
    }
    return build({ id: '4p', is4p: true, cells: cells, edges: edges, turns: turns });
  }

  function starOfCampSide(seat, side) {
    // 各方 c1/c5 边路直通到哪个星位
    const table = {
      0: { L: 'x-SW', R: 'x-SE' },
      1: { L: 'x-NW', R: 'x-SW' },
      2: { L: 'x-NE', R: 'x-NW' },
      3: { L: 'x-SE', R: 'x-NE' }
    };
    return table[seat][side];
  }

  function adjacentCorner(seat, side) {
    // 同一交界星位另一侧的相邻国家锋线角。
    const table = {
      0: { L: cid(1, 1, 5), R: cid(3, 1, 1) },
      1: { L: cid(2, 1, 5), R: cid(0, 1, 1) },
      2: { L: cid(3, 1, 5), R: cid(1, 1, 1) },
      3: { L: cid(0, 1, 5), R: cid(2, 1, 1) }
    };
    return table[seat][side];
  }

  const NS = { build2p: build2p, build4p: build4p, cid: cid, campLayout: CAMP_LAYOUT, campName: CAMP_NAME };
  global.JQ = global.JQ || {};
  global.JQ.Board = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== core/rules.js ===== */
/* ============================================================
 * 烽火军棋 —— 规则引擎（走法生成 / 吃子判定 / 布阵校验 / 随机布阵）
 * 全部纯函数；不持有任何状态。
 * ============================================================ */
(function (global) {
  'use strict';
  const Load = (typeof require !== 'undefined') ? { C: require('./const.js'), Board: require('./board.js') } : { C: global.JQ.C, Board: global.JQ.Board };
  const C = Load.C;

  /* ---------- 工兵职能继承 ----------
   * 己方工兵全部阵亡后，当前军衔最低的常规作战子（排长→连长→……）
   * 继承排雷与扛旗资格。炸弹/地雷/军旗没有可比较军衔，不参与继承。
   * 每次实时扫描，因此最小子继续阵亡后会自动顺延到下一级。 */
  function engineerInheritorKind(state, side) {
    if (!state || !Array.isArray(state.pieces)) return null;
    if (state.pieces.some(p => p && p.alive && p.side === side && p.kind === 'gongbing')) return null;
    let kind = null, minRank = Infinity;
    state.pieces.forEach(p => {
      if (!p || !p.alive || p.side !== side || !C.PIECE_MAP[p.kind]) return;
      const rank = C.PIECE_MAP[p.kind].rank;
      if (rank < 33) return; // 排除炸弹(-1)、地雷(-2)、军旗(-3)；排长33为最小常规子
      if (rank < minRank) { minRank = rank; kind = p.kind; }
    });
    return kind;
  }

  function hasEngineerRole(state, piece) {
    if (!piece || !piece.alive) return false;
    if (piece.kind === 'gongbing') return true;
    if (!state || !state.sw || state.sw.engineerInheritance === false) return false;
    return engineerInheritorKind(state, piece.side) === piece.kind;
  }

  /* ---------- 吃子判定（表5 纯函数） ----------
   * engineerAction 由 hasEngineerRole(state, attacker) 计算；
   * 直接调用本函数且不传该参数时，仅原生工兵拥有排雷/扛旗资格。 */
  function resolveBattle(atkKind, defKind, defCellType, sw, engineerAction) {
    const r = {
      blocked: false, attackerDies: false, defenderDies: false, flagCaptured: false,
      revealAttacker: false, revealDefender: false, result: ''
    };
    if (defCellType === C.CELL.CAMP) { r.blocked = true; return r; } // 行营安全岛
    if (atkKind === 'zhadan') {
      if (defKind === 'junqi') {
        if (sw.bombCanKillFlag) { r.attackerDies = true; r.defenderDies = true; r.flagCaptured = true; r.result = 'flag'; }
        else { r.attackerDies = true; r.result = 'bombSelfOnFlag'; } // 炸弹自毁，军旗无损
      } else { r.attackerDies = true; r.defenderDies = true; r.result = 'mutual'; }
      r.revealAttacker = true; r.revealDefender = true; return r;
    }
    if (defKind === 'zhadan') {
      r.attackerDies = true; r.defenderDies = true; r.result = 'mutual';
      r.revealAttacker = true; r.revealDefender = true; return r;
    }
    if (defKind === 'dilei') {
      if (atkKind === 'gongbing' || engineerAction) {
        r.defenderDies = true; r.result = 'digMine';
        if (!sw.gongbingSurviveMine) { r.attackerDies = true; r.result = 'mutual'; }
        r.revealAttacker = true; r.revealDefender = true;
      } else {
        r.attackerDies = true; r.result = 'hitMine';
        r.revealAttacker = true; r.revealDefender = true; // 接触地雷即暴露地雷（主流口径）
      }
      return r;
    }
    if (defKind === 'junqi') {
      if (atkKind === 'gongbing' || engineerAction || !sw.onlyGongbingCarryFlag) {
        r.defenderDies = true; r.flagCaptured = true; r.result = 'flag';
      } else {
        r.attackerDies = true; r.result = 'flagDeny'; // 碰军旗阵亡
      }
      r.revealAttacker = true; r.revealDefender = true; return r;
    }
    const a = C.PIECE_MAP[atkKind].rank, d = C.PIECE_MAP[defKind].rank;
    if (a > d) { r.defenderDies = true; r.result = 'win'; r.revealDefender = true; }
    else if (a < d) { r.attackerDies = true; r.result = 'lose'; r.revealAttacker = true; }
    else { r.attackerDies = true; r.defenderDies = true; r.result = 'mutual'; r.revealAttacker = true; r.revealDefender = true; }
    return r;
  }

  /* ---------- 布子校验（表6，提示语逐字沿用） ----------
   * setup: { cellId: kind }；ownCells: { cellId: cellObj } */
  function validateSetup(setup, ownCells, sw) {
    const errs = [];
    const seen = Object.keys(setup);
    const counts = {};
    seen.forEach(function (id) { const k = setup[id]; counts[k] = (counts[k] || 0) + 1; });
    const total = Object.keys(counts).reduce(function (s, k) { return s + counts[k]; }, 0);
    if (total !== C.TOTAL_PER_SIDE) errs.push(C.SETUP_ERRORS.total);
    let quotaBad = false;
    C.PIECE_ORDER.forEach(function (k) { if ((counts[k] || 0) !== C.PIECE_MAP[k].count) quotaBad = true; });
    for (const k in counts) if (!C.PIECE_MAP[k]) quotaBad = true;
    if (quotaBad) errs.push(C.SETUP_ERRORS.quota);
    seen.forEach(function (id) {
      const cell = ownCells[id], kind = setup[id];
      if (!cell) { errs.push(C.SETUP_ERRORS.ownSide); return; }
      if (cell.type === C.CELL.CAMP) errs.push(C.SETUP_ERRORS.campCell);
      if (kind === 'junqi' && cell.type !== C.CELL.HQ) errs.push(C.SETUP_ERRORS.flagHq);
      if (kind === 'dilei' && cell.row < (sw.mineMinRow || 5)) errs.push(C.SETUP_ERRORS.mineRows);
      if (kind === 'zhadan' && cell.row === (sw.bombBannedRow || 1)) errs.push(C.SETUP_ERRORS.bombRow);
    });
    return errs.filter(function (v, i, a) { return a.indexOf(v) === i; });
  }

  /* ---------- 随机布阵（文档第6章顺序 + 回头校验） ---------- */
  function randomSetup(board, seat, sw, rng) {
    rng = rng || Math.random;
    const own = {};
    board.cells.forEach(function (cell) { if (cell.owner === seat && cell.type !== C.CELL.CAMP) own[cell.id] = cell; });
    for (let attempt = 0; attempt < 2000; attempt++) {
      const free = Object.keys(own), setup = {};
      function take(filter) {
        const cand = free.filter(filter);
        if (!cand.length) return null;
        const id = cand[Math.floor(rng() * cand.length)];
        free.splice(free.indexOf(id), 1);
        return id;
      }
      const id0 = take(function (c) { return own[c].type === C.CELL.HQ; });
      if (!id0) continue;
      setup[id0] = 'junqi';
      let mined = 0;
      while (mined < 3) {
        const id = take(function (c) { const cc = own[c]; return cc.row >= (sw.mineMinRow || 5); });
        if (!id) break;
        setup[id] = 'dilei'; mined++;
      }
      if (mined < 3) continue;
      let bombed = 0;
      while (bombed < 2) {
        const id = take(function (c) { const cc = own[c]; return cc.row !== (sw.bombBannedRow || 1) && cc.type !== C.CELL.HQ; });
        if (!id) break;
        setup[id] = 'zhadan'; bombed++;
      }
      if (bombed < 2) continue;
      const rest = [];
      C.PIECE_ORDER.forEach(function (k) {
        const n = C.PIECE_MAP[k].count - (k === 'junqi' || k === 'dilei' || k === 'zhadan' ? C.PIECE_MAP[k].count : 0);
        for (let i = 0; i < n; i++) rest.push(k);
      });
      let ok = true;
      rest.forEach(function (k) {
        const id = take(function (c) { return own[c].type !== C.CELL.HQ; });
        if (!id) { ok = false; return; }
        setup[id] = k;
      });
      if (!ok) continue;
      if (!validateSetup(setup, own, sw).length) return setup;
    }
    throw new Error('randomSetup: 无法生成合法布阵（不应发生）');
  }

  /* ---------- 观察辅助 ---------- */
  function isAllies(a, b, is4p, fourMode) {
    if (a === b) return true;
    if (!is4p || fourMode === 'chaos') return false;
    return ((a + 2) % 4) === b;
  }

  /* ---------- 走法生成 ---------- */
  function pieceMobile(p) {
    return p.alive && p.kind !== 'dilei' && p.kind !== 'junqi';
  }

  /* 完整真值状态直接数地雷；AI/UI 观察状态不能看到未揭示地雷种类，
     但可使用 Game.observe 给出的各方剩余雷数。 */
  function sideHasMines(state, side) {
    if (state.mineCounts && Object.prototype.hasOwnProperty.call(state.mineCounts, side)) {
      return Number(state.mineCounts[side]) > 0;
    }
    return state.pieces.some(function (q) {
      return q.side === side && q.kind === 'dilei' && q.alive;
    });
  }

  function legalTargets(state, pieceId) {
    const board = state.board, occ = state.occ, sw = state.sw;
    const p = state.pieceById[pieceId];
    const out = [];
    if (!p || !p.alive || !pieceMobile(p)) return out;
    const fromCell = board.idx[p.cell];
    if (board.cells[fromCell].type === C.CELL.HQ) return out; // 入大本营即冻结
    const isGB = p.kind === 'gongbing';
    const canDoEngineerDuty = isGB || hasEngineerRole(state, p);

    function canLand(targetIdx) {
      const tp = occ[targetIdx];
      const tCell = board.cells[targetIdx];
      if (tp === null || tp === undefined) {
        // 空格：同盟行营/大本营开关
        if (board.is4p && tCell.owner >= 0 && tCell.owner !== p.side &&
          isAllies(p.side, tCell.owner, board.is4p, state.fourMode) && !sw.allyEnterCamps &&
          (tCell.type === C.CELL.CAMP || tCell.type === C.CELL.HQ)) return { ok: false };
        return { ok: true, capture: null };
      }
      if (tp.side === p.side) return { ok: false }; // 己方
      if (board.is4p && isAllies(p.side, tp.side, board.is4p, state.fourMode)) {
        // 同盟占格不可穿/停
        if (!sw.allyEnterCamps && (tCell.type === C.CELL.CAMP || tCell.type === C.CELL.HQ)) return { ok: false };
        return { ok: false }; // 同盟棋子所在格不可进入
      }
      if (tCell.type === C.CELL.CAMP) return { ok: false }; // 行营安全岛
      if (!sw.hqCapturable && tCell.type === C.CELL.HQ) return { ok: false };
      const targetIsFlag = tp.kind === 'junqi' ||
        (state.flagCells && state.flagCells[tp.side] === tp.cell);
      if (targetIsFlag) {
        const canCarry = canDoEngineerDuty || !sw.onlyGongbingCarryFlag;
        if (sw.flagNeedMinesCleared && sideHasMines(state, tp.side)) {
          // 雷未清时，任何子都不能把军旗作为合法攻击目标，避免 AI 反复选到必拒走法。
          return { ok: false, reason: '扛旗前须先挖光该方地雷' };
        }
        // 雷已清但无扛旗资格：允许作为自杀式碰旗候选，战斗时攻方阵亡、军旗不丢。
        if (!canCarry) return { ok: true, capture: tp, suicide: true };
      }
      return { ok: true, capture: tp };
    }

    // —— 单步（公路与铁路单步）——
    board.adj[fromCell].forEach(function (e) {
      const land = canLand(e.to);
      if (land.ok) out.push({ from: p.cell, to: board.cellIds[e.to], capture: land.capture || null, suicide: !!land.suicide, viaRail: e.kind === 'rail', multi: false, piece: pieceId });
    });

    // —— 铁路多步 ——
    const visited = new Set(), results = new Map();
    function dfs(cur, prev) {
      board.railAdj[cur].forEach(function (nb) {
        if (nb === prev) return;
        // 拐点校验：prev→cur→nb（首段 prev=-1 不校验）
        // 有拐点表但缺项时保守视为直角（仅工兵可过，且受开关控制）；
        // 无表（纯直通格）视为直行
        if (prev >= 0) {
          const t = board.turns[cur];
          let cls = 'str';
          if (t) {
            const v = t.get(prev + ',' + nb);
            cls = (v === undefined) ? 'rt' : v;
          }
          if (cls === 'rt' && !(isGB && sw.gongbingRailTurn)) return;
        }
        const land = canLand(nb);
        if (!land.ok) return;
        const tp = occ[nb];
        if (tp !== null && tp !== undefined) { // 敌子：攻击，路径终止
          if (!results.has(nb)) {
            results.set(nb, true);
            out.push({ from: p.cell, to: board.cellIds[nb], capture: tp, suicide: !!land.suicide, viaRail: true, multi: true, piece: pieceId });
          }
          return;
        }
        const key = prev + '>' + cur + '>' + nb;
        if (visited.has(key)) return;
        visited.add(key);
        if (!results.has(nb)) {
          results.set(nb, true);
          out.push({ from: p.cell, to: board.cellIds[nb], capture: null, suicide: false, viaRail: true, multi: true, piece: pieceId });
        }
        dfs(nb, cur);
      });
    }
    dfs(fromCell, -1);

    const seen = new Set(), dedup = [];
    out.forEach(function (m) { if (!seen.has(m.to)) { seen.add(m.to); dedup.push(m); } });
    return dedup;
  }

  function allMoves(state, side) {
    const list = [];
    state.pieces.forEach(function (p) {
      if (p.side === side && p.alive) {
        legalTargets(state, p.id).forEach(function (m) { list.push(m); });
      }
    });
    return list;
  }


/* ============================ 传统二人翻棋引擎 ============================ */
  /* 标准双人棋盘、50枚棋子全部背面随机铺满；首次翻子认色，翻/走每回合二选一。 */
  const FLIP_SIDE_PIECES = C.PIECE_ORDER.reduce(function (list, kind) {
    const n = C.PIECE_MAP[kind].count;
    for (let i = 0; i < n; i++) list.push(kind);
    return list;
  }, []);

  function flipSwitches(extra) {
    return Object.assign({}, C.defaultSwitches(), {
      onlyGongbingCarryFlag: false,
      bombCanKillFlag: true,
      gongbingSurviveMine: true,
      flagNeedMinesCleared: true,
      gongbingRailTurn: true,
      hqCapturable: true,
      stuckLose: true,
      flipFlagNeedAllRevealed: false
    }, extra || {});
  }

  function flipBoard() {
    return Load.Board.build2p();
  }

  function flipState(game) {
    const board = game.board;
    const occ = new Array(board.N).fill(null);
    const pieceById = {};
    game.pieces.forEach(function (p) {
      if (!p.alive) return;
      occ[board.idx[p.cell]] = p;
      pieceById[p.id] = p;
    });
    return {
      board: board,
      pieces: game.pieces,
      occ: occ,
      pieceById: pieceById,
      sw: game.sw || flipSwitches(),
      is4p: false,
      fourMode: null
    };
  }

  function newFlipGame(options) {
    const board = flipBoard();
    const bag = [];
    [0, 1].forEach(function (side) {
      FLIP_SIDE_PIECES.forEach(function (kind) { bag.push({ side: side, kind: kind }); });
    });
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
    }
    const slots = board.cells.filter(function (c) { return c.type !== C.CELL.CAMP; });
    if (slots.length !== bag.length) {
      throw new Error('翻棋兵站数(' + slots.length + ')与棋子数(' + bag.length + ')不一致');
    }
    const pieces = slots.map(function (cell, i) {
      return {
        id: 'fp' + i,
        side: bag[i].side,
        kind: bag[i].kind,
        cell: cell.id,
        alive: true,
        revealed: false,
        hasMoved: false
      };
    });
    return {
      kind: 'flip',
      board: board,
      pieces: pieces,
      turn: 0,
      phase: 'play',
      moveNo: 0,
      result: null,
      revealedCount: 0,
      colorAssigned: false,
      flipHistory: [],
      sw: flipSwitches(options && options.sw)
    };
  }
  /* 翻棋 AI 防原地循环：只惩罚同一枚棋子近期的原路返回/A-B-A 往返。
   * 这是评分辅助，不改变合法走法；工兵仍可按铁路规则正常调动。 */
  function flipLoopPenalty(game, action) {
    if (!game || !action || !action.pieceId || (action.type !== 'move' && action.type !== 'attack')) return 0;
    const h = Array.isArray(game.flipHistory) ? game.flipHistory : [];
    const mine = h.filter(function (x) {
      return x && x.pieceId === action.pieceId && (x.type === 'move' || x.type === 'attack') &&
        x.from && x.to;
    }).slice(-6);
    if (!mine.length) return 0;
    let penalty = 0;
    const last = mine[mine.length - 1];
    if (last.to === action.from && last.from === action.to) penalty += 160;
    if (mine.length >= 2) {
      const prev = mine[mine.length - 2];
      if (prev.from === action.to && prev.to === action.from) penalty += 90;
    }
    const edgeKey = [action.from, action.to].sort().join('|');
    const sameEdgeCount = mine.filter(function (x) {
      return [x.from, x.to].sort().join('|') === edgeKey;
    }).length;
    if (sameEdgeCount >= 2) penalty += 45 * sameEdgeCount;
    return penalty;
  }

  /* 翻棋走法：当前回合可翻任意暗子，或移动/攻击已翻开的己方棋子。 */
  function flipMoves(game) {
    if (!game || game.phase === 'over' || game.result) return [];
    const out = [];
    const state = flipState(game);
    game.pieces.forEach(function (p) {
      if (!p.alive) return;
      if (!p.revealed) {
        out.push({ type: 'flip', cell: p.cell, pieceId: p.id });
        return;
      }
      if (p.side !== game.turn) return;
      if (p.kind === 'dilei' || p.kind === 'junqi') return;

      let targets = [];
      try { targets = legalTargets(state, p.id); } catch (e) { targets = []; }
      /* 传统扛旗硬性条件：对方 3 颗地雷未清光前，禁止任何棋子走到军旗点 */
      const enemyMinesAlive = game.pieces.some(function (q) {
        return q.alive && q.side !== game.turn && q.kind === 'dilei';
      });
      targets.forEach(function (m) {
        const tp = m.capture;
        if (tp && !tp.revealed) return;
        if (tp && tp.kind === 'junqi' && game.sw.flipFlagNeedAllRevealed &&
          game.pieces.some(function (q) {
            return q.alive && q.side === tp.side && !q.revealed;
          })) return;
        /* 扛旗前置：对方地雷未清光 → 不生成军旗落点（规则第4节硬性条件） */
        if (tp && tp.kind === 'junqi' && enemyMinesAlive) return;
        out.push({
          type: tp ? 'attack' : 'move',
          pieceId: p.id,
          from: m.from,
          to: m.to,
          capture: !!tp,
          viaRail: !!m.viaRail,
          multi: !!m.multi,
          suicide: !!m.suicide
        });
      });
    });
    return out;
  }

  function advanceFlipTurn(game) {
    game.turn = game.turn === 0 ? 1 : 0;
    game.moveNo++;
  }

  function recordFlipAction(game, entry) {
    if (!Array.isArray(game.flipHistory)) game.flipHistory = [];
    game.flipHistory.push(Object.assign({ moveNo: game.moveNo }, entry));
  }

  function assignFirstFlipColor(game, firstSide) {
    if (game.colorAssigned) return;
    if (firstSide === 1) {
      game.pieces.forEach(function (p) { p.side = 1 - p.side; });
    }
    game.colorAssigned = true;
  }

  function checkFlipEnd(game) {
    if (game.result) return;
    if (game.sw && game.sw.stuckLose === false) return;
    if (!flipMoves(game).length) {
      game.result = { winners: [1 - game.turn], reason: 'stuck' };
      game.phase = 'over';
    }
  }

  /* 翻棋执行：翻子与走子严格二选一，一次只执行一个动作。 */
  function flipApply(game, action) {
    if (!game || game.phase === 'over' || game.result || !action) return false;

    if (action.type === 'flip') {
      const p = game.pieces.find(function (q) { return q.id === action.pieceId; });
      if (!p || !p.alive || p.revealed) return false;
      p.revealed = true;
      game.revealedCount++;
      assignFirstFlipColor(game, p.side);
      recordFlipAction(game, {
        type: 'flip', pieceId: p.id, cell: p.cell, seat: game.turn,
        side: p.side, kind: p.kind
      });
      advanceFlipTurn(game);
      checkFlipEnd(game);
      return { type: 'flip', flippedId: p.id, battle: null, over: game.phase === 'over' };
    }

    if (action.type !== 'move' && action.type !== 'attack') return false;
    const legal = flipMoves(game).find(function (a) {
      return a.type === action.type && a.pieceId === action.pieceId &&
        a.from === action.from && a.to === action.to;
    });
    if (!legal) return false;

    const p = game.pieces.find(function (q) { return q.id === action.pieceId && q.alive; });
    const tp = game.pieces.find(function (q) { return q.cell === action.to && q.alive; });
    if (!p || !p.revealed || p.side !== game.turn) return false;

    let battle = null;
    if (tp) {
      if (!tp.revealed || tp.side === p.side) return false;
      const targetCell = game.board.cells[game.board.idx[tp.cell]];
      const engineerAction = hasEngineerRole(flipState(game), p);
      battle = resolveBattle(p.kind, tp.kind, targetCell.type, game.sw, engineerAction);

      if (battle.flagCaptured) {
        tp.alive = false;
        if (battle.attackerDies) p.alive = false;
        else p.cell = action.to;
        p.hasMoved = true;
        recordFlipAction(game, {
          type: 'attack', pieceId: p.id, from: action.from, to: action.to,
          capture: true, seat: game.turn, atkKind: p.kind,
          defId: tp.id, defKind: tp.kind, battle: battle
        });
        game.result = { winners: [p.side], reason: 'flagCaptured' };
        game.phase = 'over';
        return { type: 'attack', battle: battle, over: true };
      }

      if (battle.attackerDies && battle.defenderDies) {
        p.alive = false;
        tp.alive = false;
      } else if (battle.defenderDies) {
        tp.alive = false;
        p.cell = action.to;
      } else if (battle.attackerDies) {
        p.alive = false;
      } else {
        p.cell = action.to;
      }
    } else {
      p.cell = action.to;
    }

    p.hasMoved = true;
    recordFlipAction(game, {
      type: action.type,
      pieceId: p.id,
      from: action.from,
      to: action.to,
      capture: !!tp,
      seat: game.turn,
      atkKind: p.kind,
      defId: tp ? tp.id : null,
      defKind: tp ? tp.kind : null,
      battle: battle
    });
    advanceFlipTurn(game);
    checkFlipEnd(game);
    return { type: action.type, battle: battle, over: game.phase === 'over' };
  }

  const NS = {
    resolveBattle: resolveBattle, validateSetup: validateSetup, randomSetup: randomSetup,
    engineerInheritorKind: engineerInheritorKind, hasEngineerRole: hasEngineerRole,
    sideHasMines: sideHasMines,
    flipBoard: flipBoard, flipState: flipState, flipSwitches: flipSwitches,
    newFlipGame: newFlipGame, flipMoves: flipMoves, flipApply: flipApply, checkFlipEnd: checkFlipEnd,
    flipLoopPenalty: flipLoopPenalty,
    legalTargets: legalTargets, allMoves: allMoves, pieceMobile: pieceMobile, isAllies: isAllies
  };
  global.JQ = global.JQ || {};
  global.JQ.Rules = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== core/game.js ===== */
/* ============================================================
 * 烽火军棋 —— 对局状态机
 * 阶段流转 / 走子结算 / 情报揭示(表8) / 胜负判定(第8章) / 投影 / 回放 / 序列化
 * ============================================================ */
(function (global) {
  'use strict';
  const Load = (typeof require !== 'undefined') ? {
    C: require('./const.js'), Board: require('./board.js'), Rules: require('./rules.js')
  } : { C: global.JQ.C, Board: global.JQ.Board, Rules: global.JQ.Rules };
  const C = Load.C, Board = Load.Board, Rules = Load.Rules;

  function Game(opts) {
    opts = opts || {};
    this.mode = opts.mode || C.MODE.PVE;               // pve | hotseat | lan | pve4
    this.is4p = (this.mode === C.MODE.PVE4);
    // 四国玩法：allies=连横合纵2v2，chaos=乱世争锋（四家各自为战）。
    // 必须在构造时落字段，否则 UI/规则/AI 都会把 undefined 回退成同盟。
    this.fourMode = this.is4p ? (opts.fourMode === 'chaos' ? 'chaos' : 'allies') : null;
    this.board = this.is4p ? Board.build4p() : Board.build2p();
    this.sw = Object.assign(C.defaultSwitches(), opts.sw || {});
    this.seats = this.is4p ? [0, 1, 2, 3] : [0, 1];
    this.turnOrder = this.is4p ? [0, 3, 2, 1] : [0, 1]; // 逆时针行棋（边锋口径）
    this.players = opts.players || {};                  // seat -> {type:'human'|'ai', tier, personaId}
    this.phase = 'setup';
    this.setups = {};                                   // seat -> {cellId: kind}
    this.pieces = [];
    this.occ = new Array(this.board.N).fill(null);
    this.pieceById = {};
    this.turnSeat = 0;
    this.moveNo = 0;
    this.noCapture = 0;
    this.timeouts = {}; this.seats.forEach(s => this.timeouts[s] = 0);
    this.eliminated = {}; this.seats.forEach(s => this.eliminated[s] = false);
    this.knowledge = {};                                // seat -> { known: {pieceId: kind}, flagCells: {side: cellId} }
    this.seats.forEach(s => this.knowledge[s] = { known: {}, flagCells: {} });
    this._flagRevealMarked = {};
    this.history = [];
    this.result = null;                                 // {over:bool, winners:[seats]|'draw', reason}
    this.events = [];
    this.startedAt = opts.startedAt || Date.now();
  }

  Game.prototype.ownCells = function (seat) {
    const m = {};
    this.board.cells.forEach(c => { if (c.owner === seat) m[c.id] = c; });
    return m;
  };

  Game.prototype.setSetup = function (seat, setup) {
    if (this.phase !== 'setup') throw new Error('布阵阶段已结束');
    const errs = Rules.validateSetup(setup, this.ownCells(seat), this.sw);
    if (errs.length) return errs;
    this.setups[seat] = setup;
    return [];
  };

  Game.prototype.startIfReady = function () {
    const ready = this.seats.every(s => this.setups[s]);
    if (!ready || this.phase !== 'setup') return false;
    // 生成棋子
    let uid = 0;
    this.seats.forEach(seat => {
      const setup = this.setups[seat];
      Object.keys(setup).forEach(cellId => {
        const p = {
          id: 'p' + (uid++), side: seat, kind: setup[cellId], cell: cellId,
          alive: true, hasMoved: false
        };
        this.pieces.push(p);
        this.pieceById[p.id] = p;
        this.occ[this.board.idx[cellId]] = p;
        // 明棋：全局互见（揭示强度 3）
        if (this.sw.revealLevel >= C.REVEAL.ALL) {
          this.seats.forEach(obs => { if (obs !== seat) this.knowledge[obs].known[p.id] = p.kind; });
        }
      });
    });
    this.phase = 'play';
    this.turnSeat = this.turnOrder[0];
    this._checkStuck();
    return true;
  };

  /* 当前回合该方全部合法走法 */
  Game.prototype.movesForTurn = function () {
    if (this.phase !== 'play' || this.eliminated[this.turnSeat]) return [];
    return Rules.allMoves(this, this.turnSeat);
  };

  /* 走子（含吃子结算），返回事件记录（供 UI/回放），非法走法抛异常 */
  Game.prototype.applyMove = function (fromCellId, toCellId) {
    if (this.phase !== 'play') throw new Error('对局未在进行中');
    const seat = this.turnSeat;
    const moves = Rules.legalTargets(this, this._pieceAt(fromCellId, seat));
    const mv = moves.find(m => m.to === toCellId);
    if (!mv) throw new Error('非法走法：' + fromCellId + '→' + toCellId);
    const piece = this.pieceById[mv.piece];
    const fromIdx = this.board.idx[fromCellId], toIdx = this.board.idx[toCellId];
    const ev = {
      type: 'move', seat: seat, from: fromCellId, to: toCellId, moveNo: ++this.moveNo,
      pieceId: piece.id, battle: null, revealedTo: [], eliminated: [], ts: Date.now()
    };
    const targetCell = this.board.cells[toIdx];
    this.occ[fromIdx] = null;
    piece.cell = toCellId; piece.hasMoved = true;

    let battle = null;
    const defender = this.occ[toIdx];
    if (mv.capture && defender) {
      const engineerAction = Rules.hasEngineerRole(this, piece);
      const res = Rules.resolveBattle(piece.kind, defender.kind, targetCell.type, this.sw, engineerAction);
      battle = {
        atkId: piece.id, defId: defender.id, atkSide: seat, defSide: defender.side,
        atkKind: piece.kind, defKind: defender.kind, cell: toCellId, result: res.result,
        atkDies: res.attackerDies, defDies: res.defenderDies,
        atkKindPublic: null, defKindPublic: null
      };
      ev.battle = battle;
      // 结算死活：攻守双方均亡→空格；守亡→进攻方占格；攻亡→防守方原地保留
      if (res.attackerDies) { this._kill(piece); }
      if (res.defenderDies) { this._kill(defender); }
      this.occ[toIdx] = (res.attackerDies && res.defenderDies) ? null : (res.defenderDies ? piece : defender);
      if (res.attackerDies && !res.defenderDies) piece.cell = fromCellId; // 阵亡退回原位仅用于历史显示
      // 揭示（表8 + 文档7.2）
      this._reveal(battle, res);
      // 军旗被扛 → 该方覆没
      if (res.flagCaptured) this._eliminate(defender.side, 'flagCarried', ev);
    } else {
      this.occ[toIdx] = piece;
    }

    // 无吃子计数（有交战即重置）；另设全局步数安全网防极端僵持
    if (battle) this.noCapture = 0; else this.noCapture++;
    const drawLimit = this.sw.drawNoCaptureMoves;
    const hardCap = 2000;
    if (this.phase === 'play' &&
        ((drawLimit > 0 && this.noCapture >= drawLimit) || this.moveNo >= hardCap)) {
      const why = (this.moveNo >= hardCap && !(drawLimit > 0 && this.noCapture >= drawLimit)) ? '达到全局步数上限' : ('连续' + drawLimit + '回合无吃子');
      this.result = { over: true, winners: 'draw', reason: 'draw' };
      this.phase = 'over';
      ev.gameOver = { type: 'draw', reason: why + '，判和' };
    }
    this.history.push(ev);
    this.events.push(ev);

    // 司令阵亡亮旗（开关1）
    this._checkFlagReveal(ev);

    // 推进回合
    if (this.phase === 'play') this._advanceTurn();
    return ev;
  };

  Game.prototype._pieceAt = function (cellId, seat) {
    const p = this.occ[this.board.idx[cellId]];
    if (!p || p.side !== seat) throw new Error('本方该格无棋子');
    return p.id;
  };

  Game.prototype._kill = function (p) {
    p.alive = false;
    const i = this.board.idx[p.cell];
    if (this.occ[i] === p) this.occ[i] = null;
    // 死亡棋子不再占用任何格
  };

  /* 揭示强度（表8）：
   * 3=全部(开局即互见) 2=败方揭示 1=仅同尽 0=只报胜负 */
  Game.prototype._reveal = function (battle, res) {
    const L = this.sw.revealLevel;
    const atkSide = battle.atkSide, defSide = battle.defSide;
    const add = (obsSide, pieceId, kind) => {
      if (obsSide === undefined) return;
      this.knowledge[obsSide].known[pieceId] = kind;
      battle.revealsTo = battle.revealsTo || [];
    };
    if (L >= C.REVEAL.ALL) return; // 明棋已在开局全互见
    if (L === C.REVEAL.WINLOSE) return; // L0 只报胜负，不揭任何军衔
    if (L === C.REVEAL.MUTUAL) {
      if (res.result === 'mutual') {
        this.seats.forEach(s => { if (s !== atkSide) add(s, battle.atkId, battle.atkKind); });
        this.seats.forEach(s => { if (s !== defSide) add(s, battle.defId, battle.defKind); });
      }
      return;
    }
    // L2 败方揭示：被吃一方的军衔对吃子一方公开
    if (res.defenderDies && !res.attackerDies) add(atkSide, battle.defId, battle.defKind);
    if (res.attackerDies && !res.defenderDies) add(defSide, battle.atkId, battle.atkKind);
    if (res.attackerDies && res.defenderDies) {
      add(atkSide, battle.defId, battle.defKind); add(defSide, battle.atkId, battle.atkKind);
    }
    // 主流补充口径：撞雷/碰旗后，进攻方获知该格信息
    if (res.result === 'hitMine' || res.result === 'digMine' || res.result === 'mutual' && battle.defKind === 'dilei') {
      add(atkSide, battle.defId, battle.defKind);
    }
    if (res.result === 'flagDeny' || res.result === 'bombSelfOnFlag') {
      if (this.sw.flagRevealOnCommanderDeath) { /* 亮旗开关只作用于司令阵亡 */ }
      add(atkSide, battle.defId, battle.defKind); // 进攻方得知碰的是军旗
    }
    if (this.is4p && this.fourMode === 'allies' && this.sw.allyShareIntel) this._shareTeamIntel();
  };

  Game.prototype._shareTeamIntel = function () {
    // 同盟共享（仅四国连横合纵）：0-2、1-3 互相同步；乱世争锋不共享任何情报。
    if (!this.is4p || this.fourMode !== 'allies') return;
    const pairs = [[0, 2], [1, 3]];
    pairs.forEach(([a, b]) => {
      const ka = this.knowledge[a], kb = this.knowledge[b];
      Object.assign(ka.known, kb.known); Object.assign(kb.known, ka.known);
      Object.keys(ka.flagCells).forEach(k => kb.flagCells[k] = ka.flagCells[k]);
      Object.keys(kb.flagCells).forEach(k => ka.flagCells[k] = kb.flagCells[k]);
    });
  };

  Game.prototype._checkFlagReveal = function (ev) {
    // 司令阵亡亮旗：全桌获知该方军旗所在大本营
    if (!this.sw.flagRevealOnCommanderDeath) return;
    this.seats.forEach(side => {
      const cmd = this.pieces.find(p => p.side === side && p.kind === 'siling');
      if (cmd && !cmd.alive && !this._flagRevealMarked[side]) {
        this._flagRevealMarked[side] = true;
        const flag = this.pieces.find(p => p.side === side && p.kind === 'junqi');
        if (flag && flag.alive) {
          const cell = flag.cell;
          this.seats.forEach(obs => {
            if (obs === side) return;
            const kn = this.knowledge[obs];
            kn.flagCells[side] = cell;
            // 亮旗不仅给坐标，也把该棋子身份写入观察知识，AI 才能按军旗规则生成/过滤走法。
            kn.known[flag.id] = 'junqi';
          });
          this._shareTeamIntel();
          const reveal = { side: side, cell: cell };
          // 同一步双方司令同时阵亡时保留全部亮旗方，避免 ev.flagReveal 被后写的覆盖。
          if (!ev.flagReveals) ev.flagReveals = [];
          ev.flagReveals.push(reveal);
          ev.flagReveal = reveal;
        }
      }
    });
  };

  Game.prototype._eliminate = function (seat, reason, ev) {
    if (this.eliminated[seat]) return;
    this.eliminated[seat] = true;
    // 全军覆没：移除该方全部棋子
    this.pieces.forEach(p => {
      if (p.side === seat && p.alive) this._kill(p);
    });
    if (ev) ev.eliminated.push({ seat: seat, reason: reason });
    // 团队判定
    const alive = this.seats.filter(s => !this.eliminated[s]);
    let over = false;
    if (this.is4p && this.fourMode === 'allies') {
      const teamA = [0, 2].some(s => !this.eliminated[s]);
      const teamB = [1, 3].some(s => !this.eliminated[s]);
      if (!teamA || !teamB) {
        this.result = { over: true, winners: teamA ? [0, 2] : [1, 3], reason: 'teamEliminated' };
        this.phase = 'over'; over = true;
      }
    } else if (this.is4p) {
      // 乱世争锋：只剩最后一家时结束；若同时全部出局则判和。
      if (alive.length <= 1) {
        this.result = alive.length === 1
          ? { over: true, winners: [alive[0]], reason: reason }
          : { over: true, winners: 'draw', reason: 'allEliminated' };
        this.phase = 'over'; over = true;
      }
    } else {
      this.result = { over: true, winners: [this.seats.find(s => s !== seat)], reason: reason };
      this.phase = 'over'; over = true;
    }
    // 若被覆没方正是当前行动方，推进轮转（交给幸存方）
    if (!over && this.phase === 'play' && this.eliminated[this.turnSeat]) this._advanceTurn();
  };

  Game.prototype._advanceTurn = function () {
    const order = this.turnOrder;
    let k = order.indexOf(this.turnSeat);
    for (let i = 1; i <= order.length; i++) {
      const next = order[(k + i) % order.length];
      if (!this.eliminated[next]) { this.turnSeat = next; break; }
    }
    this._checkStuck();
  };

  Game.prototype._checkStuck = function () {
    if (this.phase !== 'play') return;
    if (!this.sw.stuckLose) return;
    if (this.eliminated[this.turnSeat]) return;
    const has = Rules.allMoves(this, this.turnSeat).length > 0;
    if (!has) {
      const ev = { type: 'stuck', seat: this.turnSeat, moveNo: this.moveNo + 1, eliminated: [], ts: Date.now() };
      this.history.push(ev);
      this._eliminate(this.turnSeat, 'stuck', ev); // 含轮转推进
      if (this.phase !== 'play') { this.result = this.result || { over: true, winners: 'draw', reason: 'allStuck' }; }
    }
  };

  /* 超时：seat 超时一次；达到上限判负（两人即负，四国覆没由同盟接着打） */
  Game.prototype.applyTimeout = function (seat) {
    if (this.phase !== 'play') return null;
    this.timeouts[seat] = (this.timeouts[seat] || 0) + 1;
    const ev = { type: 'timeout', seat: seat, count: this.timeouts[seat], eliminated: [], ts: Date.now() };
    if (this.timeouts[seat] >= this.sw.timeoutLossCount) {
      this._eliminate(seat, 'timeout', ev); // 覆没含轮转推进
    }
    this.history.push(ev);
    return ev;
  };

  /* 认输/逃跑（两人局：对方胜；四国：先判同盟是否已有一家出局再定胜负归属） */
  Game.prototype.resign = function (seat, isFlee) {
    if (this.phase !== 'play') return null;
    const ev = { type: 'resign', seat: seat, flee: !!isFlee, eliminated: [], ts: Date.now() };
    this._eliminate(seat, isFlee ? 'flee' : 'resign', ev);
    this.history.push(ev);
    return ev;
  };

  /* 双方同意和棋 / 规则判和：必须落 history，UI 才能进入终局结算。 */
  Game.prototype.draw = function (reason) {
    if (this.phase !== 'play') return null;
    const why = reason || 'drawAgreed';
    this.phase = 'over';
    this.result = { over: true, winners: 'draw', reason: why };
    const ev = { type: 'draw', reason: why, eliminated: [], ts: Date.now() };
    this.history.push(ev);
    this.events.push(ev);
    return ev;
  };

  /* ---------- 投影（AI 与 UI 的唯一信息来源；严禁包含未揭示的敌方军衔） ----------
   * 玩家视角结构：己方棋子完整，敌方只有 {id, side, cell, alive, hasMoved, kind?}
   * kind 仅当该观察方已知（揭示/明棋）才存在 */
  Game.prototype.observe = function (seat) {
    const kn = this.knowledge[seat] || { known: {}, flagCells: {} };
    // 四国中某一家出局后转为观战：剩余三家的布阵、军旗位置和雷数对其全部公开。
    // 注意 mine 仍只标记自己原来的座位，避免观战方被 UI/规则误认为仍可操作。
    const spectator = !!(this.eliminated && this.eliminated[seat]);
    const pieces = this.pieces.map(p => {
      if (p.side === seat || spectator) {
        return {
          id: p.id, side: p.side, kind: p.kind, cell: p.cell,
          alive: p.alive, hasMoved: p.hasMoved,
          mine: p.side === seat, revealedAsSpectator: spectator && p.side !== seat
        };
      }
      const known = kn.known[p.id] || null;
      const o = { id: p.id, side: p.side, cell: p.cell, alive: p.alive, hasMoved: p.hasMoved, mine: false };
      if (known) o.kind = known;
      return o;
    });
    // 规则层只需要判断“是否可能还有雷”。明棋可给精确剩余数；暗棋不能把未揭示雷数
    // 直接告诉 AI，因此按“初始雷数 - 已公开确认被排除的死雷”给保守上限。
    // 已揭示但仍存活的雷无需额外处理：它包含在这个上限内；未揭示的死雷不会被提前扣减。
    const mineCounts = {};
    const initialMines = (C.PIECE_MAP && C.PIECE_MAP.dilei && C.PIECE_MAP.dilei.count) || 3;
    this.seats.forEach(s => {
      if (s === seat || spectator || this.sw.revealLevel >= C.REVEAL.ALL) {
        mineCounts[s] = this.pieces.reduce((n, p) =>
          n + ((p.alive && p.side === s && p.kind === 'dilei') ? 1 : 0), 0);
        return;
      }
      let confirmedDeadMines = 0;
      this.pieces.forEach(p => {
        if (p.side !== s || p.alive) return;
        if (kn.known[p.id] === 'dilei') confirmedDeadMines++;
      });
      mineCounts[s] = Math.max(0, initialMines - confirmedDeadMines);
    });
    const flagCells = JSON.parse(JSON.stringify(kn.flagCells || {}));
    if (spectator) {
      this.seats.forEach(s => {
        const flag = this.pieces.find(p => p.side === s && p.kind === 'junqi');
        if (flag && flag.cell) flagCells[s] = flag.cell;
      });
    }
    return {
      seat: seat, is4p: this.is4p, fourMode: this.fourMode, phase: this.phase, turnSeat: this.turnSeat,
      moveNo: this.moveNo, noCapture: this.noCapture,
      spectator: spectator,
      pieces: pieces, flagCells: flagCells,
      mineCounts: mineCounts,
      eliminated: JSON.parse(JSON.stringify(this.eliminated)),
      timeouts: JSON.parse(JSON.stringify(this.timeouts)),
      result: this.result, sw: this.sw
    };
  };

  /* v1.1.8 战斗事件游标接口（P0：暗棋记忆反馈）
   * 返回 cursor 之后该座位可见的战斗事件（不泄露未揭示军衔）
   * 幂等键：moveNo + atkId + defId */
  Game.prototype.eventsSince = function (seat, cursor) {
    if (!cursor) cursor = 0;
    const kn = this.knowledge[seat] || { known: {}, flagCells: {} };
    const out = [];
    for (let i = cursor; i < this.events.length; i++) {
      const ev = this.events[i];
      if (!ev || ev.type !== 'move' || !ev.battle) continue;
      const b = ev.battle;
      // 知识过滤：观察方本来就知道攻方军衔才返回；守方按 known 过滤
      const atkKnown = b.atkSide === seat || !!kn.known[b.atkId];
      const defKnown = b.defSide === seat || !!kn.known[b.defId];
      out.push({
        moveNo: ev.moveNo,
        atkId: b.atkId, defId: b.defId,
        atkSide: b.atkSide, defSide: b.defSide,
        atkKind: atkKnown ? b.atkKind : null,
        defKind: defKnown ? b.defKind : null,
        result: b.result,
        atkDies: b.atkDies, defDies: b.defDies,
        cell: b.cell,
        flagReveals: ev.flagReveals ? ev.flagReveals.map(x => ({ side: x.side, cell: x.cell })) :
          (ev.flagReveal ? [{ side: ev.flagReveal.side, cell: ev.flagReveal.cell }] : [])
      });
    }
    return out;
  };

  /* 序列化（含真值，仅本地存档/回放/主机同步使用；不得传给对手端） */
  Game.prototype.toJSON = function () {
    return {
      mode: this.mode, fourMode: this.fourMode, sw: this.sw, setups: this.setups, players: this.players,
      piecesState: this.pieces.map(p => ({ id: p.id, side: p.side, kind: p.kind, cell: p.cell, alive: p.alive, hasMoved: p.hasMoved })),
      turnSeat: this.turnSeat, moveNo: this.moveNo, noCapture: this.noCapture,
      timeouts: this.timeouts, eliminated: this.eliminated,
      knowledge: this.knowledge, history: this.history,
      result: this.result, phase: this.phase, startedAt: this.startedAt
    };
  };

  Game.prototype._flagRevealInit = function () { this._flagRevealMarked = {}; };

  const NS = { Game: Game };
  global.JQ = global.JQ || {};
  global.JQ.Game = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== ai/learn.js ===== */
/* ============================================================
 * 烽火军棋 —— 跨对局学习系统（v1.1.4）
 * 目标：软件随对局增多越来越聪明——
 *   1. 交换价值库：记录每种「我方子X vs 敌方子Y」交换的历史胜率，
 *      历史证明亏本的交换在搜索层降权/否决（否决式修正）
 *   2. 失误模式库：记录我方大子被吃/等价交换陷阱等失误模式，
 *      评估函数动态惩罚同类局面
 *   3. 评估自校准：统计「评估分领先 → 实际胜率」的偏差，
 *      微调推进/防守权重
 * 全部纯本地（localStorage），只用公开信息（战后双方军衔公开），
 * 幅度限幅防过拟合（±8 分），样本门槛 n≥5 才生效。
 * ============================================================ */
(function (global) {
  'use strict';
  const Load = (typeof require !== 'undefined') ? { C: require('../core/const.js') } : { C: global.JQ.C };
  const C = Load.C;

  const LEARN_KEY = 'learn.v1';
  const MAX_ADJ = 8;          // 单项修正限幅
  const MIN_SAMPLE = 5;       // 样本门槛

  function rankOf(kind) { return C.PIECE_MAP[kind] ? C.PIECE_MAP[kind].rank : 0; }
  function scoreOf(kind) { return C.EVAL_SCORE[kind] || 0; }

  /* 创建空学习库（结构版本化） */
  function create() {
    return {
      v: 1,
      exchanges: {},   // "atkKind>defKind" -> {n, w}  （我方视角：我吃它 或 我换它）
      mistakes: {},    // 模式名 -> {n, cost}  （大子被吃/等价陷阱等）
      calib: { n: 0, evalWin: 0, evalLose: 0, evalDraw: 0 }  // 评估自校准
    };
  }

  function load() {
    try {
      const raw = (typeof localStorage !== 'undefined') && localStorage.getItem('junqi.' + LEARN_KEY);
      if (!raw) return create();
      const d = JSON.parse(raw);
      if (!d || d.v !== 1) return create();
      d.exchanges = d.exchanges || {};
      d.mistakes = d.mistakes || {};
      d.calib = d.calib || { n: 0, evalWin: 0, evalLose: 0, evalDraw: 0 };
      return d;
    } catch (e) { return create(); }
  }
  function save(d) {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem('junqi.' + LEARN_KEY, JSON.stringify(d)); } catch (e) { }
    return d;
  }

  /* ---------- 1. 交换价值记录 ----------
   * 每次战斗结算后调用（kind 均已公开）：
   * atkSide 为我方(0/4p 主视角) → 我主动换；反之为我被动换
   * 记两种视角：主动 vs 被动分开统计（主动亏本交换才是决策问题）
   */
  function noteExchange(d, atkKind, defKind, atkSide, mySeat, is4p, myWin, draw, fourMode) {
    if (!atkKind || !defKind) return;
    const ally = atkSide === mySeat ||
      (is4p && fourMode !== 'chaos' && ((atkSide + 2) % 4 === mySeat));
    const key = (ally ? 'A' : 'P') + ':' + atkKind + '>' + defKind;
    const e = d.exchanges[key] = d.exchanges[key] || { n: 0, w: 0 };
    e.n++;
    if (myWin) e.w++;
    else if (!draw) { /* loss */ }
    // 容量控制：保留样本最多 200 种交换（按 n 排序淘汰最冷门）
    const keys = Object.keys(d.exchanges);
    if (keys.length > 200) {
      keys.sort((a, b) => (d.exchanges[a].n || 0) - (d.exchanges[b].n || 0));
      delete d.exchanges[keys[0]];
    }
  }

  /* 主动交换的历史胜率（样本足够才返回） */
  function activeWinRate(d, atkKind, defKind) {
    const e = d.exchanges['A:' + atkKind + '>' + defKind];
    if (!e || e.n < MIN_SAMPLE) return null;
    return e.w / e.n;
  }

  /* 搜索层修正：该交换类型历史胜率显著低于 50% → 降权（否决式）
   * 返回 0~1 的折扣系数；null = 无数据不修正
   */
  function exchangeDiscount(d, atkKind, defKind) {
    const wr = activeWinRate(d, atkKind, defKind);
    if (wr === null) return null;
    // 胜率 50% → 1.0；胜率 30% → 0.55；胜率 20% → 0.3（限幅下限 0.3）
    const disc = Math.min(1, Math.max(0.3, 1 - (0.5 - wr) * 1.4));
    return disc;
  }

  /* ---------- 2. 失误模式记录 ----------
   * 复盘时调用：识别本局我方失误模式
   */
  function noteMistake(d, pattern, cost) {
    const e = d.mistakes[pattern] = d.mistakes[pattern] || { n: 0, cost: 0 };
    e.n++;
    e.cost += cost || 0;
  }

  /* 评估修正：某模式历史平均代价 × 限幅 → 评估扣分 */
  function mistakePenalty(d, pattern) {
    const e = d.mistakes[pattern];
    if (!e || e.n < MIN_SAMPLE) return 0;
    return Math.min(MAX_ADJ, e.cost / e.n);
  }

  /* ---------- 3. 评估自校准 ----------
   * 记录「终局评估领先方 → 实际胜负」统计，
   * 用于检测评估系统系统性偏差（推进权重是否过强等）
   */
  function noteCalibration(d, evalLeader, myWin, draw) {
    d.calib.n++;
    if (evalLeader === myWin || (evalLeader === null)) return; // 平局/未知跳过
    if (myWin || draw) d.calib.evalWin++;
    else d.calib.evalLose++;
  }
  /* 校准系数：评估领先方实际胜率显著偏离 60% → 推进权重微调 */
  function calibrationFactor(d) {
    const n = d.calib.n;
    if (n < 20) return 1;
    const winRate = d.calib.evalWin / n;
    // 胜率 >75% → 评估偏乐观 → 推进略降；<45% → 偏悲观 → 推进略升
    if (winRate > 0.75) return 0.92;
    if (winRate < 0.45) return 1.08;
    return 1;
  }

  /* ---------- 4. 成长统计（设置页展示） ---------- */
  function growthStats(d) {
    const exKeys = Object.keys(d.exchanges);
    let totalEx = 0, learnedEx = 0;
    exKeys.forEach(k => { totalEx += d.exchanges[k].n; if (d.exchanges[k].n >= MIN_SAMPLE) learnedEx++; });
    return {
      games: d.calib.n,
      exchangeTypes: exKeys.length,
      learnedTypes: learnedEx,
      exchangeSamples: totalEx,
      mistakePatterns: Object.keys(d.mistakes).length,
      winRate: d.calib.n ? (d.calib.evalWin / d.calib.n) : null
    };
  }

  /* ---------- 5. 复盘分析：从对局历史提取学习数据 ---------- */
  /* history: game.history（type=move 含 battle） */
  function analyzeGame(d, history, mySeat, is4p, myWin, draw, fourMode) {
    if (!history || !history.length) return d;
    history.forEach(function (h) {
      if (h.type !== 'move' || !h.battle) return;
      noteExchange(d, h.battle.atkKind, h.battle.defKind, h.seat, mySeat, is4p, myWin, draw, fourMode);
    });
    // 失误模式识别（复盘）
    const battles = history.filter(h => h.type === 'move' && h.battle);
    // 模式1：我方大子（师以上）主动撞死
    battles.forEach(function (b) {
      const atkRank = rankOf(b.battle.atkKind);
      if (b.seat === mySeat && atkRank >= 38 && b.battle.atkDies && b.battle.defDies) {
        noteMistake(d, 'bigPieceMutualLoss', scoreOf(b.battle.atkKind));
      }
      if (b.seat !== mySeat && atkRank >= 38 && b.battle.atkDies && !b.battle.defDies) {
        // 敌大子吃我大子 → 我方失误模式
        noteMistake(d, 'bigPieceLostToEnemy', scoreOf(b.battle.defKind));
      }
    });
    // 模式2：等价交换陷阱（账面微赚实则大子换炸）
    battles.forEach(function (b) {
      const aS = scoreOf(b.battle.atkKind), dS = scoreOf(b.battle.defKind);
      if (b.seat === mySeat && Math.abs(aS - dS) <= 8 && aS >= 45 && b.battle.atkDies && b.battle.defDies) {
        noteMistake(d, 'equalExchangeTrap', Math.max(aS, dS) * 0.3);
      }
    });
    return d;
  }

  const NS = {
    create: create, load: load, save: save,
    noteExchange: noteExchange, noteMistake: noteMistake,
    exchangeDiscount: exchangeDiscount, mistakePenalty: mistakePenalty,
    noteCalibration: noteCalibration, calibrationFactor: calibrationFactor,
    growthStats: growthStats, analyzeGame: analyzeGame,
    activeWinRate: activeWinRate
  };
  global.JQ = global.JQ || {};
  global.JQ.Learn = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== ai/memory.js ===== */
/* ============================================================
 * 烽火军棋 —— AI 记子记忆（文档 9.3）
 * 优先级：曾吃过我方大子 > 逼近我方军旗 > 控制铁路枢纽 > 位置靠前 > 最近移动过
 * 容量超出按威胁度淘汰最低者，被淘汰条目降级为「只知道它不小」
 * （新手档不记子，只记最近吃过我方大子的敌子位置）
 *
 * v1.0.6 分级关注度遗忘：关注度越高遗忘概率越低
 *   - 吃过大子（可能是司令）→ 关注度极高 → 几乎不忘
 *   - 逼近军旗/占枢纽 → 关注度高 → 低遗忘
 *   - 一般敌子 → 关注度低 → 高遗忘
 *   模拟人类记忆：对威胁自己的敌人记得牢，对无关敌人容易忘
 * ============================================================ */
(function (global) {
  'use strict';
  const Load = (typeof require !== 'undefined') ? { C: require('../core/const.js') } : { C: global.JQ.C };
  const C = Load.C;

  function Memory(capacity, forgetChance) {
    this.capacity = capacity;   // 0 = 不记子（新手），10 = 老兵，25 = 司令
    this.forgetChance = forgetChance || 0;  // 基础遗忘概率（每回合）
    this.entries = new Map();   // pieceId -> {id, lastCell, minRank, ateBig, nearFlag, hub, advanced, recent, attention}
    this.recentBigEater = null; // 新手档：最近吃过我方大子的敌子 id
    // v1.1.7 暗棋系统化信息记录
    this.confirmedSizes = {};    // "atkKind>defKind" -> {n, atkWin} 确认的大小关系
    this.suspectedBombs = {};   // cellId -> {n, reason} 疑似炸弹位置
    this.suspectedMines = {};   // cellId -> {n, reason} 疑似地雷位置
    this.remainingMines = {};   // enemySeat -> 剩余雷数估计
    this.routeControl = {};     // cellId -> 控制方（铁路/路口控制）
  }

  /* 关注度分级（0-100）：
   * 吃过大子 → 90+（几乎不忘）
   * 距我旗≤2 → 70+（高关注）
   * 占枢纽 → 55+（中高关注）
   * 前深入我方阵 → 40+（中关注）
   * 一般敌子 → 20（低关注，高遗忘）
   */
  function computeAttention(e) {
    let a = 20; // 基线
    if (e.ateBig) a = Math.max(a, 90);           // 吃过大子 → 极高关注
    if (e.nearFlag) a = Math.max(a, 70);           // 逼近军旗 → 高关注
    if (e.hub) a = Math.max(a, 55);                // 占枢纽 → 中高关注
    if (e.advanced >= 40) a = Math.max(a, 40);     // 深入我方阵 → 中关注
    if (e.minRank >= 38) a = Math.max(a, 60);      // 推断为师长以上 → 高关注
    if (e.minRank >= 34) a = Math.max(a, 45);      // 推断为连长以上 → 中关注
    return a;
  }

  /* 每回合遗忘概率 = 基础遗忘率 × (1 - 关注度/100)
   * 关注度 90 → 遗忘率 = base × 0.1（几乎不忘）
   * 关注度 20 → 遗忘率 = base × 0.8（高遗忘）
   */
  function forgetProb(e, base) {
    const att = e.attention || 20;
    return base * (1 - att / 100);
  }

  /* 每回合由 AI 驱动更新（全部信息来自观察视图，非真值） */
  Memory.prototype.observeUpdate = function (view, myFlagCells) {
    const obs = view.obs;
    if (obs && obs.seat !== undefined) this._mySeat = obs.seat;   // v1.1.8 视角席位
    // 分级关注度遗忘：每回合按关注度概率遗忘军衔下限
    if (this.forgetChance > 0 && this.entries.size > 0) {
      this.entries.forEach((e, id) => {
        const fp = forgetProb(e, this.forgetChance);
        if (Math.random() < fp) {
          // 遗忘：军衔下限归零，吃大记录清除（保留位置/威胁特征）
          e.minRank = 0;
          e.ateBig = 0;
          // 重新计算关注度（降低后可能更易遗忘）
          e.attention = computeAttention(e);
        }
      });
    }
    obs.pieces.forEach(p => {
      if (!p.alive || p.mine || p.side === obs.seat) return;
      if (!p.kind && this.capacity > 0) {
        let e = this.entries.get(p.id);
        if (!e) { e = { id: p.id, minRank: 0, ateBig: 0, sawAlive: true, lastCell: p.cell }; this.entries.set(p.id, e); }
        e.lastCell = p.cell;
        e.recent = p.hasMoved ? 20 : 0;
        e.attention = computeAttention(e);
      } else if (p.kind && this.capacity > 0) {
        this.entries.delete(p.id);
      }
    });
  };

  /* 事件反馈：敌子 x 吃掉了我方大子（piece 为观察到的进攻方） */
  Memory.prototype.noteAteMyBig = function (enemyId, cell) {
    let e = this.entries.get(enemyId);
    if (!e) { e = { id: enemyId, minRank: 0 }; this.entries.set(enemyId, e); }
    e.ateBig = 100;
    e.minRank = Math.max(e.minRank || 0, 34); // 至少连长以上
    e.lastCell = cell;
    e.attention = computeAttention(e);  // 吃大 → 关注度 90
    if (this.capacity === 0) this.recentBigEater = { id: enemyId, cell: cell };
    this._evict();
  };

  /* v1.1.8 P0：战斗事件 → 记忆（接受事件对象，含知识过滤后的军衔）
   * 硬约束（rankBounds）不入随机遗忘——直接交手得到的大小关系是高置信事实 */
  Memory.prototype.noteBattleResult = function (ev) {
    if (!ev || !ev.result) return;
    const mySeat = this._mySeat;
    const atkIsMine = ev.atkSide === mySeat;
    const defIsMine = ev.defSide === mySeat;

    // a. 攻方阵亡 + 守方存活 → 推断守方军衔下限（硬约束）
    if (ev.atkDies && !ev.defDies && ev.atkKind && !ev.defKind) {
      const atkRank = C.PIECE_MAP[ev.atkKind] ? C.PIECE_MAP[ev.atkKind].rank : 0;
      const targetId = atkIsMine ? ev.defId : ev.atkId;   // 我方攻击失败→敌子；敌方攻击我方→敌攻子
      const targetSide = atkIsMine ? ev.defSide : ev.atkSide;
      if (targetSide !== mySeat) {
        // 常规军衔 > 攻击子军衔，或炸弹/地雷/军旗等特殊子
        const rb = this.rankBounds = this.rankBounds || {};
        const b = rb[targetId] = rb[targetId] || { minRank: 0, maxRank: 40, mustBeSpecial: false };
        b.minRank = Math.max(b.minRank, atkRank + 1);
        b.mustBeSpecial = b.mustBeSpecial || false;   // 也可能是炸弹/雷/旗
      }
    }
    // b. 攻方获胜 + 守方阵亡：
    //    若阵亡的是己方明牌子，只能推出敌方存活攻子严格更强；若阵亡的是敌方明牌子，记录该阵亡子军衔。
    if (!ev.atkDies && ev.defDies && ev.defKind) {
      const rank = C.PIECE_MAP[ev.defKind] ? C.PIECE_MAP[ev.defKind].rank : 0;
      if (defIsMine && !atkIsMine && ev.result === 'win' && rank > 0) {
        const rb = this.rankBounds = this.rankBounds || {};
        const b = rb[ev.atkId] = rb[ev.atkId] || { minRank: 0, maxRank: 40, mustBeSpecial: false };
        b.minRank = Math.max(b.minRank, rank + 1);
      } else if (!defIsMine) {
        const rb = this.rankBounds = this.rankBounds || {};
        const b = rb[ev.defId] = rb[ev.defId] || { minRank: 0, maxRank: 40, mustBeSpecial: false };
        if (rank > 0) {
          b.minRank = Math.max(b.minRank, rank);
          b.maxRank = Math.min(b.maxRank, rank);
        }
      }
    }
    // c. 同归于尽 → L2 揭示双方军衔 → 记录确定军衔 + 疑似炸弹
    if (ev.atkDies && ev.defDies && (ev.atkKind || ev.defKind)) {
      if (ev.defKind && !defIsMine) {
        const rb = this.rankBounds = this.rankBounds || {};
        const b = rb[ev.defId] = rb[ev.defId] || { minRank: 0, maxRank: 40, mustBeSpecial: false };
        const rank = C.PIECE_MAP[ev.defKind] ? C.PIECE_MAP[ev.defKind].rank : 0;
        b.minRank = Math.max(b.minRank, rank);
        b.maxRank = Math.min(b.maxRank, rank);
      }
      if (ev.result === 'mutual') {
        const ce = this.suspectedBombs[ev.cell] = this.suspectedBombs[ev.cell] || { n: 0, reason: '' };
        ce.n++;
        ce.reason = '同归于尽';
      }
    }
    // d. hitMine（攻方撞雷阵亡）→ 记录该格为地雷
    if (ev.result === 'hitMine' || (ev.atkDies && !ev.defDies && !ev.defKind)) {
      // 撞雷：攻方阵亡守方不动（守方=雷位）
      const ce = this.suspectedMines[ev.cell] = this.suspectedMines[ev.cell] || { n: 0, reason: '' };
      ce.n++;
      ce.reason = '攻方阵亡守方不动（疑似雷）';
    }
    // e. digMine → 该格雷已清（记录为已确认非雷）
    if (ev.result === 'digMine') {
      this.confirmedNoMine = this.confirmedNoMine || {};
      this.confirmedNoMine[ev.cell] = true;
    }
    // f. flagDeny → 该格为军旗（无扛旗资格接触）
    if (ev.result === 'flagDeny') {
      this.suspectedFlag = this.suspectedFlag || {};
      this.suspectedFlag[ev.cell] = true;
    }
    // g. confirmedSizes 统计
    if (ev.atkKind && ev.defKind) {
      const key = ev.atkKind + '>' + ev.defKind;
      const e = this.confirmedSizes[key] = this.confirmedSizes[key] || { n: 0, atkWin: 0 };
      e.n++;
      if (!ev.atkDies) e.atkWin++;
    }
  };

  /* v1.1.7 获取信息摘要（供评估/搜索使用） */
  Memory.prototype.infoSummary = function () {
    return {
      confirmed: this.confirmedSizes,
      suspectedBombs: this.suspectedBombs,
      suspectedMines: this.suspectedMines,
      remainingMines: this.remainingMines
    };
  };

  /* 威胁度评分（文档 9.3 优先顺序，分值即排序权重） */
  Memory.prototype.threat = function (e) {
    return (e.ateBig || 0) + (e.nearFlag || 0) + (e.hub || 0) + (e.advanced || 0) + (e.recent || 0);
  };

  Memory.prototype._evict = function () {
    if (this.capacity <= 0) return;
    const ids = Array.from(this.entries.keys());
    if (ids.length <= this.capacity) return;
    ids.sort((a, b) => this.threat(this.entries.get(a)) - this.threat(this.entries.get(b)));
    while (ids.length > this.capacity) {
      const drop = ids.shift();
      const e = this.entries.get(drop);
      if (e && e.ateBig) { e.ateBig = 0; e.minRank = Math.max(e.minRank, 34); }
      this.entries.delete(drop);
    }
  };

  /* 位置威胁刷新（每回合调用：距我旗 / 铁路枢纽 / 前突程度） */
  Memory.prototype.refreshPositions = function (view) {
    if (this.capacity <= 0) return;
    const board = view.board;
    this.entries.forEach(e => {
      const p = view.byId[e.id];
      if (!p) return;
      const cell = board.cells[board.idx[p.cell]];
      const nearness = this._approachScore(cell, view);
      e.hub = this._isHub(cell) ? 60 : 0;
      e.advanced = nearness;
      e.nearFlag = 0;
      e.attention = computeAttention(e);  // 刷新关注度
    });
  };

  Memory.prototype._isHub = function (cell) {
    if (cell.type === C.CELL.XING) return true;
    if (cell.row === 1 && (cell.col === 1 || cell.col === 5)) return true;
    if (!cell.row || cell.row < 0) return cell.type === C.CELL.BIAN || cell.type === C.CELL.ZHONG;
    return false;
  };

  Memory.prototype._approachScore = function (cell, view) {
    if (cell.owner === view.obs.seat) return 40;
    if (cell.owner === -1) return 25;
    return 10;
  };

  const NS = { Memory: Memory };
  global.JQ = global.JQ || {};
  global.JQ.AIMemory = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== ai/observe.js ===== */
/* ============================================================
 * 烽火军棋 —— AI 观察与信念层（文档 9.1 防作弊边界的核心）
 *
 * 铁律：AI 只能通过 Game.observe(seat) 的投影获取信息。
 * 本文件不引用、不持有任何真值（不 import game、不读 setups）。
 * 敌方未知军衔一律以配置额约束下的概率分布表达（文档 9.4：
 * 敌方子力按概率期望折算，不是按未知即取平均值处理）。
 * ============================================================ */
(function (global) {
  'use strict';
  const Load = (typeof require !== 'undefined') ? { C: require('../core/const.js') } : { C: global.JQ.C };
  const C = Load.C;

  /* AI 侧观察视图：
   * obs: Game.observe(seat) 的产物
   * board: 公共棋盘拓扑（公开信息，非隐藏状态）
   */
  function View(obs, board) {
    this.obs = obs; this.board = board;
    this.mySeat = obs.seat;
    this.is4p = obs.is4p;
    this.fourMode = obs.fourMode || (obs.is4p ? 'allies' : null);
    // 乱世争锋中没有盟友；连横合纵仍为对座结盟。
    this.isAllySeat = function (side) {
      return this.is4p && this.fourMode !== 'chaos' && side !== this.mySeat &&
        ((side + 2) % 4 === this.mySeat);
    };
    // 重建公共占位表（每格是否有子、属哪方均为公开信息）
    this.occ = new Array(board.N).fill(null);
    this.byId = {};
    obs.pieces.forEach(p => {
      if (p.alive) {
        this.occ[board.idx[p.cell]] = p;
        this.byId[p.id] = p;
      }
    });
    this.unknownEnemies = obs.pieces.filter(p => p.alive && p.side !== obs.seat && !p.mine && !p.kind);
    this._beliefs = null;
  }

  /* 敌方某一方剩余可用（既未被我方确知存活、也未确知阵亡）军衔池 */
  View.prototype.enemyPool = function (enemySeat) {
    const pool = {}, knownDead = {}, alive = [];
    let deadUnknown = 0;
    this.obs.pieces.forEach(p => {
      if (p.side !== enemySeat) return;
      if (p.alive) {
        alive.push(p);
        if (p.kind) pool[p.kind] = (pool[p.kind] || 0) + 1;
      } else if (p.kind) {
        // L2 下吃子方会获知败方身份；已公开阵亡的军衔不能再采样给存活暗子。
        knownDead[p.kind] = (knownDead[p.kind] || 0) + 1;
      } else if (p.inf && p.inf.exactKind) {
        // v5.2.8：公开披露确定的阵亡棋子（如工兵排雷后的地雷）也计入已明阵亡。
        knownDead[p.inf.exactKind] = (knownDead[p.inf.exactKind] || 0) + 1;
      } else {
        deadUnknown++;
      }
    });
    const avail = {};
    C.PIECE_ORDER.forEach(k => {
      const left = C.PIECE_MAP[k].count - (pool[k] || 0) - (knownDead[k] || 0);
      if (left > 0) avail[k] = left;
    });
    return {
      avail: avail,
      alive: alive,
      aliveUnknown: alive.filter(p => !p.kind),
      deadUnknown: deadUnknown,
      knownDead: knownDead
    };
  };

  /* 单个未知敌子的军衔分布（含 hasMoved / 大本营 / 行次约束） */
  View.prototype.priorFor = function (piece) {
    const cell = this.board.cells[this.board.idx[piece.cell]];
    // 首次计算军衔池
    if (!this._pools) this._pools = {};
    if (!this._pools[piece.side]) this._pools[piece.side] = this.enemyPool(piece.side);
    const pool = this._pools[piece.side];
    const dist = [];
    let total = 0;
    C.PIECE_ORDER.forEach(k => {
      let w = pool.avail[k] || 0;
      if (w <= 0) return;
      if (piece.hasMoved && (k === 'dilei' || k === 'junqi')) return;            // 动过的子不可能是雷/旗
      if (cell.type === 'hq' && k === 'dilei') w *= 0.15;                         // 大本营常见为旗/假营
      if (cell.type !== 'hq' && k === 'junqi') return;                            // 军旗只在大本营
      if (cell.type === 'camp' && (k === 'dilei' || k === 'junqi')) return;      // 行营不能有雷/旗，但可进普通子
      if ((k === 'dilei' || k === 'junqi') && piece.hasMoved) return;
      // v5.2.8：桥接层公开披露的候选集合/排除项直接约束暗子先验
      const inf = piece.inf || {};
      const infRank = C.PIECE_MAP[k] ? C.PIECE_MAP[k].rank : -99;
      if (inf.exactKind && k !== inf.exactKind) return;
      if (inf.allowedKinds && inf.allowedKinds.length && inf.allowedKinds.indexOf(k) < 0) return;
      if (inf.ordinary && infRank < 0) return;
      if (inf.notMine && k === 'dilei') return;
      if (inf.notBomb && k === 'zhadan') return;
      if (inf.notFlag && k === 'junqi') return;
      if (inf.rankGt && (infRank < 0 || infRank <= inf.rankGt)) return;
      // v1.1.8 P0：rankBounds 过滤（已推断军衔区间外的军衔不进入分布）
      if (this._memory && this._memory.rankBounds && this._memory.rankBounds[piece.id]) {
        const rb = this._memory.rankBounds[piece.id];
        const rank = C.PIECE_MAP[k] ? C.PIECE_MAP[k].rank : -99;
        if (rb.mustBeSpecial && rank >= 0) return;                                // 推断为特殊子（炸弹/雷/旗）
        if (rank < 0) { if ((rb.minRank || 0) >= 32) return; }                    // 已知常规子
        else if (rank < rb.minRank || rank > rb.maxRank) return;                  // 区间外
      }
      dist.push([k, w]); total += w;
    });
    if (!total) { // 兜底：均匀
      C.PIECE_ORDER.forEach(k => { if (pool.avail[k]) { dist.push([k, pool.avail[k]]); total += pool.avail[k]; } });
    }
    return { dist: dist, total: total };
  };

  /* 未知敌子期望分值 */
  View.prototype.expectedScore = function (piece) {
    const pr = this.priorFor(piece);
    let ev = 0;
    for (let i = 0; i < pr.dist.length; i++) {
      const k = pr.dist[i][0], w = pr.dist[i][1];
      // 发现军的旗按隐藏计: 未知敌子对局面影响按其分值折算
      ev += (w / pr.total) * C.EVAL_SCORE[k];
    }
    return ev;
  };

  /* 我方某子攻击未知敌子的战斗期望：
   * 返回 {pWin, pLose, pMutual, evGain}（evGain: 己方分数变化期望） */
  View.prototype.battleOdds = function (atkKind, defPiece, engineerAction) {
    const known = defPiece.kind;
    const sw = this.obs.sw || {};
    const canEngineer = !!engineerAction || atkKind === 'gongbing';
    function one(k) {
      // 与 Rules.resolveBattle 同构的纯函数（此处用于期望，不承担判定）
      if (atkKind === 'zhadan' || k === 'zhadan' || k === 'dilei' || k === 'junqi') return 'special';
      const a = C.PIECE_MAP[atkKind].rank, d = C.PIECE_MAP[k].rank;
      return a > d ? 'win' : a < d ? 'lose' : 'mutual';
    }
    const acc = { win: 0, lose: 0, mutual: 0, special: 0 };
    if (known) { acc[one(known)] = 1; acc.knownFlag = true; }
    else {
      const pr = this.priorFor(defPiece);
      for (let i = 0; i < pr.dist.length; i++) {
        const k = pr.dist[i][0], w = pr.dist[i][1];
        acc[one(k)] += w / pr.total;
      }
    }
    const S = C.EVAL_SCORE;
    let evGain = 0;
    const atkV = S[atkKind];
    function defV(k) {
      if (k === 'dilei') return S.dilei; if (k === 'junqi') return 10000;
      return S[k];
    }
    if (known) {
      evGain = evOne(atkKind, known, acc);
    } else {
      const pr = this.priorFor(defPiece);
      for (let i = 0; i < pr.dist.length; i++) {
        const k = pr.dist[i][0], w = pr.dist[i][1];
        evGain += (w / pr.total) * evOne(atkKind, k, null, { win: one(k) === 'win', lose: one(k) === 'lose', mutual: one(k) === 'mutual', special: one(k) === 'special' });
      }
    }
    function evOne(ak, dk, _acc, flags) {
      const knownFlag = !!(_acc && _acc.knownFlag);
      const f = flags || _acc;
      if (ak === 'zhadan') return defV(dk) - atkV;                 // 同尽：换子
      if (dk === 'zhadan') return defV(dk) - atkV;
      if (dk === 'dilei') {
        if (canEngineer) return defV(dk);                          // 工兵或继承最小子挖雷存活
        return -atkV;
      }
      if (dk === 'junqi') {
        const canCarry = canEngineer || sw.onlyGongbingCarryFlag === false;
        if (canCarry) return knownFlag ? defV(dk) : 260;           // 未知旗仅计逼近价值（真实价值被雷锁限制）
        return -atkV;                                              // 无资格碰旗阵亡
      }
      if (f.win) return defV(dk);
      if (f.lose) return -atkV;
      return defV(dk) - atkV;
    }
    return { acc: acc, evGain: evGain };
  };

  /* 确定化采样：给全部未知敌子分配军衔（信念采样，非读真值）
   * v1.1.8 P2：补全布阵约束（雷行次/炸弹禁行/行营禁摆/军旗大本营）+ rankBounds 过滤 */
  View.prototype.determinize = function (rng, memory) {
    rng = rng || Math.random;
    const worlds = [];
    const sides = this.is4p ? [0, 1, 2, 3] : [0, 1];
    const sw = this.obs.sw || {};
    sides.forEach(s => {
      if (s === this.mySeat) return;
      // 公开军旗格（司令阵亡亮旗/观战/明棋）的暗子可能已被桥接层去掉 kind，必须看 flagCells
      const publicFlagCell = (this.obs.flagCells && this.obs.flagCells[s]) ? this.obs.flagCells[s] : null;
      const publicFlagAlive = !!(publicFlagCell && this.obs.pieces.some(p => p.side === s && p.alive && p.cell === publicFlagCell));
      const knownKindAliveFlag = this.obs.pieces.some(p => p.side === s && p.alive && p.kind === 'junqi');
      const knownKindDeadFlag = this.obs.pieces.some(p => p.side === s && !p.alive && p.kind === 'junqi');
      const flagSettled = knownKindAliveFlag || knownKindDeadFlag || (publicFlagCell && !publicFlagAlive);
      const needFlag = !flagSettled;   // 暗子采样中是否还需要恰好采出一枚军旗
      let tries = 0;
      while (tries++ < 80) {
        const pool = this.enemyPool(s);
        const bag = [];
        C.PIECE_ORDER.forEach(k => { for (let i = 0; i < (pool.avail[k] || 0); i++) bag.push(k); });
        const slots = pool.aliveUnknown.slice();
        const assign = {};
        let ok = true;
        if (!needFlag) { const ji = bag.indexOf('junqi'); if (ji >= 0) bag.splice(ji, 1); }
        // 公开军旗格优先占位：若该格仍为未知子，强制采成军旗并从池中移除
        if (publicFlagCell && publicFlagAlive && !knownKindAliveFlag) {
          const pf = slots.find(p => p.cell === publicFlagCell && !p.kind);
          const ji = bag.indexOf('junqi');
          if (pf && ji >= 0) { bag.splice(ji, 1); assign[pf.id] = 'junqi'; }
          else ok = false;
        }
        if (!ok) continue;
        // 洗牌
        for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = bag[i]; bag[i] = bag[j]; bag[j] = t; }
        // 分配到未知存活子（死子占用池底剩余）
        for (let i = 0; i < slots.length; i++) {
          const p = slots[i];
          if (assign[p.id]) continue;
          const allowedIdx = [];
          for (let b = 0; b < bag.length; b++) {
            const k = bag[b];
            const cell = this.board.cells[this.board.idx[p.cell]];
            // 布阵约束（v1.1.8 P2；v5.2.7 行营可进普通子，只排除雷/旗）
            const badKind = p.hasMoved && (k === 'dilei' || k === 'junqi');        // 动过的子不可能是雷/旗
            const badFlag = k === 'junqi' && cell.type !== 'hq';                    // 军旗只在大本营
            const badMineRow = k === 'dilei' && cell.row < (sw.mineMinRow || 5);  // 雷只在最后两行
            const badBombRow = k === 'zhadan' && !p.hasMoved && cell.row === (sw.bombBannedRow || 1); // 炸弹不摆锋线（仅初始布阵）
            const badCamp = cell.type === 'camp' && (k === 'dilei' || k === 'junqi'); // 行营不能有雷/旗
            // rankBounds 过滤（v1.1.8 P0）：已推断军衔区间外的不采
            let badBounds = false;
            const inf = p.inf || {};
            const infRank = C.PIECE_MAP[k] ? C.PIECE_MAP[k].rank : -99;
            if (inf.exactKind && k !== inf.exactKind) badBounds = true;
            if (inf.allowedKinds && inf.allowedKinds.length && inf.allowedKinds.indexOf(k) < 0) badBounds = true;
            if (inf.ordinary && infRank < 0) badBounds = true;
            if (inf.notMine && k === 'dilei') badBounds = true;
            if (inf.notBomb && k === 'zhadan') badBounds = true;
            if (inf.notFlag && k === 'junqi') badBounds = true;
            if (inf.rankGt && (infRank < 0 || infRank <= inf.rankGt)) badBounds = true;
            if (memory && memory.rankBounds && memory.rankBounds[p.id]) {
              const rb = memory.rankBounds[p.id];
              const rank = C.PIECE_MAP[k] ? C.PIECE_MAP[k].rank : -99;
              if (rb.mustBeSpecial && rank >= 0) badBounds = true;               // 推断为特殊子
              else if (rank < 0) { if ((rb.minRank || 0) >= 32) badBounds = true; } // 已排除特殊子
              else if (rank < rb.minRank || rank > rb.maxRank) badBounds = true;  // 区间外
            }
            if (!badKind && !badFlag && !badMineRow && !badBombRow && !badCamp && !badBounds) {
              allowedIdx.push(b);
            }
          }
          if (!allowedIdx.length) { ok = false; break; }
          // 在所有合法余牌中均匀抽一张，避免按背包顺序“先到先得”把地雷堆到后排首个格。
          const ai = allowedIdx[Math.floor(rng() * allowedIdx.length)];
          const pick = bag[ai]; bag.splice(ai, 1);
          assign[p.id] = pick;
        }
        if (!ok) continue;
        let hasFlag = false;
        for (const id in assign) { if (assign[id] === 'junqi') { hasFlag = true; break; } }
        if (hasFlag === needFlag) { worlds.push({ side: s, assign: assign }); return; }
      }
      // v5.2.7：采样失败不再兜底空世界（会生成违反配额的合成棋盘），跳过该世界
    });
    return worlds;
  };

  const NS = { View: View };
  global.JQ = global.JQ || {};
  global.JQ.AIView = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== ai/persona.js ===== */
/* ============================================================
 * 烽火军棋 —— 对手人设库（文档 9.7）
 * 预置 96 条本地人设：昵称、头像、段位、地区标签、棋风标签、近期战绩文案
 * 棋风标签直接驱动 AI 行为参数（aggro/steady/tricky/rusher 权重）
 * 合规（文档 9.8）：人设地区为「人设标签」，不显示伪造网络归属地；
 * 战绩为人设文案，不代表真实对局池在线人数。
 * ============================================================ */
(function (global) {
  'use strict';
  const Load = (typeof require !== 'undefined') ? { C: require('../core/const.js') } : { C: global.JQ.C };
  const C = Load.C;

  const NICKS = [
    '铁原的风', '北疆哨所', '一把司令', '火车指挥官', '闪电五连鞭', '炸他全家', '工兵老六', '雷区漫步者',
    '阵前不倒翁', '夜袭阳明堡', '深挖洞广积粮', '军长别跑', '打虎亲兄弟', '稳如老狗', '棋差一着', '小站夜雨',
    '正面刚', '暗度陈仓', '雷公助我', '扛旗小分队', '参谋不带长', '一子错满盘输', '老山前哨', '四国常客',
    '闪电突袭手', '守旗大师', '排长的觉悟', '算无遗策', '司令撞雷', '连长冲锋', '双飞燕', '假司令',
    '诱敌深入', '一鼓作气', '斜阳草树', '寻常巷陌', '金戈铁马', '气吞万里', '封狼居胥', '赢得仓皇',
    '千里铁骑', '灯火阑珊', '蓦然回首', '沙场秋点兵', '马作的卢', '弓如霹雳', '了却君王事', '可怜白发',
    '下棋养老', '雷声大雨点小', '细雨骑驴', '刀枪剑戟', '我方司令呢', '再战三百回合', '虚则实之', '实则虚之',
    '不按套路', '老谋深算', '新兵蛋子', '带带我啊', '一步三算', '快攻流', '防守反击', '贴脸开大',
    '北塘夜话', '南屏晚钟', '东郊机场', '西侧高地', '中路对轰', '铁路巡逻队', '哨兵在行动', '夜行军',
    '猛张飞', '智多星', '及时雨', '霹雳火', '小李广', '神算子', '入云龙', '豹子头',
    '急先锋', '病尉迟', '母夜叉', '菜园子', '白日鼠', '鼓上蚤', '黑旋风', '浪里白条',
    '兵临城下', '围而不打', '十面埋伏', '背水一战', '破釜沉舟', '趁火打劫', '声东击西', '以逸待劳'
  ];
  const STYLES = [
    { tag: '莽', key: 'aggro',  desc: '打法凶悍', aiStyle: { aggro: 1.6, steady: 0.5 } },
    { tag: '稳', key: 'steady', desc: '稳健防守', aiStyle: { aggro: 0.6, steady: 1.7 } },
    { tag: '阴', key: 'tricky', desc: '诡计多端', aiStyle: { aggro: 0.9, steady: 0.9, tricky: 1.6 } },
    { tag: '快', key: 'rusher', desc: '闪电战',   aiStyle: { aggro: 1.5, steady: 0.5, rush: 1.4 } }
  ];
  const REGIONS = ['冀北', '松花江畔', '湘江边', '蜀道难', '关中冷娃', '齐鲁大地', '江南水乡', '岭南人家', '黄土高坡', '云贵山中', '大漠孤烟', '草原之夜'];
  const RECENTS = ['近10局 7胜3负', '近10局 6胜2平2负', '近10局 8胜2负', '近10局 5胜4平1负', '近10局 4胜6负', '近期连胜中', '刚吃了个瘪', '胜负各半', '状态火热', '手感冰凉', '近20局 13胜7负', '回血中，勿cue'];
  const SPEEDS = [
    { key: 'fast', label: '急性子', factor: 0.6 },
    { key: 'normal', label: '常规', factor: 1.0 },
    { key: 'slow', label: '慢性子', factor: 1.8 }
  ];

  /* 确定性伪随机：同一 序列种子 产出稳定人设库 */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  let PERSONAS = null;
  function all() {
    if (PERSONAS) return PERSONAS;
    const rng = mulberry32(20261214);
    PERSONAS = [];
    const used = new Set();
    for (let i = 0; i < NICKS.length; i++) {
      let nick = NICKS[i];
      if (used.has(nick)) nick = nick + rng().toFixed(2).slice(1);
      used.add(nick);
      const style = STYLES[Math.floor(rng() * STYLES.length)];
      const region = REGIONS[Math.floor(rng() * REGIONS.length)];
      const tier = C.TITLES[Math.min(C.TITLES.length - 1, Math.floor(rng() * C.TITLES.length))];
      const recent = RECENTS[Math.floor(rng() * RECENTS.length)];
      const speed = SPEEDS[Math.floor(rng() * SPEEDS.length)];
      PERSONAS.push({
        id: 'ps' + i,
        nick: nick,
        styleTag: style.tag, styleDesc: style.desc, styleKey: style.key, aiStyle: style.aiStyle,
        region: region,
        title: tier.name,
        recent: recent,
        speed: speed.key, speedLabel: speed.label, speedFactor: speed.factor,
        avatar: { hue: Math.floor(rng() * 360), hue2: Math.floor(rng() * 360), glyph: style.tag }
      });
    }
    return PERSONAS;
  }

  function pick(rng) {
    const list = all();
    return list[Math.floor((rng || Math.random)() * list.length)];
  }
  function byId(id) { return all().find(p => p.id === id) || null; }

  const NS = { all: all, pick: pick, byId: byId, count: () => all().length };
  global.JQ = global.JQ || {};
  global.JQ.Persona = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== ai/evaluate.js ===== */
/* ============================================================
 * 烽火军棋 —— AI 局面评估（文档 9.4 子力分值 + 位置项）
 * 全部基于观察视图（含未知子期望折算），基于观察视图与信念
 * ============================================================ */
(function (global) {
  'use strict';
  const Load = (typeof require !== 'undefined')
    ? { C: require('../core/const.js'), Rules: require('../core/rules.js') }
    : { C: global.JQ.C, Rules: global.JQ.Rules };
  const C = Load.C;
  const Rules = Load.Rules;
  const FLAG_TERM = 10000;

  /* 距离缓存：以大本营为源的全图 BFS 步距 */
  const distCache = new WeakMap();
  function bfsFrom(board, cellId) {
    const idx = board.idx[cellId];
    const dist = new Array(board.N).fill(999);
    dist[idx] = 0;
    const q = [idx];
    while (q.length) {
      const cur = q.shift();
      board.adj[cur].forEach(e => { if (dist[e.to] === 999) { dist[e.to] = dist[cur] + 1; q.push(e.to); } });
    }
    return dist;
  }
  function distances(board) {
    if (distCache.has(board)) return distCache.get(board);
    const map = {};
    board.cells.forEach(c => { if (c.type === C.CELL.HQ) map['d' + c.id] = bfsFrom(board, c.id); });
    distCache.set(board, map);
    return map;
  }

  /* 我方大本营集合 */
  function myHq(board, seat) {
    return board.cells.filter(c => c.owner === seat && c.type === C.CELL.HQ).map(c => c.id);
  }
  function enemyHq(board, view) {
    const seats = view.is4p ? [0, 1, 2, 3] : [0, 1];
    return board.cells.filter(c => c.owner >= 0 && c.owner !== view.mySeat &&
      (view.is4p ? !view.isAllySeat(c.owner) : true) && c.type === C.CELL.HQ).map(c => c.id);
  }

  /* 确定性评估（可选：世界 = 确定化后的军衔分配；缺省用信念期望） */
  function evaluate(view, memory, world, style) {
    style = style || {};
    const board = view.board, dist = distances(board);
    const myHqs = myHq(board, view.mySeat);
    const eHqs = enemyHq(board, view);
    /* 反僵持推进：无吃子步数越多前压权重越高（防止中后期停火空转判和） */
    const stall = 1 + Math.min(view.obs.noCapture || 0, 80) / 50;
    // 目标旗距：对每个敌方大本营取最近步距（未知旗位时用大本营均值近似）
    let score = 0;

    view.obs.pieces.forEach(p => {
      if (!p.alive) return;
      const cell = board.cells[board.idx[p.cell]];
      if (p.mine) {
        score += C.EVAL_SCORE[p.kind];
        // 前压奖励（中高价值子、非雷非旗）
        const v = C.EVAL_SCORE[p.kind];
        if (p.kind !== 'dilei' && p.kind !== 'junqi') {
          let best = 999;
          eHqs.forEach(h => { best = Math.min(best, dist['d' + h][board.idx[p.cell]]); });
          const adv = (style.aggro || 1) * stall * v * 0.05 * Math.max(0, (20 - Math.min(best, 20))) / 20;
          score += adv;
          // 工兵/小子前压折扣小
        }
        // 守旗：靠己方旗营/大本营的部署加分
        const nearOwn = myHqs.some(h => dist['d' + h][board.idx[p.cell]] <= 2);
        if (nearOwn && (p.kind === 'dilei' || v >= 40)) score += (style.steady || 1) * 12;
        // 行营安全位
        if (cell.type === C.CELL.CAMP) score += 6;
      } else if (p.side !== view.mySeat) {
        // 敌方（四国同盟不计入对手）
        if (view.isAllySeat(p.side)) return;
        const val = p.kind ? (p.kind === 'junqi' ? 0 : C.EVAL_SCORE[p.kind])
          : view.expectedScore(p);
        score -= val;
        // 敌子逼近我旗的威胁
        let nearMe = 999;
        myHqs.forEach(h => { nearMe = Math.min(nearMe, dist['d' + h][board.idx[p.cell]]); });
        if (nearMe <= 3 && val >= 34) score -= (22 - nearMe * 6) * (style.steady || 1);
        // 敌占星位/枢纽
        if (cell.type === C.CELL.XING || cell.type === C.CELL.ZHONG) score -= 8;
        if (cell.type === C.CELL.CAMP) score += 4;
        // 记子加压：威胁评分折算
        if (memory && memory.entries && memory.entries.get(p.id)) {
          score -= 0.3 * memory.threat(memory.entries.get(p.id));
        }
        // 司令亮旗：敌旗位置已知 → 我方推进奖励在别处计
      }
    });
    // 我方旗险：敌方有已知大子距我旗 ≤2 且我无守子
    myHqs.forEach(h => {
      const d = dist['d' + h];
      view.obs.pieces.forEach(p => {
        if (!p.alive || p.mine || p.side === view.mySeat) return;
        if (view.isAllySeat(p.side)) return;
        if (d[board.idx[p.cell]] <= 2) {
          const guarded = view.obs.pieces.some(q => q.alive && q.mine && d[board.idx[q.cell]] <= 1);
          if (!guarded) score -= 30;
        }
      });
    });
    // 亮旗推进：敌方旗位置已揭示时，鼓励接近
    const fc = view.obs.flagCells || {};
    Object.keys(fc).forEach(side => {
      const s = parseInt(side, 10);
      const skipFlagSide = view.is4p ? view.isAllySeat(s) : (s !== view.mySeat);
      if (skipFlagSide) return;
      const d = dist['d' + fc[side]];
      view.obs.pieces.forEach(p => {
        if (p.alive && p.mine && p.kind === 'gongbing') {
          score += Math.max(0, (16 - Math.min(d[board.idx[p.cell]], 16))) * 6; // 工兵趋旗
        }
      });
    });
    return score;
  }

  /* ---------- v1.0.2 世界内确定性快速评估（搜索节点用） ----------
   * st: search.buildSynth 产物（世界内所有军衔已确定）
   * mySeat: 评估视角；myFlagCell: 我方旗格（真值）
   * 敌旗取 _world 采样分配（采样旗格或已揭示旗格）
   * 设计：物质 + 机动性 + 旗安全 + 雷区推进 + 枢纽 + 行营
   *      + 悬挂折价（已瞄准 25% + 敌大子两跳邻域 18%） */
  /* v1.1.8 暗棋 ACG 式简化评估（只留进攻项：物质+距旗+清雷+工兵趋雷）
   * 砍掉所有防守项——分析报告结论：ACG 六进攻权重线性和零防守项 → 决策一致有效 */
  function darkWorldEval(st, mySeat, board, dist, idx) {
    let score = 0;
    const isEnemy = function (side) { return side !== mySeat; };
    const live = {};
    st.pieces.forEach(function (p) {
      const ci = p.cell ? idx[p.cell] : -1;
      live[p.id] = ci >= 0 && st.occ[ci] === p;
    });
    let enemyFlagCell = null, enemyMines = 0;
    st.pieces.forEach(function (p) {
      if (!live[p.id] || !isEnemy(p.side)) return;
      if (p.kind === 'junqi') enemyFlagCell = p.cell;
      if (p.kind === 'dilei') enemyMines++;
    });
    // 1) 物质差（ACG wMat）
    st.pieces.forEach(function (p) {
      if (!live[p.id]) return;
      const v = C.EVAL_SCORE[p.kind] || 0;
      if (p.side === mySeat) score += v;
      else if (isEnemy(p.side)) score -= v;
    });
    // 2) 距敌旗（ACG wFlag）
    if (enemyFlagCell) {
      const df = dist['d' + enemyFlagCell];
      st.pieces.forEach(function (p) {
        if (!live[p.id] || p.side !== mySeat) return;
        if (p.kind === 'dilei' || p.kind === 'junqi') return;
        const d = df[idx[p.cell]];
        if (d === undefined) return;
        const engineerDuty = Rules.hasEngineerRole(st, p);
        if (engineerDuty) {
          score += Math.max(0, (14 - Math.min(d, 14))) * 3.0;
        } else {
          const canPressure = enemyMines === 0 || !st.sw.flagNeedMinesCleared;
          if (canPressure) score += Math.max(0, (14 - Math.min(d, 14))) * 3.5;
          else score += Math.max(0, (16 - Math.min(d, 16))) * 0.8;
        }
      });
    }
    // 3) 清雷进度（ACG wDig）
    score += (3 - enemyMines) * 50;
    // 4) 工兵趋雷
    const enemyMineCells = st.pieces.filter(function (p) {
      return p.alive && isEnemy(p.side) && p.kind === 'dilei';
    });
    if (enemyMineCells.length > 0) {
      const mineDist = new Array(board.N).fill(999);
      const used = new Array(board.N).fill(false);
      enemyMineCells.forEach(function (m) { mineDist[idx[m.cell]] = 0; });
      for (let iter = 0; iter < board.N; iter++) {
        let cur = -1, best = 999;
        for (let i = 0; i < board.N; i++) {
          if (!used[i] && mineDist[i] < best) { best = mineDist[i]; cur = i; }
        }
        if (cur < 0) break;
        used[cur] = true;
        board.adj[cur].forEach(function (e) {
          const w = e.kind === 'rail' ? 0.35 : 1;
          if (mineDist[cur] + w < mineDist[e.to]) mineDist[e.to] = mineDist[cur] + w;
        });
      }
      st.pieces.forEach(function (p) {
        if (!live[p.id] || p.side !== mySeat) return;
        if (!Rules.hasEngineerRole(st, p)) return;
        const d = mineDist[idx[p.cell]];
        if (d !== undefined && d <= 10) {
          score += (10 - d) * (p.kind === 'gongbing' ? 4.0 : 2.6);
        }
      });
    }
    // 5) 最小防守：可动子下限（防 stuck 判负）+ 底线围困预警
    //    （不是决策混淆项，是"别死"底线——ACG 不需要因为它的评估从不奖励不动）
    let myMovable = 0;
    st.pieces.forEach(function (p) {
      if (!live[p.id] || p.side !== mySeat) return;
      if (p.kind === 'dilei' || p.kind === 'junqi') return;
      myMovable++;
    });
    if (myMovable <= 4) score -= (5 - myMovable) * 15;
    if (myMovable === 0) score -= 200;
    // 底线围困：可动子在底线且邻格无空格出口
    if (myMovable > 0 && myMovable <= 4) {
      const bottomRow = mySeat === 0 ? 6 : 1;
      st.pieces.forEach(function (p) {
          if (!live[p.id] || p.side !== mySeat) return;
          if (p.kind === 'dilei' || p.kind === 'junqi' || p.kind === 'gongbing') return;
          const cell = board.cells[idx[p.cell]];
          if (cell.row !== bottomRow) return;
          let open = 0;
          board.adj[idx[p.cell]].forEach(function (e) { if (!st.occ[e.to]) open++; });
          if (open === 0) score -= 12;
          else if (open === 1) score -= 5;
        });
    }
    return score;
  }
  const EFlagCap = 5000;
  function worldEval(st, mySeat, myFlagCell, style) {
    const board = st.board, dist = distances(board), idx = board.idx;
    style = style || {};
    const is4p = st._belief && st._belief.is4p;
    // v1.1.8 暗棋 ACG 式简化评估：只留物质+距旗+清雷，砍掉所有防守项
    // （分析报告结论：ACG 六个进攻权重线性和零防守项 → 决策一致有效；
    //   我方 20+ 项混合评分 → 决策方向混乱。暗棋用简化版。）
    const isDark = st._belief && st._belief.obs && st._belief.obs.sw &&
      st._belief.obs.sw.revealLevel < C.REVEAL.ALL && !is4p;
    if (isDark) return darkWorldEval(st, mySeat, board, dist, idx);
    const darkMult = 1.0;
    const isEnemy = function (side) {
      if (side === mySeat) return false;
      if (is4p && st._belief && typeof st._belief.isAllySeat === 'function' &&
          st._belief.isAllySeat(side)) return false;   // 仅连横合纵有同盟
      return true;
    };
    // 存活表：格上的占位者必须是它本人（死亡子的原格会被他人占据或为空）
    const live = {};
    st.pieces.forEach(function (p) {
      const ci = p.cell ? idx[p.cell] : -1;
      live[p.id] = ci >= 0 && st.occ[ci] === p;
    });
    // 敌旗格（世界内分配的 junqi；若无则用敌 HQ 均值）
    let enemyFlagCell = null, enemyMines = 0, myMinesNearFlag = 0;
    const enemySides = [];
    st.pieces.forEach(function (p) { if (isEnemy(p.side) && enemySides.indexOf(p.side) < 0) enemySides.push(p.side); });
    st.pieces.forEach(function (p) {
      if (!live[p.id] || !isEnemy(p.side)) return;
      if (p.kind === 'junqi') enemyFlagCell = p.cell;
      if (p.kind === 'dilei') enemyMines++;
    });
    let score = 0;
    // 我方旗格（真值传入；未传则在世界里找）
    if (!myFlagCell) {
      st.pieces.some(function (p) { if (live[p.id] && p.side === mySeat && p.kind === 'junqi') { myFlagCell = p.cell; return true; } return false; });
    }
    // 1) 物质 + 2) 机动性 + 3) 枢纽/行营
    st.pieces.forEach(function (p) {
      if (!live[p.id]) return;
      const cell = board.cells[idx[p.cell]];
      const v = C.EVAL_SCORE[p.kind] || 0;
      if (p.side === mySeat) {
        score += v * darkMult;   // v1.1.8 暗棋物质×darkMult
        if (p.kind !== 'dilei' && p.kind !== 'junqi') {
          let mob = 0;
          board.adj[idx[p.cell]].forEach(function (e) { if (!st.occ[e.to]) mob++; });
          score += mob * 0.12 * darkMult;   // v1.1.8 暗棋机动×darkMult
        }
        if (cell.type === C.CELL.XING || cell.type === C.CELL.ZHONG) score += 7 * darkMult;
        if (cell.type === C.CELL.CAMP && cell.owner !== mySeat) score += 6 * darkMult;
      } else if (isEnemy(p.side)) {
        score -= v * darkMult;   // v1.1.8 暗棋敌方物质×darkMat
        if (cell.type === C.CELL.XING || cell.type === C.CELL.ZHONG) score -= 7 * darkMult;
      }
    });
    // 3.5) 悬挂折价（v1.0.2 棋力核心）：
    //   a. 已被敌瞄准的我方子（genThreats 构建的 _threatGains）折价 25%
    //      ——即使深搜截断没看到该威胁，评估也不再把它当完好资产
    if (st._threatGains) {
      st.pieces.forEach(function (p) {
        if (!live[p.id] || p.side !== mySeat) return;
        const g = st._threatGains[p.id];
        if (g !== undefined && g > 0 && g < EFlagCap) score -= g * 0.25;
      });
    }
    //   b. 敌大子两跳邻域内的我方大子：近似 2 步威胁惩罚（铁路远程为 1 手，此处 2 跳图邻域兜底）
    const bigThresh = 50;   // 师长及以上视为大子
    const enemyBig = [];
    st.pieces.forEach(function (p) {
      if (!live[p.id] || !isEnemy(p.side)) return;
      if (p.kind === 'zhadan' || (C.PIECE_MAP[p.kind] && C.PIECE_MAP[p.kind].rank >= 38)) enemyBig.push(p);
    });
    if (enemyBig.length) {
      // 危险域 = 敌子 1 手可达并集（genThreats 构建的 _dangerZone，含铁路远程）∪ 敌大子 2 跳图邻域
      const zone = {};
      if (st._dangerZone) {
        Object.keys(st._dangerZone).forEach(function (k) { zone[k] = 1; });
      }
      // v1.0.4 跨界桥补全（诊断 g2 #7 梯子漏算）：敌 1 手可达桥头者，过桥 1 手即吃；
      // 2 跳图邻域不含跨界边，把危险域里跨界边的对面格补进域（两人桥/四国山界均适用）
      if (st._dangerZone) {
        Object.keys(st._dangerZone).forEach(function (k) {
          (board.adj[k] || []).forEach(function (e) {
            const kc = board.cells[k], tc = board.cells[e.to];
            if (kc && tc && kc.owner !== tc.owner) zone[e.to] = 1;
          });
        });
      }
      enemyBig.forEach(function (e) {
        const ei = idx[e.cell];
        board.adj[ei].forEach(function (a1) {
          zone[a1.to] = 1;
          board.adj[a1.to].forEach(function (a2) { zone[a2.to] = 1; });
        });
      });
      st.pieces.forEach(function (m) {
        if (!live[m.id] || m.side !== mySeat) return;
        const rankM = C.PIECE_MAP[m.kind] ? C.PIECE_MAP[m.kind].rank : 0;
        if (m.kind === 'dilei' || m.kind === 'junqi') return;
        const valM = C.EVAL_SCORE[m.kind] || 0;
        if (valM < 30) return;                                  // 只折价大子
        if (!zone[idx[m.cell]]) return;
        // 行营庇护：行营内不可被攻击，不折价
        if (board.cells[idx[m.cell]].type === C.CELL.CAMP) return;
        // 保镖豁免：相邻有我方地雷/炸弹/更大子 → 有保护不折价（允许正常进攻部署）
        const mi = idx[m.cell];
        let guarded = false;
        board.adj[mi].forEach(function (a) {
          const q = st.occ[a.to];
          if (q && q.side === mySeat && q.alive &&
            (q.kind === 'dilei' || q.kind === 'zhadan' ||
              (C.PIECE_MAP[q.kind] && C.PIECE_MAP[q.kind].rank > rankM))) guarded = true;
        });
        if (guarded) return;
        // 是否真有敌大子能吃它（含炸）
        const hunted = enemyBig.some(function (e) {
          if (e.kind === 'zhadan') return true;
          return C.PIECE_MAP[e.kind] && C.PIECE_MAP[e.kind].rank > rankM;
        });
        if (hunted) score -= valM * 0.18;
      });
    }
    // 4) 旗安全：我旗邻雷加分；敌子逼近我旗扣分
    if (myFlagCell) {
      const fi = idx[myFlagCell];
      board.adj[fi].forEach(function (e) {
        const q = st.occ[e.to];
        if (q && q.side === mySeat && q.kind === 'dilei') myMinesNearFlag++;
      });
      score += myMinesNearFlag * 18;
      const dme = dist['d' + myFlagCell];
      st.pieces.forEach(function (p) {
        if (!live[p.id] || !isEnemy(p.side)) return;
        if (p.kind === 'dilei' || p.kind === 'junqi') return;
        const d = dme[idx[p.cell]];
        if (d <= 2) {
          const big = (C.EVAL_SCORE[p.kind] || 0) >= 40;
          score -= big ? 16 : 8;
        }
      });
    }
    // 4.5) 敌工兵渗透防御（诊断 g2 #55/g5 #74：敌工兵长驱直入排雷区无人拦）：
    //    敌工兵既能排雷又能扛旗，威胁等级最高；距我旗每近一步扣分，
    //    入境（我方半场格上）另加固定重罚
    if (myFlagCell) {
      const dfm = dist['d' + myFlagCell];
      st.pieces.forEach(function (p) {
        if (!live[p.id] || !isEnemy(p.side) || p.kind !== 'gongbing') return;
        const cell = board.cells[idx[p.cell]];
        if (cell.owner === mySeat) score -= 15;                     // 入境重罚
        const d = dfm[idx[p.cell]];
        if (d !== undefined && d <= 14) score -= (14 - d) * 2.6;
      });
    }
    // 4.6) 敌大子推进惩罚（诊断 g2 v2 梯子放血：我方中子换小子单步等价、
    //    连环梯子下敌师越压越近，态势代价必须显性化）：敌师以上/炸距我旗
    //    每近一步扣分，与我方推进项对称（权重轻一档，防双重计费）
    if (myFlagCell) {
      const dfm2 = dist['d' + myFlagCell];
      st.pieces.forEach(function (p) {
        if (!live[p.id] || !isEnemy(p.side)) return;
        const big = C.PIECE_MAP[p.kind] && C.PIECE_MAP[p.kind].rank >= 38;
        if (!big && p.kind !== 'zhadan') return;
        const d = dfm2[idx[p.cell]];
        if (d !== undefined && d <= 12) score -= Math.max(0, (12 - Math.min(d, 12))) * 1.5;
      });
    }
    // 4.7) 清雷优先级（清雷 > 吃子 > 推进）
    //    a. 排雷职能子趋雷：原生工兵，或工兵全灭后的最低常规继承子
    //    b. 清雷进度：每清一颗雷 = 大额奖励（3→2→1→0 递增）
    //    c. 工兵保全：仍有工兵时优先保护；继承阶段只计职能顺延成本
    if (enemyMines > 0 && st.sw.flagNeedMinesCleared) {
      // a. 工兵趋雷：找最近敌雷，工兵距雷每近一步 = 奖励
      const enemyMineCells = st.pieces.filter(function (p) {
        return p.alive && isEnemy(p.side) && p.kind === 'dilei';
      });
      if (enemyMineCells.length > 0) {
        // 铁路加权最短路：铁路一格段成本低于公路，近似“铁路直线一次机动很远”，
        // 避免按相邻格 BFS 把铁路长边误算成大量步数，导致工兵在铁路网上趋雷不足。
        const mineDist = new Array(board.N).fill(999);
        const used = new Array(board.N).fill(false);
        enemyMineCells.forEach(function (m) {
          const mi = idx[m.cell];
          mineDist[mi] = 0;
        });
        for (let iter = 0; iter < board.N; iter++) {
          let cur = -1, best = 999;
          for (let i = 0; i < board.N; i++) {
            if (!used[i] && mineDist[i] < best) { best = mineDist[i]; cur = i; }
          }
          if (cur < 0) break;
          used[cur] = true;
          board.adj[cur].forEach(function (e) {
            const w = e.kind === 'rail' ? 0.35 : 1;
            const nd = mineDist[cur] + w;
            if (nd < mineDist[e.to]) mineDist[e.to] = nd;
          });
        }
        st.pieces.forEach(function (p) {
          if (!live[p.id] || p.side !== mySeat) return;
          if (!Rules.hasEngineerRole(st, p)) return;
          const d = mineDist[idx[p.cell]];
          if (d !== undefined && d <= 10) {
            // 原生工兵仍保留铁路机动优势；继承职能的常规子推进权重略低，避免被当作工兵远程穿插。
            const w = p.kind === 'gongbing' ? 4.0 : 2.6;
            score += (10 - d) * w * darkMult;   // v1.1.8 暗棋趋雷×darkMult
          }
        });
      }
      // b. 清雷进度奖励：敌方雷越少 → 我方越接近胜利
      //    3雷→0分，2雷→+30，1雷→+70，0雷→+120（扛旗解锁）
      score += (3 - enemyMines) * 40 * darkMult;   // v1.1.8 暗棋清雷进度×darkMult
      // c. 工兵保全：雷未清完时工兵损失 = 重罚
      //    （已在6) 棋筋中处罚，此处追加清雷语境下的额外权重）
    }
    // 5) 雷区推进与扛旗威胁（推进奖励适度：军棋胜负在扛旗，不动无法赢；过强会送子）
    //    反僵持：随无吃子步数线性加压，停火越久推进权重越高（防判和）
    //    v1.0.4 规则变体感知（各地域规则适配，开关2/3）：
    //    大子压旗仅在「可扛旗」时才有全额价值——雷清完，或规则本就无须挖雷且任意子可扛
    if (enemyFlagCell) {
      const stall = 1 + Math.min((st._belief && st._belief.obs && st._belief.obs.noCapture) || 0, 80) / 50;
      // 这里是压旗态势分，不等同最终扛旗合法性；非法碰旗由搜索层 suicide 重罚拦截。
      const canPressureFlag = (enemyMines === 0) ||
        (!st.sw.flagNeedMinesCleared && !st.sw.onlyGongbingCarryFlag);
      const df = dist['d' + enemyFlagCell];
      st.pieces.forEach(function (p) {
        if (!live[p.id] || p.side !== mySeat) return;
        if (p.kind === 'dilei' || p.kind === 'junqi') return;
        const d = df[idx[p.cell]];
        if (d === undefined) return;
        const engineerDuty = Rules.hasEngineerRole(st, p);
        if (engineerDuty && (p.kind === 'gongbing' || st.sw.onlyGongbingCarryFlag !== false)) {
          // 原生工兵或工兵全灭后的最小继承子，按排雷/扛旗职能推进。
          let w;
          if (p.kind !== 'gongbing') w = enemyMines > 0 ? 1.7 : 2.0;
          else if (st.sw.flagNeedMinesCleared && st.sw.onlyGongbingCarryFlag) w = enemyMines > 0 ? 2.6 : 2.2;
          else if (st.sw.flagNeedMinesCleared) w = enemyMines > 0 ? 2.4 : 1.8;
          else if (st.sw.onlyGongbingCarryFlag) w = 2.0;
          else w = 1.4;
          score += Math.max(0, (14 - Math.min(d, 14))) * w * stall * darkMult;   // v1.1.8 暗棋工兵推进×darkMult
        } else if (canPressureFlag) {
          score += Math.max(0, (14 - Math.min(d, 14))) * 3.5 * stall * darkMult;   // v1.1.8 暗棋大子压旗×darkMult
        } else {
          score += Math.max(0, (16 - Math.min(d, 16))) * 0.8 * stall * darkMult;
        }
      });
    }
    // 6) 棋筋与保底：
    //    a. 排雷职能：工兵存活时优先保工兵；工兵全灭后由最低常规子继承，不再按无解重罚；
    //       若连可继承的常规子都没有，才保留高额劣势分。
    //    b. 可动机动子数下限：可动子过少逼近「无子可动判负」（开关16，对打实测 stuck 输局主因）
    let myGongbing2 = 0, myMovable2 = 0;
    st.pieces.forEach(function (p) {
      if (!live[p.id] || p.side !== mySeat) return;
      if (p.kind === 'gongbing') myGongbing2++;
      else if (p.kind !== 'dilei' && p.kind !== 'junqi') myMovable2++;
    });
    if (enemyMines > 0 && st.sw.flagNeedMinesCleared) {
      if (myGongbing2 > 0) {
        if (myGongbing2 === 1) score -= 30;  // 最后一枚工兵：按清雷命脉保护
        else if (myGongbing2 === 2) score -= 10;
      } else if (Rules.engineerInheritorKind(st, mySeat)) {
        // 工兵全灭后最低常规子已继承职能，不能再按“无解”重罚；仅保留职能顺延的过渡成本。
        score -= 8;
      } else {
        score -= 70;                         // 无工兵且无常规子可继承：确实难以清雷
      }
    }
    if (myMovable2 <= 6) score -= (7 - myMovable2) * 22;
    if (myMovable2 === 0) score -= 500;
    // 6.5) v1.1.8 P3 残局围困风险：可动子被己方雷/旗/边线压缩在底线 → 提前预警
    //    （对打实测 stuck 终局形态：军旗+3雷+1小子被围死在底线）
    if (myMovable2 > 0 && myMovable2 <= 5 && myFlagCell) {
      const flagIdx = idx[myFlagCell];
      st.pieces.forEach(function (p) {
        if (!live[p.id] || p.side !== mySeat) return;
        if (p.kind === 'dilei' || p.kind === 'junqi' || p.kind === 'gongbing') return;
        const cell = board.cells[idx[p.cell]];
        // 在底线（seat0 行6 / seat1 行1）且邻格无空格出口 → 围困风险
        const bottomRow = mySeat === 0 ? 6 : 1;
        if (cell.row === bottomRow) {
          const pi = idx[p.cell];
          let openNeighbors = 0;
          board.adj[pi].forEach(function (e) {
            const occ = st.occ[e.to];
            if (!occ) openNeighbors++;
          });
          if (openNeighbors === 0) score -= 18;        // 完全围死
          else if (openNeighbors === 1) score -= 8;    // 单出口（险）
        }
      });
    }
    // 8) 大子存量溢价（v1.0.4 诊断 g5「等价交换陷阱」：师换炸+连账面微赚、
    //    实则用不可再生的稀缺子力换了对手消耗品）：司令/军长/师长/炸弹按
    //    存活数给非线性溢价，对称作用于双方——师换师等对称交换不变，
    //    非对称交换（大子换炸+小子）显性亏损，深搜视界内自动否决
    let mySL = 0, myJZ = 0, mySZ = 0, myZD = 0, enSL = 0, enJZ = 0, enSZ = 0, enZD = 0;
    st.pieces.forEach(function (p) {
      if (!live[p.id]) return;
      const mine2 = p.side === mySeat;
      const en = !mine2 && isEnemy(p.side);
      if (!mine2 && !en) return;
      if (p.kind === 'siling') { if (mine2) mySL++; else enSL++; }
      else if (p.kind === 'junzhang') { if (mine2) myJZ++; else enJZ++; }
      else if (p.kind === 'shizhang') { if (mine2) mySZ++; else enSZ++; }
      else if (p.kind === 'zhadan') { if (mine2) myZD++; else enZD++; }
    });
    score += mySL * 45 + myJZ * 28 + (mySZ >= 2 ? mySZ * 14 : mySZ * 22) + (myZD >= 2 ? myZD * 10 : myZD * 16);
    score -= enSL * 45 + enJZ * 28 + (enSZ >= 2 ? enSZ * 14 : enSZ * 22) + (enZD >= 2 ? enZD * 10 : enZD * 16);
    // 7) 僵局压力（v1.0.4 反无吃子判和）：noCapture 越接近判和线，局面分越低。
    //    makeMove 模拟会在深搜树内推进 noCapture——「制造接触/推进」的着法在树内
    //    后续节点自然摆脱压力，获得相对差值优势；停火空转的候选则持续累积压力。
    //    量级：接近判和线时 ~90（一个师）——中后期宁可适度冒险换子也不停火。
    const drawLimit = (st.sw && st.sw.drawNoCaptureMoves > 0) ? st.sw.drawNoCaptureMoves : 0;
    if (drawLimit > 0) {
      const nc = (st._belief && st._belief.obs && st._belief.obs.noCapture) || 0;
      if (nc > 0) {
        const t = Math.min(nc / drawLimit, 1);
        score -= t * t * 90;
      }
    }
    // 9) 必胜秘籍策略增强（v1.0.6 据《四国军棋必胜秘籍》但年华著）
    //    a. 过滤理论：敌子吃子大小→推断军衔→炸子决策优化
    //       吃36以下不炸（低概率大子）；吃38以上高概率大子→炸值回票价
    //    b. 追逼奖励：僵局中主动追逼敌小子→迫使应对→暴露部署
    //    c. 先攻先胜：开局前3步主动进攻→节奏优势
    //    d. 兑子信息收益：换子获得的“信息价值”补偿子力损失
    const nc2 = (st._belief && st._belief.obs && st._belief.obs.noCapture) || 0;
    if (st._belief && st._belief.obs) {
      const obs = st._belief.obs;
      // a. 过滤理论：评估敌方未知子的“炸子期望价值”
      //    敌子吃过我方子越大→越可能是大子→炸子期望收益越高
      st.pieces.forEach(function (p) {
        if (!live[p.id] || isEnemy(p.side) === false) return;
        if (p.kind) return; // 已知子不需推断
        // 未知敌子：检查其历史吃子记录（通过 belief）
        // 简化：用 expectedScore 折算，额外加“炸子威慑”项
        // 炸子威慑：敌未知子距我大子≤2时，我方炸子可用性提升
      });
      // b. 追逼奖励：僵局中推进小子制造接触
      if (drawLimit > 0 && nc2 > drawLimit * 0.3) {
        // 中后期僵局：我方小子推进接触敌小子→追逼奖励
        st.pieces.forEach(function (p) {
          if (!live[p.id] || p.side !== mySeat) return;
          if (p.kind !== 'paizhang' && p.kind !== 'lianzhang' && p.kind !== 'gongbing') return;
          // 小子距敌小子≤2→追逼接触奖励
          let nearEnemySmall = false;
          st.pieces.forEach(function (e) {
            if (!live[e.id] || !isEnemy(e.side)) return;
            if (e.kind === 'paizhang' || e.kind === 'lianzhang' || e.kind === 'gongbing') {
              const d = dist['d' + (myFlagCell || p.cell)];
              if (d && d[idx[p.cell]] <= 3) nearEnemySmall = true;
            }
          });
          if (nearEnemySmall) score += 1.5; // 追逼接触微奖（轻权重防过度保守）
        });
      }
      // c. 先攻先胜：开局前3步主动推进奖励
      if (obs.moveNo <= 6) {
        st.pieces.forEach(function (p) {
          if (!live[p.id] || p.side !== mySeat) return;
          if (p.kind === 'dilei' || p.kind === 'junqi') return;
          const v = C.EVAL_SCORE[p.kind] || 0;
          if (v >= 30) {
          // 大子开局推进→先攻优势
          let best = 999;
          if (enemyFlagCell) {
            const df2 = dist['d' + enemyFlagCell];
            best = Math.min(best, df2[idx[p.cell]]);
          }
          if (best <= 8) score += (8 - best) * 0.4; // 开局推进微奖（轻权重）
          }
        });
      }
      // d. 兑子信息收益：换子后敌子变已知→信息价值补偿
      //    （在搜索层由 negamax 自然体现，此处加评估侧提示）
      //    兑子后我方损失子力但获得信息→评估中已含物质差
      //    额外项：兑子后我方剩余子力“安全度”提升（敌已知子减少不确定性）
    }
    return score;
  }

  const NS = { evaluate: evaluate, distances: distances, myHq: myHq, enemyHq: enemyHq, FLAG_TERM: FLAG_TERM, worldEval: worldEval };
  global.JQ = global.JQ || {};
  global.JQ.AIEval = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== ai/tactics.js ===== */
/* ============================================================
 * 烽火军棋 —— 战术模板层（文档 9.5 表10）
 * 不经搜索也能显出棋感：对候选走法叠加模板加成。
 * 挖雷 / 探路 / 护旗 / 封锁（含工兵堵直角弯）/ 诱敌 / 炸弹伏击 / 三打一
 * ============================================================ */
(function (global) {
  'use strict';
  const Load = (typeof require !== 'undefined') ? { C: require('../core/const.js'), Eval: require('./evaluate.js') } :
    { C: global.JQ.C, Eval: global.JQ.AIEval };
  const C = Load.C, E = Load.Eval;

  /* 返回 bonus(move, view) 的模板数组；全部基于观察视图 */
  const TEMPLATES = {

    /* 挖雷：敌后两行疑似地雷阻挡通往军旗的路径，且我方有工兵 */
    digMine: {
      fit: function (view) {
        // 疑似雷：敌方第5/6行（相对其坐席）、从未动过且未知军衔的兵站子
        const suspects = [];
        view.obs.pieces.forEach(p => {
          if (!p.alive || p.mine || p.side === view.mySeat) return;
          if (view.isAllySeat(p.side)) return;
          if (p.kind) return;
          const cell = view.board.cells[view.board.idx[p.cell]];
          if (cell.owner !== p.side) return;                           // 必须在其本方阵地后两行
          const depth = 7 - cell.row;                                  // 转换为距敌锋线深度（row5/6 → 2/1）
          if (depth < 1) return;
          if (!p.hasMoved && cell.type === C.CELL.STATION) suspects.push(p);
        });
        const hasGB = view.obs.pieces.some(p => p.alive && p.mine && p.kind === 'gongbing');
        return { on: hasGB && suspects.length > 0, suspects: suspects, view: view };
      },
      bonus: function (ctx, move, piece) {
        if (!ctx.on || piece.kind !== 'gongbing' || move.capture) return 0;
        // 工兵接近疑似雷：步距缩减即可得分
        const view = ctx.view, dists = E.distances(view.board);
        const from = view.board.idx[move.from], to = view.board.idx[move.to];
        let fromD = 999, toD = 999;
        ctx.suspects.forEach(s => {
          const si = view.board.idx[s.cell];
          let sf = 999, st = 999;
          Object.keys(dists).forEach(k => {
            sf = Math.min(sf, dists[k][si] + Math.abs(dists[k][from] - dists[k][si]));
            st = Math.min(st, dists[k][si] + Math.abs(dists[k][to] - dists[k][si]));
          });
          fromD = Math.min(fromD, sf); toD = Math.min(toD, st);
        });
        return toD < fromD ? +16 : 0;
      }
    },

    /* 探路：敌子军衔不确定度高，用排长/连长先撞
     * v1.1.8 P1：固定 +18 → 动态信息价值（负期望不鼓励送子） */
    probe: {
      fit: function (view) {
        const hasExpendable = view.obs.pieces.some(p => p.alive && p.mine && (p.kind === 'paizhang' || p.kind === 'lianzhang'));
        return { on: hasExpendable, view: view };
      },
      bonus: function (ctx, move, piece) {
        if (!ctx.on || !move.capture) return 0;
        if (move.capture.kind) return 0;                 // 已知子无需探
        if (piece.kind === 'siling' || piece.kind === 'junzhang') return -25;    // 大子避开未知
        if (piece.kind === 'gongbing') return +6;
        // v1.1.8 动态信息价值：只有战斗期望为正或信息价值明确时才给探路奖
        const view = ctx.view;
        let bonus = 0;
        try {
          const odds = view.battleOdds(piece.kind, move.capture);
          const ev = odds ? odds.evGain : 0;
          const winRate = odds ? odds.win : 0.5;
          // 战斗期望为负 → 不鼓励送子（负期望试探压不过风险）
          if (ev >= 0) {
            // 信息价值：结果会改变后续分布才给（未知子 + 无法直接确认时）
            bonus = Math.min(10, 4 + ev * 0.5);   // 期望正 → 基础信息奖 + 期望加成
          } else {
            // 负期望：仅当信息价值高（同尽/揭示能确认军衔）且损失可承受时给小额
            const mutualRate = odds ? odds.mutual : 0;
            const infoValue = (mutualRate > 0.15 || winRate > 0.35) ? 3 : 0;
            const loss = C.EVAL_SCORE[piece.kind] || 18;
            // 损失大（工兵/继承子/仅剩小子）→ 不给探路奖
            if (loss <= 24) bonus = infoValue;
          }
        } catch (e) { bonus = 4; }
        // 最后一枚工兵/继承子不主动撞未知大子
        if (piece.kind === 'gongbing') bonus = Math.min(bonus, 3);
        return bonus;
      }
    },

    /* 护旗：敌子两回合内可抵我方旗营 → 调子回防 */
    guardFlag: {
      fit: function (view) {
        const hqs = E.myHq(view.board, view.mySeat);
        const dists = E.distances(view.board);
        let danger = false, camps = [];
        hqs.forEach(h => {
          const d = dists['d' + h];
          view.obs.pieces.forEach(p => {
            if (!p.alive || p.mine || p.side === view.mySeat) return;
            if (view.isAllySeat(p.side)) return;
            if (d[view.board.idx[p.cell]] <= 3) danger = true;
          });
          // 旗营：大本营正上方的行营
          camps = camps.concat(view.board.cells.filter(c2 =>
            c2.owner === view.mySeat && c2.type === C.CELL.CAMP && dists['d' + h][view.board.idx[c2.id]] <= 1).map(c2 => c2.id));
        });
        return { on: danger, camps: camps, dists: dists, hqs: hqs };
      },
      bonus: function (ctx, move, piece) {
        if (!ctx.on) return 0;
        if (ctx.camps.indexOf(move.to) >= 0) return +22 * (C.EVAL_SCORE[piece.kind] >= 40 ? 1.4 : 1);
        // 后撤靠近己方大本营
        const from = cellDist(ctx, move.from), to = cellDistOf(ctx, move.to);
        if (from !== null && to !== null && to < from) return +8;
        return 0;
      }
    },

    /* 封锁：敌方铁路枢纽畅通 → 卡拐点；用工兵堵截敌工兵的直角弯 */
    blockade: {
      fit: function (view) {
        const hubs = view.board.cells.filter(c =>
          (c.type === C.CELL.XING || c.type === C.CELL.ZHONG || c.type === C.CELL.BIAN ||
            (c.row === 1 && (c.col === 1 || c.col === 5))) &&
          !view.occ[view.board.idx[c.id]]);
        return { on: hubs.length > 0, hubs: hubs.map(c => c.id) };
      },
      bonus: function (ctx, move, piece) {
        if (!ctx.on) return 0;
        if (ctx.hubs.indexOf(move.to) >= 0) {
          // 工兵卡直角弯价值最高（堵死敌工兵机动）
          return piece.kind === 'gongbing' ? +26 : +12;
        }
        return 0;
      }
    },

    /* 诱敌：敌方疑似大子紧邻我方弱子且中间隔行营 → 保持可被吃的姿态 */
    bait: {
      fit: function (view) {
        return { on: view.obs.pieces.some(p => p.alive && p.mine && C.EVAL_SCORE[p.kind] <= 24) };
      },
      bonus: function (ctx, move, piece, moveList) {
        if (!ctx.on) return 0;
        if (C.EVAL_SCORE[piece.kind] > 24) return 0;
        // 弱子本来就要送：若其当前位邻接敌疑似大子，不动它反而是诱惑（留在原地＝不选走法）
        // 对走法本身：弱子逃向后方 → 轻惩罚（诱饵价值）
        const view = ctx.view;
        const adjEnemy = anyAdjacentEnemy(view, move.from);
        if (adjEnemy && isRetreatish(view, move)) return -10;
        return 0;
      }
    },

    /* 炸弹伏击：敌司令活跃（已知且常动）→ 炸弹两回合内贴近 */
    bombAmbush: {
      fit: function (view) {
        const cmd = view.obs.pieces.find(p => p.alive && !p.mine && p.kind === 'siling' &&
          p.side !== view.mySeat && !view.isAllySeat(p.side));
        const bomb = view.obs.pieces.find(p => p.alive && p.mine && p.kind === 'zhadan');
        return { on: !!(cmd && bomb), cmd: cmd, bomb: bomb };
      },
      bonus: function (ctx, move, piece) {
        if (!ctx.on || !ctx.cmd) return 0;
        if (piece.kind !== 'zhadan') return 0;
        const view = ctx.view, d = E.distances(view.board);
        // 找敌司令最近的大本营距离源
        const dHere = closestDist(view, d, ctx.cmd.cell);
        const dTo = closestDist(view, d, move.from, move.to);
        if (dTo < dHere) return +20;   // 炸弹逼近司令
        return 0;
      }
    },

    /* 三打一（四国）：与同盟同时威胁同一敌方阵营 */
    gangUp: {
      fit: function (view) {
        if (!view.is4p || view.fourMode === 'chaos') return { on: false };
        const ally = (view.mySeat + 2) % 4;
        const allies = view.obs.pieces.filter(p => p.alive && p.side === ally);
        return { on: allies.length > 3, ally: ally, allies: allies };
      },
      bonus: function (ctx, move, piece) {
        if (!ctx.on) return 0;
        const view = ctx.view;
        const cell = targetCell(view, move.to);
        if (!cell || cell.owner < 0 || cell.owner === view.mySeat || cell.owner === ctx.ally) return 0;
        // 同盟子在敌阵营附近 → 联合施压加分
        const near = ctx.allies.some(a => {
          const c = view.board.cells[view.board.idx[a.cell]];
          return c.owner === cell.owner;
        });
        return near ? +16 : 0;
      }
    }
  };

  /* ---------- 工具 ---------- */
  function targetCell(view, cellId) { return view.board.cells[view.board.idx[cellId]]; }
  function anyAdjacentEnemy(view, cellId) {
    const i = view.board.idx[cellId];
    return view.board.adj[i].some(e => {
      const p = view.occ[e.to];
      return p && !p.mine && p.side !== view.mySeat && !view.isAllySeat(p.side);
    });
  }
  function isRetreatish(view, move) {
    const from = targetCell(view, move.from), to = targetCell(view, move.to);
    return (from.row > 0 && to.row > 0) && (to.row < from.row);
  }
  function closestDist(view, dists, cellId, altCellId) {
    let best = 999;
    Object.keys(dists).forEach(k => {
      best = Math.min(best, dists[k][view.board.idx[cellId]]);
      if (altCellId && dists[k][view.board.idx[altCellId]] !== undefined) best = Math.min(best, dists[k][view.board.idx[altCellId]]);
    });
    return best;
  }

  /* 汇总：对每个候选走法叠加全部可拟合模板的加成 */
  function tacticsBonus(view) {
    const ctxes = {};
    Object.keys(TEMPLATES).forEach(name => {
      const t = TEMPLATES[name];
      let ctx;
      try { ctx = t.fit(view); ctx.view = view; } catch (e) { ctx = { on: false }; }
      ctxes[name] = ctx;
    });
    return function (move, piece) {
      let b = 0;
      Object.keys(TEMPLATES).forEach(name => {
        try { b += TEMPLATES[name].bonus(ctxes[name], move, piece) || 0; } catch (e) { }
      });
      return b;
    };
  }

  const NS = { tacticsBonus: tacticsBonus, TEMPLATES: TEMPLATES };
  global.JQ = global.JQ || {};
  global.JQ.AITactics = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== ai/alphabeta.js ===== */
/* ============================================================
 * 烽火军棋 —— 明棋 alpha-beta 搜索器（v1.0.4）
 * 规划书 §3.2 路线落地：negamax 迭代加深 + Zobrist 置换表 +
 * 走法排序（TT/吃子/杀手/历史）+ 静态搜索 + 硬时限。
 * 两人明棋专用（revealLevel>=3）；暗棋/四国仍走确定化采样架构。
 *
 * 架构对齐产品（防污染纪律）：
 * - 棋盘几何/规则完全取自产品 board（照片规则），走法语义 ≡ Rules
 * - 评估函数为本产品自研（物质 + 大子存量溢价 + 旗推进 + 敌渗透 +
 *   敌大子压进 + 行营 + 工筋 + 僵局压力），不引用任何外部引擎数值
 * ============================================================ */
(function (global) {
  'use strict';
  const Load = (typeof require !== 'undefined') ? { C: require('../core/const.js'), Rules: require('../core/rules.js') } : { C: global.JQ.C, Rules: global.JQ.Rules };
  const C = Load.C, Rules = Load.Rules;

  /* ---------- 产品 kind ↔ 搜索编码（1..12，蓝+12） ---------- */
  const CODE = { siling: 1, junzhang: 2, shizhang: 3, lvzhang: 4, tuanzhang: 5, yingzhang: 6, lianzhang: 7, paizhang: 8, gongbing: 9, zhadan: 10, dilei: 11, junqi: 12 };
  const CODE2KIND = {};
  Object.keys(CODE).forEach(function (k) { CODE2KIND[CODE[k]] = k; });
  /* 编码 → 子力分（产品 EVAL_SCORE，旗=0 由 MATE 处理） */
  const CODE2VAL = new Int32Array(13);
  Object.keys(CODE).forEach(function (k) { CODE2VAL[CODE[k]] = C.EVAL_SCORE[k] || 0; });
  /* 编码 → 军衔 rank（普通吃子比较，炸/雷/旗特殊） */
  const CODE2RANK = new Int32Array(13);
  Object.keys(CODE).forEach(function (k) { CODE2RANK[CODE[k]] = (C.PIECE_MAP[k] && C.PIECE_MAP[k].rank) || 0; });

  const MATE = 10000;
  const TT_BITS = 18, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;

  /* ---------- 每局一次的快速结构（两人棋盘） ---------- */
  let fast = null, fastKey = '';
  function buildFast(board) {
    const key = '2p|' + board.N;
    if (fast && fastKey === key) return fast;
    const N = board.N;
    const isCamp = new Uint8Array(N), isHq = new Uint8Array(N);
    const owner = new Int8Array(N);
    for (let i = 0; i < N; i++) {
      const c = board.cells[i];
      owner[i] = c.owner;
      if (c.type === C.CELL.CAMP) isCamp[i] = 1;
      else if (c.type === C.CELL.HQ) isHq[i] = 1;
    }
    const isRail = new Uint8Array(N);
    for (let i = 0; i < N; i++) isRail[i] = board.railAdj[i].length > 0 ? 1 : 0;
    /* 单步邻接（含公路/铁路单步/行营斜线/跨界桥） */
    const adjA = [];
    for (let i = 0; i < N; i++) {
      const a = board.adj[i], arr = new Int32Array(a.length), b = new Int32Array(a.length);
      for (let k = 0; k < a.length; k++) { arr[k] = a[k].to; b[k] = a[k].kind === 'rail' ? 1 : 0; }
      adjA.push({ to: arr, rail: b });
    }
    const railAdj = [];
    for (let i = 0; i < N; i++) railAdj.push(new Int32Array(board.railAdj[i]));
    /* 非工兵铁路射线：从格 i 沿「连续直行(str)」的格序列（静态，与棋子位置无关）
     * 延伸语义同 Rules.legalTargets 的 dfs：穿拐点需 turns[cur].get(prev,curNext)==='str'，
     * 拐点表缺项视为 rt（直角，非工兵不可过） */
    const rays = [];
    for (let i = 0; i < N; i++) {
      const list = [];
      if (isRail[i]) {
        const nb0 = board.railAdj[i];
        for (let z = 0; z < nb0.length; z++) {
          const j = nb0[z];
          const ray = [i, j];
          let prev = i, cur = j;
          for (let guard = 0; guard < 24; guard++) {
            const tmap = board.turns[cur];
            let next = -1;
            const nb = board.railAdj[cur];
            for (let q = 0; q < nb.length; q++) {
              const k = nb[q];
              if (k === prev) continue;
              /* 拐点语义同 Rules.legalTargets：无表=直通格(str)；有表缺项=rt；
               * 有表有项按表值。写反会让锋线横线直行全断（ab-test 实测教训） */
              let cls = 'str';
              if (tmap) {
                const v = tmap.get(prev + ',' + k);
                cls = (v === undefined) ? 'rt' : v;
              }
              if (cls === 'str') { next = k; break; }
            }
            if (next < 0) break;
            ray.push(next); prev = cur; cur = next;
          }
          if (ray.length >= 3) list.push(new Int32Array(ray));
        }
      }
      rays.push(list);
    }
    /* Zobrist：piece[格][编码 1..24] × 2 字 + 行棋方（固定种子 PRNG：对局跨进程可复现） */
    let zs = 0x9E3779B9;
    const zrand = function () {
      zs ^= zs << 13; zs ^= zs >>> 17; zs ^= zs << 5;
      return (zs >>> 0) / 0x100000000 * 0x100000000 >>> 0;
    };
    const zph = [], zpl = [];
    for (let i = 0; i < N; i++) {
      zph.push(new Uint32Array(25)); zpl.push(new Uint32Array(25));
      for (let c = 1; c <= 24; c++) { zph[i][c] = zrand(); zpl[i][c] = zrand(); }
    }
    const zth = zrand(), ztl = zrand();
    fast = {
      N: N, board: board, isCamp: isCamp, isHq: isHq, owner: owner,
      isRail: isRail, adjA: adjA, railAdj: railAdj, rays: rays,
      zph: zph, zpl: zpl, zth: zth, ztl: ztl,
      /* 距旗 BFS 表缓存（旗格不变则地形距离不变；旗亡即 MATE，无需更新） */
      distCache: {}
    };
    fastKey = key;
    return fast;
  }

  /* 距某旗格的公路 BFS 距离（缓存） */
  function distTo(F, flagIdx) {
    if (flagIdx < 0) return null;
    const key = String(flagIdx);
    if (F.distCache[key]) return F.distCache[key];
    const d = new Int16Array(F.N).fill(-1);
    const q = [flagIdx]; d[flagIdx] = 0;
    let head = 0;
    while (head < q.length) {
      const cur = q[head++];
      const a = F.adjA[cur].to;
      for (let k = 0; k < a.length; k++) {
        const nx = a[k];
        if (d[nx] < 0) { d[nx] = d[cur] + 1; q.push(nx); }
      }
    }
    F.distCache[key] = d;
    return d;
  }

  /* ---------- 局面状态 ---------- */
  function Position(F, sw) {
    this.F = F; this.sw = sw;
    this.N = F.N;
    this.cells = new Int8Array(F.N);
    this.turn = 0;                 // 0 红 / 1 蓝
    this.noCapture = 0;
    this.mines = [0, 0];           // 各方地雷存量（扛旗前置）
    this.flagIdx = [-1, -1];
    this.moveNo = 0;
    this.hh = 0, this.hl = 0;      // Zobrist
    this.undoStack = [];
  }
  const colorOf = c => (c === 0) ? -1 : (c <= 12 ? 0 : 1);
  const baseOf = c => (c <= 12) ? c : c - 12;

  /* 战斗真值（明棋全知；行营/大本营限制已在生成端处理） */
  function battleOut(atk, def, engineerAction, onlyGongbingCarryFlag) {
    const a = baseOf(atk), d = baseOf(def);
    // 返回 [atkDies, defDies, flag]
    if (a === 10 || d === 10) return [1, 1, 0];                 // 炸弹参战同归
    if (d === 11) return (a === 9 || engineerAction) ? [0, 1, 0] : [1, 0, 0]; // 雷：工兵/继承子排，其余亡
    if (d === 12) {
      const canCarry = a === 9 || engineerAction || !onlyGongbingCarryFlag;
      return canCarry ? [0, 1, 1] : [1, 0, 0];                  // 无资格碰旗阵亡
    }
    const ra = CODE2RANK[a], rd = CODE2RANK[d];
    if (ra > rd) return [0, 1, 0];
    if (ra < rd) return [1, 0, 0];
    return [1, 1, 0];                                            // 同级同归
  }

  Position.prototype.setPiece = function (i, code) {
    this.cells[i] = code;
    if (baseOf(code) === 11) this.mines[colorOf(code)]++;
    if (baseOf(code) === 12) this.flagIdx[colorOf(code)] = i;
  };

  // 工兵全灭后，当前最低常规军衔用最大编码表示（排长=8，依次到司令=1）。
  // 继承的是排雷/扛旗资格，不继承工兵铁路任意转弯。
  Position.prototype.inheritorCode = function (side) {
    if (this.sw.engineerInheritance === false) return 0;
    let hasGongbing = false, maxRegularCode = 0;
    for (let i = 0; i < this.N; i++) {
      const c = this.cells[i];
      if (c === 0 || colorOf(c) !== side) continue;
      const b = baseOf(c);
      if (b === 9) hasGongbing = true;
      else if (b >= 1 && b <= 8 && b > maxRegularCode) maxRegularCode = b;
    }
    return (!hasGongbing && maxRegularCode > 0) ? maxRegularCode : 0;
  };

  Position.prototype.make = function (m) {
    const F = this.F, sw = this.sw;
    const from = (m / this.N) | 0, to = m % this.N;
    const atk = this.cells[from], def = this.cells[to];
    const u = { m: m, atk: atk, def: def, nc: this.noCapture, hh: this.hh, hl: this.hl };
    this.undoStack.push(u);
    let atkD = 0, defD = 0, flag = 0;
    if (def !== 0) {
      const atkBase = baseOf(atk);
      const engineerAction = atkBase === 9 || this.inheritorCode(colorOf(atk)) === atkBase;
      const r = battleOut(atk, def, engineerAction, sw.onlyGongbingCarryFlag);
      atkD = r[0]; defD = r[1]; flag = r[2];
      // hash：移除 def
      this.hh ^= F.zph[to][def]; this.hl ^= F.zpl[to][def];
      if (baseOf(def) === 11) this.mines[colorOf(def)]--;
    }
    this.cells[from] = 0;
    this.hh ^= F.zph[from][atk]; this.hl ^= F.zpl[from][atk];
    if (atkD) { this.cells[to] = defD ? 0 : def; }
    else { this.cells[to] = atk; }
    if (!atkD) { this.hh ^= F.zph[to][this.cells[to]]; this.hl ^= F.zpl[to][this.cells[to]]; }
    this.noCapture = (def !== 0) ? 0 : this.noCapture + 1;
    this.turn ^= 1;
    this.hh ^= F.zth; this.hl ^= F.ztl;
    u.flag = flag;
    return flag;
  };

  Position.prototype.unmake = function () {
    const u = this.undoStack.pop();
    const F = this.F;
    const m = u.m, from = (m / this.N) | 0, to = m % this.N;
    this.cells[from] = u.atk;
    this.cells[to] = u.def;
    if (u.def !== 0 && baseOf(u.def) === 11) this.mines[colorOf(u.def)]++;
    this.noCapture = u.nc; this.hh = u.hh; this.hl = u.hl;
    this.turn ^= 1;
  };

  /* ---------- 走法生成（两位数组复用，热路径零分配尽力） ---------- */
  Position.prototype.genMoves = function (out) {
    const F = this.F, sw = this.sw, N = this.N;
    const me = this.turn, enemy = me ^ 1;
    const cells = this.cells;
    const list = out || [];
    const inheritCode = this.inheritorCode(me);
    const push = (f, t) => { list.push(f * N + t); };
    for (let i = 0; i < N; i++) {
      const c = cells[i];
      if (c === 0 || colorOf(c) !== me) continue;
      const code = baseOf(c);
      if (code === 11 || code === 12) continue;
      if (F.isHq[i]) continue;
      const isGB = code === 9;
      const hasDuty = isGB || code === inheritCode;
      const adj = F.adjA[i].to;
      for (let k = 0; k < adj.length; k++) {
        const j = adj[k], t = cells[j];
        if (t === 0) { push(i, j); continue; }
        if (colorOf(t) === me) continue;
        if (F.isCamp[j]) continue;
        if (F.isHq[j] && !sw.hqCapturable) continue;
        if (baseOf(t) === 12) {
          const canCarry = hasDuty || !sw.onlyGongbingCarryFlag;
          if (canCarry && sw.flagNeedMinesCleared && this.mines[enemy] > 0) continue;
          if (!canCarry) continue;      // 无资格碰旗=阵亡，搜索中永劣，不生成
        }
        push(i, j);
      }
      if (F.isRail[i]) {
        if (isGB && sw.gongbingRailTurn) {
          // 工兵：铁路网 BFS（开关开：拐点 rt/str 全可过；走法起点恒为 i）
          this._gbVisit = this._gbVisit || new Int32Array(N);
          this._gbVer = (this._gbVer || 0) + 1;
          const vis = this._gbVisit, ver = this._gbVer;
          const q = [i]; vis[i] = ver; let head = 0;
          while (head < q.length) {
            const cur = q[head++];
            const nb = F.railAdj[cur];
            for (let k = 0; k < nb.length; k++) {
              const j = nb[k];
              if (vis[j] === ver) continue;
              vis[j] = ver;
              const t = cells[j];
              if (t === 0) { if (j !== i) push(i, j); q.push(j); }
              else if (colorOf(t) === enemy && !F.isCamp[j] && !(F.isHq[j] && !sw.hqCapturable)) {
                if (baseOf(t) === 12) {
                  const canCarry = hasDuty || !sw.onlyGongbingCarryFlag;
                  if (canCarry && !(sw.flagNeedMinesCleared && this.mines[enemy] > 0)) push(i, j);
                } else push(i, j);
              }
            }
          }
        } else {
          const rl = F.rays[i];
          for (let r = 0; r < rl.length; r++) {
            const ray = rl[r];
            for (let s = 1; s < ray.length; s++) {
              const j = ray[s], t = cells[j];
              if (t === 0) { push(i, j); continue; }
              if (colorOf(t) === enemy && !F.isCamp[j] && !(F.isHq[j] && !sw.hqCapturable)) {
                if (baseOf(t) === 12) {
                  const canCarry = hasDuty || !sw.onlyGongbingCarryFlag;
                  if (canCarry && sw.flagNeedMinesCleared && this.mines[enemy] > 0) break;
                  if (!canCarry) break;
                }
                push(i, j);
              }
              break;   // 阻挡
            }
          }
        }
      }
    }
    return list;
  };

  /* ---------- 评估（行棋方视角） ---------- */
  Position.prototype.evaluate = function (style) {
    const F = this.F, N = this.N, cells = this.cells;
    const me = this.turn, enemy = me ^ 1;
    const myFlag = this.flagIdx[me], enFlag = this.flagIdx[enemy];
    const dMyFlag = distTo(F, myFlag), dEnFlag = distTo(F, enFlag);
    const enemyMines = this.mines[enemy];
    const stall = 1 + Math.min(this.noCapture, 80) / 50;
    let myMat = 0, enMat = 0;
    let mySL = 0, myJZ = 0, mySZ = 0, myZD = 0, myGB = 0, myMov = 0, myMaxRegularCode = 0;
    let enSL = 0, enJZ = 0, enSZ = 0, enZD = 0;
    for (let i = 0; i < N; i++) {
      const c = cells[i];
      if (c === 0) continue;
      const code = baseOf(c);
      const v = CODE2VAL[code];
      if (colorOf(c) === me) {
        myMat += v;
        if (code === 1) mySL++;
        else if (code === 2) myJZ++;
        else if (code === 3) mySZ++;
        else if (code === 10) myZD++;
        else if (code === 9) myGB++;
        if (code >= 1 && code <= 8 && code > myMaxRegularCode) myMaxRegularCode = code;
        if (code !== 11 && code !== 12) myMov++;
        /* 我方推进（距敌旗；口径同 worldEval：胜负在扛旗，高权重） */
        if (dEnFlag && code !== 11 && code !== 12) {
          const d = dEnFlag[i];
          if (d >= 0 && d <= 14) {
            let w;
            if (code === 9) w = 2.4;
            else if (enemyMines === 0 || !this.sw.flagNeedMinesCleared) w = 3.5;
            else if (myGB === 0 && code === myMaxRegularCode && this.sw.engineerInheritance !== false) w = 1.7;
            else w = 0.8;
            myMat += (14 - d) * w * stall;
          }
        }
        if (F.isCamp[i] && F.owner[i] !== me) myMat += 6;
      } else {
        enMat += v;
        if (code === 1) enSL++;
        else if (code === 2) enJZ++;
        else if (code === 3) enSZ++;
        else if (code === 10) enZD++;
        /* 敌工兵渗透 */
        if (code === 9 && dMyFlag) {
          if (F.owner[i] === me) enMat += 15;
          const d = dMyFlag[i];
          if (d >= 0 && d <= 14) enMat += (14 - d) * 2.6;
        }
        /* 敌大子压进 */
        if ((code === 1 || code === 2 || code === 3 || code === 10) && dMyFlag) {
          const d = dMyFlag[i];
          if (d >= 0 && d <= 12) enMat += (12 - d) * 1.5;
        }
      }
    }
    let score = myMat - enMat;
    /* 大子存量溢价（诊断 g5：非对称交换显性亏损） */
    score += mySL * 45 + myJZ * 28 + (mySZ >= 2 ? mySZ * 14 : mySZ * 22) + (myZD >= 2 ? myZD * 10 : myZD * 16);
    score -= enSL * 45 + enJZ * 28 + (enSZ >= 2 ? enSZ * 14 : enSZ * 22) + (enZD >= 2 ? enZD * 10 : enZD * 16);
    /* 排雷职能：有工兵时保护工兵；工兵全灭后最低常规子继承，不再按无解重罚 */
    if (enemyMines > 0 && this.sw.flagNeedMinesCleared) {
      if (myGB > 0) {
        if (myGB === 1) score -= 18;
        else if (myGB === 2) score -= 8;
      } else if (myMaxRegularCode > 0 && this.sw.engineerInheritance !== false) {
        score -= 6;
      } else {
        score -= 55;
      }
    }
    /* 可动子保底 */
    if (myMov <= 6) score -= (7 - myMov) * 22;
    /* 僵局压力 */
    const drawLimit = this.sw.drawNoCaptureMoves > 0 ? this.sw.drawNoCaptureMoves : 0;
    if (drawLimit > 0 && this.noCapture > 0) {
      const t = Math.min(this.noCapture / drawLimit, 1);
      score -= t * t * 90;
    }
    return score;
  };

  /* ---------- 置换表 ---------- */
  let ttKeyH = new Uint32Array(TT_SIZE), ttKeyL = new Uint32Array(TT_SIZE);
  let ttData = new Int32Array(TT_SIZE), ttMove = new Int32Array(TT_SIZE), ttFlagArr = new Uint8Array(TT_SIZE);
  let ttUsed = 0, ttEpoch = 0;
  function ttProbe(hh, hl) {
    const i = hl & TT_MASK;
    if (ttKeyH[i] === hh && ttKeyL[i] === hl && ttFlagArr[i] !== 0) return i;
    return -1;
  }
  function ttStore(hh, hl, depth, score, flag, move) {
    const i = hl & TT_MASK;
    if (ttFlagArr[i] === 0 || ttKeyH[i] === hh) { if (ttFlagArr[i] === 0) ttUsed++; }
    else if (depth + 2 < ((ttData[i] >> 2) & 63)) return;   // 浅结果不覆盖深结果
    ttKeyH[i] = hh; ttKeyL[i] = hl; ttData[i] = ((score + MATE) << 9) | (depth << 2) | 1;
    ttMove[i] = move; ttFlagArr[i] = flag;
  }
  /* 置换表老化：新对局清空（防跨对局串局） */
  function ttClear() {
    ttKeyH.fill(0); ttKeyL.fill(0); ttFlagArr.fill(0); ttUsed = 0;
  }

  /* ---------- 搜索 ---------- */
  let nodes = 0, deadline = 0, aborted = false;
  let killers = [], history = null;

  function scoreMove(pos, m, ttBest, ply) {
    if (m === ttBest) return 1e9;
    const N = pos.N, to = m % N, from = (m / N) | 0;
    const t = pos.cells[to];
    if (t !== 0) {
      const d = CODE2VAL[baseOf(t)] || 1;
      return 1e7 + d * 8 - (CODE2VAL[baseOf(pos.cells[from])] || 0);
    }
    const k1 = killers[ply * 2], k2 = killers[ply * 2 + 1];
    if (m === k1) return 1e6 + 1;
    if (m === k2) return 1e6;
    return history ? history[from * N + to] : 0;
  }

  function quiesce(pos, alpha, beta, ply) {
    nodes++;
    if ((nodes & 511) === 0 && Date.now() > deadline) { aborted = true; return alpha; }
    const stand = pos.evaluate();
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    const N = pos.N;
    const caps = [];
    const all = pos.genMoves([]);
    for (let i = 0; i < all.length; i++) {
      if (pos.cells[all[i] % N] !== 0) caps.push(all[i]);
    }
    caps.sort((a, b) => scoreMove(pos, b, -1, ply) - scoreMove(pos, a, -1, ply));
    for (let i = 0; i < caps.length; i++) {
      const m = caps[i];
      const flag = pos.make(m);
      let v;
      if (flag) { pos.unmake(); return MATE - ply; }
      v = -quiesce(pos, -beta, -alpha, ply + 1);
      pos.unmake();
      if (aborted) return alpha;
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }

  function negamax(pos, depth, alpha, beta, ply) {
    nodes++;
    if ((nodes & 255) === 0 && Date.now() > deadline) { aborted = true; return alpha; }
    const idx = ttProbe(pos.hh, pos.hl);
    let ttBest = -1;
    if (idx >= 0) {
      const tdepth = (ttData[idx] >> 2) & 63;
      const tscore = (ttData[idx] >> 9) - MATE;
      ttBest = ttMove[idx];
      if (tdepth >= depth && ply > 0) {
        const fl = ttFlagArr[idx];
        if (fl === 1 || (fl === 2 && tscore >= beta) || (fl === 3 && tscore <= alpha)) return tscore;
      }
    }
    if (depth <= 0) return quiesce(pos, alpha, beta, ply);
    const moves = pos.genMoves([]);
    if (moves.length === 0) return -MATE + ply;      // 无子可动判负
    moves.sort((a, b) => scoreMove(pos, b, ttBest, ply) - scoreMove(pos, a, ttBest, ply));
    const origAlpha = alpha;
    let best = -Infinity, bestMove = -1, legal = 0;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const flag = pos.make(m);
      let v;
      if (flag) { pos.unmake(); v = MATE - ply - 1; }
      else {
        legal++;
        v = -negamax(pos, depth - 1, -beta, -alpha, ply + 1);
        pos.unmake();
      }
      if (aborted) return best > -Infinity ? best : alpha;
      if (v > best) { best = v; bestMove = m; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (pos.cells[m % pos.N] === 0 || true) {      // killer/history 记录（含吃子）
          killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m;
          if (history) history[((m / pos.N) | 0) * pos.N + (m % pos.N)] += depth * depth;
        }
        break;
      }
    }
    if (legal === 0 && bestMove === -1) return -MATE + ply;   // 全 suicide/无合法
    const fl = best <= origAlpha ? 3 : (best >= beta ? 2 : 1);
    ttStore(pos.hh, pos.hl, depth, best, fl, bestMove);
    return best;
  }

  /* ---------- 主入口：solve（生成器接口，与 Search.solve 兼容） ---------- */
  function solve(opts) {
    const obs = opts.obs, board = opts.board, params = opts.params;
    const F = buildFast(board);
    const sw = obs.sw;
    const pos = new Position(F, sw);
    /* 观察投影 → 索引棋盘（明棋：全知，直接用真值结构） */
    obs.pieces.forEach(function (p) {
      if (!p.alive || !p.cell) return;
      const i = board.idx[p.cell];
      const code = CODE[p.kind] || 0;
      if (!code) return;
      pos.setPiece(i, p.side === 0 ? code : code + 12);
    });
    pos.turn = obs.seat;
    pos.noCapture = obs.noCapture || 0;
    pos.moveNo = obs.moveNo || 0;
    /* 初始 hash */
    for (let i = 0; i < F.N; i++) {
      const c = pos.cells[i];
      if (c !== 0) { pos.hh ^= F.zph[i][c]; pos.hl ^= F.zpl[i][c]; }
    }
    if (pos.turn === 1) { pos.hh ^= F.zth; pos.hl ^= F.ztl; }
    ttClear();
    killers = new Int32Array(128 * 2);
    history = new Int32Array(F.N * F.N);
    nodes = 0; aborted = false;
    const budget = params.budgetMs || 900;
    const t0 = Date.now();
    deadline = t0 + budget;
    const maxDepth = params.abMaxDepth || 12;

    const gen = (function* () {
      let bestMove = -1, bestScore = 0, reached = 0;
      const moves0 = pos.genMoves([]);
      if (moves0.length === 0) return null;
      /* 黑名单兼容（产品校验拒绝后拉黑的着法） */
      let rootMoves = moves0;
      if (opts.blacklist && opts.blacklist.length) {
        const blSet = new Set();
        opts.blacklist.forEach(function (x) { blSet.add(x.from + '>' + x.to); });
        rootMoves = moves0.filter(function (m) {
          const f = (m / F.N) | 0, t = m % F.N;
          return !blSet.has(board.cellIds[f] + '>' + board.cellIds[t]);
        });
        if (!rootMoves.length) rootMoves = moves0;
      }
      let rootScores = [];
      for (let d = 1; d <= maxDepth && !aborted; d++) {
        /* 显式根循环：每着 negamax 子树，最佳着直接可得（TT 辅助排序） */
        const idx0 = ttProbe(pos.hh, pos.hl);
        const ttBest0 = idx0 >= 0 ? ttMove[idx0] : -1;
        rootMoves.sort((a, b) => scoreMove(pos, b, ttBest0, 0) - scoreMove(pos, a, ttBest0, 0));
        let alpha = -Infinity, curBest = -1, curScore = -Infinity;
        rootScores = [];
        for (let i = 0; i < rootMoves.length; i++) {
          const m = rootMoves[i];
          const flag = pos.make(m);
          let v;
          if (flag) { pos.unmake(); v = MATE - 1; }
          else { v = -negamax(pos, d - 1, -Infinity, -alpha, 1); pos.unmake(); }
          if (aborted) break;
          rootScores.push({ m: m, v: v });
          if (v > curScore) { curScore = v; curBest = m; }
          if (v > alpha) alpha = v;
        }
        if (aborted) break;                    // 超时：沿用上一层完成结果
        bestMove = curBest; bestScore = curScore; reached = d;
        yield { progress: 0.2 + 0.8 * d / maxDepth, phase: 'ab-d' + d };
        if (Math.abs(curScore) >= MATE - 100) break;   // 已见终局
      }
      if (bestMove < 0 && rootScores.length) bestMove = rootScores[0].m;
      if (bestMove < 0) bestMove = moves0[0];
      /* 档位保真（表9）：失误采样 + 温度——新手/老兵档保留人味，司令档纯棋力 */
      const rng = opts.rng || Math.random;
      const blunder = params.blunder || 0, temp = params.temp || 0;
      if (rootScores.length > 1 && blunder > 0 && rng() < blunder) {
        rootScores.sort((a, b) => b.v - a.v);
        const k = Math.min(params.topK || 3, rootScores.length);
        const topk = rootScores.slice(0, k);
        const mx = topk[0].v;
        const t3 = temp * 3 + 0.5;
        const ws = topk.map(x => Math.exp((x.v - mx) / Math.max(1, Math.abs(mx) * t3)));
        let sum = 0; ws.forEach(w => sum += w);
        let rr = rng() * sum, pick = topk[0].m;
        for (let i = 0; i < topk.length; i++) { rr -= ws[i]; if (rr <= 0) { pick = topk[i].m; break; } }
        bestMove = pick;
      }
      const thinkMs = Date.now() - t0;
      const from = (bestMove / F.N) | 0, to = bestMove % F.N;
      return {
        from: board.cellIds[from], to: board.cellIds[to],
        thinkMs: thinkMs, score: bestScore, depth: reached, nodes: nodes, ab: true
      };
    })();
    return gen;
  }

  const NS = { solve: solve, buildFast: buildFast, Position: Position, battleOut: battleOut, CODE: CODE };
  global.JQ = global.JQ || {};
  global.JQ.AlphaBeta = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== ai/search.js ===== */
/* ============================================================
 * 烽火军棋 —— AI 搜索（v1.0.2 棋力增强版）
 *   新手：评分贪心（深度1）＋高温度采样（保留）
 *   老兵：多重确定化世界 + 敌方威胁应手推演（深度2）
 *   司令：多重确定化世界 + 威胁应手推演（深度2~3，时间自适应），
 *         世界内 alpha-beta 剪枝 + 位置精评（worldEval）
 * 思考过程为生成器：可中断、可分帧，不开后台线程（文档 9.2）。
 * 全部输入为观察视图（防作弊边界）；世界 = 信念采样，非真值。
 * ============================================================ */
(function (global) {
  'use strict';
  const Load = (typeof require !== 'undefined') ? {
    C: require('../core/const.js'), Rules: require('../core/rules.js'),
    View: require('./observe.js').View, Eval: require('./evaluate.js'), Tactics: require('./tactics.js'),
    AlphaBeta: require('./alphabeta.js'), Learn: require('./learn.js')
  } : { C: global.JQ.C, Rules: global.JQ.Rules, View: global.JQ.AIView.View, Eval: global.JQ.AIEval, Tactics: global.JQ.AITactics, AlphaBeta: global.JQ.AlphaBeta, Learn: global.JQ.Learn };
  const C = Load.C, Rules = Load.Rules, View = Load.View, E = Load.Eval, T = Load.Tactics, AB = Load.AlphaBeta, Learn = Load.Learn;
  /* 僵持挑衅档位缩放：新手 1.0（强制出战）、老兵 0.7、司令 0.3（搜索自决） */
  var PROV = 1;

  /* 为搜索构造可变合成状态（我方真值 + 敌方按世界分配） */
  function buildSynth(view, worldAssign) {
    const st = {
      board: view.board, pieces: [], occ: new Array(view.board.N).fill(null),
      pieceById: {}, sw: view.obs.sw, _belief: view, _world: worldAssign || null
    };
    view.obs.pieces.forEach(x => {
      if (!x.alive) return;
      let kind;
      if (x.mine || x.side === view.mySeat) kind = x.kind;
      else if (x.kind) kind = x.kind;
      else if (worldAssign) kind = (worldAssign[x.side] && worldAssign[x.side].assign[x.id]) || 'paizhang';
      else kind = 'unknown';
      const p = { id: x.id, side: x.side, kind: kind, cell: x.cell, alive: true, hasMoved: x.hasMoved, _obs: x };
      st.pieces.push(p); st.pieceById[p.id] = p;
      st.occ[view.board.idx[x.cell]] = p;
    });
    return st;
  }

  /* ---------- 世界内走子（含战斗真解）+ 回溯 ---------- */
  /* 返回 {outcome:'move'|'win'|'lose'|'mutual'|'flag', undo} */
  function makeMove(st, from, to) {
    const fi = st.board.idx[from], ti = st.board.idx[to];
    const p = st.occ[fi];
    if (!p) return null;
    const def = st.occ[ti];
    const isAttack = def && def.side !== p.side && !isAllied(st, p.side, def.side);
    let outcome = 'move';
    if (isAttack) {
      const engineerAction = Rules.hasEngineerRole(st, p);
      const r = Rules.resolveBattle(p.kind, def.kind, st.board.cells[ti].type, st.sw, engineerAction);
      if (r.flagCaptured) outcome = 'flag';
      else if (r.attackerDies && r.defenderDies) outcome = 'mutual';
      else if (r.attackerDies) outcome = 'lose';
      else outcome = 'win';
    }
    const undo = { p: p, from: from, to: to, def: def || null, hadMoved: p.hasMoved };
    // 反僵持（v1.0.4）：模拟推进无吃子计数，使 worldEval 压力项在深搜树内形成候选差值
    const _obs = st._belief && st._belief.obs;
    if (_obs) {
      undo.oldNoCapture = _obs.noCapture || 0;
      _obs.noCapture = (outcome === 'move') ? (_obs.noCapture || 0) + 1 : 0;
    }
    if (outcome === 'win' || outcome === 'flag') {
      st.occ[fi] = null; st.occ[ti] = p;
      p.cell = to; p.hasMoved = true;
      if (def) { def.cell = null; def.alive = false; }
    } else if (outcome === 'mutual') {
      st.occ[fi] = null; st.occ[ti] = null;
      p.cell = null; p.alive = false;
      if (def) { def.cell = null; def.alive = false; }
    } else if (outcome === 'lose') {
      st.occ[fi] = null;
      p.cell = null; p.alive = false;
      // 防守方原地保留
    } else {
      st.occ[fi] = null; st.occ[ti] = p;
      p.cell = to; p.hasMoved = true;
    }
    return { outcome: outcome, undo: undo };
  }

  function unmakeMove(st, u) {
    const p = u.p, def = u.def;
    if (u.oldNoCapture !== undefined && st._belief && st._belief.obs) st._belief.obs.noCapture = u.oldNoCapture;
    p.cell = u.from; p.alive = true;
    p.hasMoved = u.hadMoved;
    const fi = st.board.idx[u.from], ti = st.board.idx[u.to];
    st.occ[fi] = p;
    if (def) {
      def.alive = true;
      st.occ[ti] = def;
      def.cell = u.to;
    } else {
      st.occ[ti] = null;
    }
  }

  function isAllied(st, a, b) {
    if (a === b) return true;
    const belief = st._belief;
    return !!(belief && belief.is4p && typeof belief.isAllySeat === 'function' &&
      belief.isAllySeat(b) && ((a + 2) % 4 === b));
  }

  /* ---------- 敌方威胁应手集合（世界内） ----------
   * 吃我方子 + 前压我旗（每个敌子取距我旗缩短最多的一步）
   * 返回按收益排序的走法列表（上限 cap）；
   * 同时构建 st._threatGains（我方子 id → 被敌攻击的最大收益）供 worldEval 折价 */
  function genThreats(st, view, myFlagCell, cap, leftFn) {
    const board = st.board, idx = board.idx;
    const dist = E.distances(board);
    const dFlag = myFlagCell ? dist['d' + myFlagCell] : null;
    const out = [];
    const mySeat = view.mySeat;
    st._threatGains = {};
    st._dangerZone = {};   // 全部敌子 1 手可达格（含铁路远程）并集：我方大子入域即折价
    st.pieces.forEach(ep => {
      if (!ep.alive || !ep.cell) return;
      if (ep.side === mySeat || isAllied(st, mySeat, ep.side)) return;
      if (ep.kind === 'dilei' || ep.kind === 'junqi') return;
      if (board.cells[idx[ep.cell]].type === C.CELL.HQ) return;   // 冻结
      const ms = Rules.legalTargets(st, ep.id);
      let bestAdvance = null;
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i];
        st._dangerZone[idx[m.to]] = 1;
        const tp = st.occ[idx[m.to]];
        /* 攻击者吃的目标：任何非攻击方棋子（我方与我的四国同盟——敌吃同盟同样是威胁） */
        if (tp && tp.alive && tp.side !== ep.side && !isAllied(st, ep.side, tp.side)) {
          const engineerAction = Rules.hasEngineerRole(st, ep);
          const r = Rules.resolveBattle(ep.kind, tp.kind, board.cells[idx[m.to]].type, st.sw, engineerAction);
          let gain = 0;
          if (r.flagCaptured) gain = E.FLAG_TERM;
          else if (r.defenderDies && !r.attackerDies) gain = (C.EVAL_SCORE[tp.kind] || 0);
          else if (r.defenderDies && r.attackerDies) gain = (C.EVAL_SCORE[tp.kind] || 0) - (C.EVAL_SCORE[ep.kind] || 0);
          else gain = -(C.EVAL_SCORE[ep.kind] || 0);
          // v1.0.4 工兵战略加码（诊断 g2 v2：工兵死-22 落深搜容忍区，深搜不管工筋死活）：
          // 排雷/扛旗的命根子，威胁收益按 1.8 倍计（评估折价与威胁排序同步上调）
          if (tp.kind === 'gongbing') gain *= 1.8;
          out.push({ from: m.from, to: m.to, gain: gain, cap: true });
          if (gain > 0 && (st._threatGains[tp.id] === undefined || st._threatGains[tp.id] < gain)) st._threatGains[tp.id] = gain;
        } else if (!tp && dFlag && ep.kind !== 'zhadan') {
          const adv = dFlag[idx[ep.cell]] - dFlag[idx[m.to]];
          if (adv > 0 && (!bestAdvance || adv > bestAdvance.adv)) bestAdvance = { from: m.from, to: m.to, adv: adv };
        }
      }
      if (bestAdvance) out.push({ from: bestAdvance.from, to: bestAdvance.to, gain: 1.2, cap: false });
    });
    out.sort((a, b) => b.gain - a.gain);
    return out.slice(0, cap || 14);
  }

  /* ---------- 我方应答集合（depth3 用）：吃威胁子 + 威胁子目标区逃逸 ---------- */
  function genReplies(st, view, threatPieceId, cap) {
    const board = st.board, idx = board.idx;
    const out = [];
    const mySeat = view.mySeat;
    st.pieces.forEach(mp => {
      if (!mp.alive || !mp.cell || mp.side !== mySeat) return;
      if (mp.kind === 'dilei' || mp.kind === 'junqi') return;
      if (board.cells[idx[mp.cell]].type === C.CELL.HQ) return;
      const ms = Rules.legalTargets(st, mp.id);
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i];
        const tp = st.occ[idx[m.to]];
        if (tp && tp.side !== mySeat && tp.alive) {
          const engineerAction = Rules.hasEngineerRole(st, mp);
          const r = Rules.resolveBattle(mp.kind, tp.kind, board.cells[idx[m.to]].type, st.sw, engineerAction);
          let gain = 0;
          if (r.flagCaptured) gain = E.FLAG_TERM;
          else if (r.defenderDies && !r.attackerDies) gain = (C.EVAL_SCORE[tp.kind] || 0);
          else if (r.defenderDies && r.attackerDies) gain = (C.EVAL_SCORE[tp.kind] || 0) - (C.EVAL_SCORE[mp.kind] || 0);
          else gain = -(C.EVAL_SCORE[mp.kind] || 0);
          out.push({ from: m.from, to: m.to, gain: gain });
        }
      }
    });
    out.sort((a, b) => b.gain - a.gain);
    return out.slice(0, cap || 8);
  }

  /* ---------- 深搜评分：我方走 move 后的最坏局面分（世界内） ----------
    * depth: 2 = 我→敌威胁；3 = 我→敌威胁→我应答→敌再威胁(v1.0.4 第4层补全) */
  /* 第 4 层：我应答后的敌再威胁（截断评估）。
    * 诊断 g2 梯子漏算根因：旧实现在第 3 层我应答后直接评估，
    * 「我吃诱饵→敌占攻击位→我应答→敌吃回」死在第 4 层视界外。
    * 限规模控预算：只模拟前 2 个正收益威胁，超时自动降级。 */
  function evalAfterThreat4(st, view, ctx) {
    const threats2 = genThreats(st, view, ctx.myFlagCell, 4, null);
    let worst = E.worldEval(st, view.mySeat, ctx.myFlagCell, ctx.style);
    if (!threats2.length) return worst;
    const n = Math.min(2, threats2.length);
    for (let j = 0; j < n; j++) {
      if (threats2[j].gain < 1) break;
      const u3 = makeMove(st, threats2[j].from, threats2[j].to);
      if (!u3) continue;
      const v3 = u3.outcome === 'flag' ? -E.FLAG_TERM : E.worldEval(st, view.mySeat, ctx.myFlagCell, ctx.style);
      unmakeMove(st, u3.undo);
      if (v3 < worst) worst = v3;
      if (ctx.left() < -80) break;
    }
    return worst;
  }
  function deepScore(st, view, move, ctx) {
    const u0 = makeMove(st, move.from, move.to);
    if (!u0) return -1e9;
    if (u0.outcome === 'flag') { unmakeMove(st, u0.undo); return E.FLAG_TERM; }
    const threats = genThreats(st, view, ctx.myFlagCell, ctx.threatCap, null);
    let worst;
    if (!threats.length) {
      worst = E.worldEval(st, view.mySeat, ctx.myFlagCell, ctx.style);
    } else {
      worst = 1e9;
      for (let i = 0; i < threats.length; i++) {
        const t = threats[i];
        const u1 = makeMove(st, t.from, t.to);
        if (!u1) continue;
        let v;
        if (u1.outcome === 'flag') {
          v = -E.FLAG_TERM;                     // 我旗被扛
        } else if (ctx.depth >= 3 && i < 3 && ctx.left() > 0) {
          // depth3：我方最优应答 + 第 4 层敌再威胁（v1.0.4 梯子视界）
          const replies = genReplies(st, view, null, 6);
          let best = -1e9;
          if (!replies.length) best = evalAfterThreat4(st, view, ctx);
          for (let k = 0; k < replies.length; k++) {
            const u2 = makeMove(st, replies[k].from, replies[k].to);
            let v2;
            if (!u2) v2 = E.worldEval(st, view.mySeat, ctx.myFlagCell, ctx.style);
            else if (u2.outcome === 'flag') v2 = E.FLAG_TERM;
            else v2 = evalAfterThreat4(st, view, ctx);
            unmakeMove(st, u2.undo);
            if (v2 > best) best = v2;
            if (ctx.left() < 0) break;
          }
          v = best;
        } else {
          v = E.worldEval(st, view.mySeat, ctx.myFlagCell, ctx.style);
        }
        unmakeMove(st, u1.undo);
        if (v < worst) worst = v;
        if (worst <= -E.FLAG_TERM * 0.5) break;          // 旗将失守，无需再看
        if (ctx.left() < -80) break;                     // 超时保护
      }
    }
    unmakeMove(st, u0.undo);
    return worst;
  }

  /* 战斗真解分（贪心层用：已知军衔对） */
  function battleKnown(st, ak, dk, engineerAction) {
    const S = C.EVAL_SCORE;
    const r = Rules.resolveBattle(ak, dk, C.CELL.STATION, st.sw, !!engineerAction);
    if (r.flagCaptured) return E.FLAG_TERM;
    if (r.attackerDies && r.defenderDies) return (dk === 'junqi' ? E.FLAG_TERM : (S[dk] || 0)) - S[ak];
    if (r.defenderDies) return S[dk] || 0;
    return -S[ak];
  }

  /* 单层评估差：走法即时价值（吃子期望/位置变化）——用于走法排序先验 */
  function moveImmediateScore(view, st, move, piece, tacticB, memory) {
    /* 反僵持：无吃子步数越多前压梯度越陡（上限 3 倍）破停火空转判和。
     * 挑衅分按档位缩放（PROV 由 solve 依搜索深度设定）：浅档需强制出战，
     * 深档交由搜索自决，避免扁平化档位差异 */
    const stall = 1 + Math.min(view.obs.noCapture || 0, 90) / 45;
    let score = 0;
    if (move.capture) {
      const cp = move.capture;
      const engineerAction = Rules.hasEngineerRole(st, piece);
      if (cp.kind) {
        score += battleKnown(st, piece.kind, cp.kind, engineerAction);
      } else {
        score += view.battleOdds(piece.kind, cp, engineerAction).evGain;
      }
      // v1.0.6 必胜秘籍·空炸意识：炸弹攻击未知子时，按"过滤理论"修正期望
      //   敌子吃子越小→越不可能是大子→炸子期望收益打折
      //   吃36以下→炸子期望×0.3；吃37-38→×0.6；吃39+→×1.0（可能是司令）
      if (piece.kind === 'zhadan' && !cp.kind && memory && memory.entries) {
        const me = memory.entries.get(cp.id);
        if (me && me.minRank) {
          const eatenRank = me.minRank;
          let bombMult = 1.0;
          if (eatenRank <= 33) bombMult = 0.3;       // 吃了排长以下→大概率不是大子
          else if (eatenRank <= 34) bombMult = 0.5;  // 吃了连长→小概率
          else if (eatenRank <= 35) bombMult = 0.6;  // 吃了营长→中低概率
          else if (eatenRank <= 36) bombMult = 0.7;  // 吃了团长→低概率
          else if (eatenRank <= 37) bombMult = 0.85; // 吃了旅长→中概率
          else if (eatenRank <= 38) bombMult = 0.95; // 吃了师长→高概率
          score *= bombMult;
        }
      }
      score += PROV * 1.2 * (stall - 1);   // 僵持挑衅：停火越久越倾向出战
      // v1.1.4 学习系统·交换折扣：历史证明亏本的交换类型降权（否决式修正）
      //   样本门槛 n≥5，限幅下限 0.3——只修正有统计意义的交换
      if (cp.kind && memory && memory._learn) {
        const disc = Learn.exchangeDiscount(memory._learn, piece.kind, cp.kind);
        if (disc !== null) score *= disc;
      }
    } else {
      const d = E.distances(view.board);
      const from = view.board.idx[move.from], to = view.board.idx[move.to];
      let f = 999, t = 999;
      Object.keys(d).forEach(k => {
        const isEnemyHq = d[k][from] !== undefined && dIsEnemyHq(view, k);
        if (isEnemyHq) { f = Math.min(f, d[k][from]); t = Math.min(t, d[k][to]); }
      });
      if (t < f) score += 3 * stall;
      if (t > f) score -= 2 * stall;
      // v1.0.4 炸弹空转惩罚（诊断 g2：炸来回横跳 6 次纯耗步数）：
      // 无吃子目标的平移一律小罚——只有前压分（t<f）能抵消，横跳/后撤净负
      if (piece.kind === 'zhadan' && !move.capture) score -= 6;
      // 工兵棋筋：扛旗/挖雷唯一手段，前压更值；敌旗已亮时强力趋旗
      if (piece.kind === 'gongbing') {
        const fc = view.obs.flagCells || {};
        let flagKnown = false;
        Object.keys(fc).forEach(function (s) {
          const seat = parseInt(s, 10);
          if (seat !== view.mySeat && !view.isAllySeat(seat)) flagKnown = true;
        });
        if (t < f) score += flagKnown ? 9 : 4;
      }
    }
    if (tacticB) score += tacticB(move, piece);
    if (move.capture && !move.capture.kind && memory && memory.entries) {
      const me = memory.entries.get(move.capture.id);
      if (me && me.minRank && C.PIECE_MAP[piece.kind] && me.minRank >= C.PIECE_MAP[piece.kind].rank) {
        score -= S_(piece.kind) * 0.4;
      }
    }
    score -= landingRisk(view, move, piece);
    // v1.0.4 落点死路（诊断 g2 #64：司令吃师落进雷区死路，无路可走被 stuck 判负）：
    // 吃子后落点无任何空邻格（被围死）重罚
    if (move.capture) {
      const toIdx = view.board.idx[move.to];
      let escape = 0;
      view.board.adj[toIdx].forEach(function (e) { if (!view.occ[e.to]) escape++; });
      if (escape === 0) score -= 18;
    }
    // v1.1.8 暗棋评分层重写（ACG 式进攻主导）
    // 核心问题：防守/欺骗项稀释进攻项 → 决策方向混乱 → 推进多但质量差
    // 修复：进攻项×2-3（大子推进/吃子/清雷），防守/欺骗项精简到最小
    const isDark = view.obs.sw && view.obs.sw.revealLevel < C.REVEAL.ALL;
    if (isDark) {
      const darkMult = 2.5;   // 暗棋进攻项倍率（ACG 式进攻主导）
      // a. 吃子结算已在外层算好——这里只加暗棋特有的进攻加成
      if (move.capture) {
        // 吃子 = 进攻（暗棋口径下吃子是最高优先级）
        score *= darkMult;
        // 炸弹不炸小子（保留——炸弹是唯一不可逆资源）
        if (piece.kind === 'zhadan' && !move.capture.kind && memory && memory.entries) {
          const me = memory.entries.get(move.capture.id);
          if (me && me.minRank && me.minRank <= 35) score -= 15;
        }
      } else {
        // b. 推进：大子/工兵向敌旗推进 = 进攻（×darkMult）
        const d = E.distances(view.board);
        const from = view.board.idx[move.from], to = view.board.idx[move.to];
        let f = 999, t = 999;
        Object.keys(d).forEach(k => {
          if (d[k][from] !== undefined && dIsEnemyHq(view, k)) {
            f = Math.min(f, d[k][from]); t = Math.min(t, d[k][to]);
          }
        });
        if (t < f) {
          // 向敌旗推进 = 进攻（×darkMult）
          score += (3 * stall + (piece.kind === 'gongbing' ? 6 : 0)) * darkMult;
        }
        // c. 进营 = 安全位（大子进营保留——保全战力）
        const toCell = view.board.cells[to];
        if (toCell.type === C.CELL.CAMP) {
          const rank = C.PIECE_MAP[piece.kind] ? C.PIECE_MAP[piece.kind].rank : 0;
          if (rank >= 38) score += 8;   // 大子进营（保留——保全最强战力）
        }
      }
      // d. 试探：仅在高揭示概率时给小额（信息价值有限，不压过推进）
      if (move.capture && !move.capture.kind) {
        const revealP = darkRevealProbability(view, piece.kind, move.capture);
        if (revealP > 0.3) score += 3 * revealP;   // 高揭示概率才给（降权）
      }
      // e. 反欺骗·不怒炸（保留——炸弹不可逆）
      if (piece.kind === 'zhadan' && move.capture && !move.capture.kind) {
        if (memory && memory.entries) {
          const me = memory.entries.get(move.capture.id);
          if (me && me.minRank && me.minRank <= 35) score -= 15;
        }
      }
      // 删除：侦察+2、装大+3/+2、装胆小+3/+5、不追-8（决策噪声源）
    }
    return score;
  }

  function dIsEnemyHq(view, key) { return true; }

  function isEnemyViewPiece(view, q) {
    if (!q || q.side === view.mySeat) return false;
    if (view.isAllySeat(q.side)) return false;
    return true;
  }

  /* L2 下主动攻击未知子时，攻击方能够获知防守方身份的概率。
   * 普通战斗中只有防守方死亡/同尽才公开身份；进攻方撞死在更大子上时，
   * 防守方存活且不会把军衔告诉进攻方。雷、旗、炸属于特殊接触揭示。 */
  function darkRevealProbability(view, atkKind, defPiece) {
    if (!defPiece || defPiece.kind) return 1;
    const acc = view.battleOdds(atkKind, defPiece).acc;
    const total = acc.win + acc.lose + acc.mutual + acc.special;
    if (total <= 0) return 0.5;
    return (acc.win + acc.mutual + acc.special) / total;
  }

  function battleLossValue(atkKind, defKind, cellType, sw, engineerAction) {
    const r = Rules.resolveBattle(atkKind, defKind, cellType, sw, engineerAction);
    const mineV = S_(atkKind), enemyV = S_(defKind);
    if (r.attackerDies && r.defenderDies) return Math.max(0, mineV - enemyV);
    if (r.attackerDies) return mineV;
    return 0;
  }

  /* 非吃子移动后，敌方下一步沿公路/铁路（含工兵转弯）反吃落点的最大期望损失。
   * 旧 landingRisk 只看相邻一格，会漏掉铁路直线驰援，例如工兵走到铁路口后被远处师长吃。 */
  function railResponseRisk(view, move, piece) {
    const board = view.board;
    const fromIdx = board.idx[move.from], toIdx = board.idx[move.to];
    if (move.capture || view.occ[toIdx]) return 0;
    // 全候选×全敌方走法枚举成本较高，只对承担清雷/扛旗职能的棋子计算铁路远程驰援；
    // 普通子的邻接威胁仍由 landingRisk 的轻量扫描处理。
    if (!Rules.hasEngineerRole(view.obs, piece)) return 0;
    const destCell = board.cells[toIdx];
    const onRail = board.adj[fromIdx] && board.adj[fromIdx].some(e => e.to === toIdx && e.kind === 'rail');
    if (destCell.type !== C.CELL.STATION && destCell.type !== C.CELL.HQ && !onRail) return 0;
    const oldFrom = view.occ[fromIdx];
    const oldCell = piece.cell;
    const sim = {
      board: board,
      occ: view.occ,
      pieces: view.obs.pieces,
      pieceById: view.byId,
      sw: view.obs.sw
    };
    let worst = 0;
    try {
      view.occ[fromIdx] = null;
      view.occ[toIdx] = piece;
      piece.cell = move.to;
      view.obs.pieces.forEach(ep => {
        if (!ep.alive || !ep.cell || !isEnemyViewPiece(view, ep)) return;
        if (ep.kind === 'dilei' || ep.kind === 'junqi') return;
        if (board.cells[board.idx[ep.cell]].type === C.CELL.HQ) return;
        let targets = [];
        try { targets = Rules.legalTargets(sim, ep.id); } catch (e) { return; }
        if (!targets.some(m => m.to === move.to)) return;
        let loss = 0;
        const cellType = board.cells[toIdx].type;
        if (ep.kind) {
          loss = battleLossValue(ep.kind, piece.kind, cellType, sim.sw,
            Rules.hasEngineerRole(sim, ep));
        } else {
          const pr = view.priorFor(ep);
          let sum = 0, total = 0;
          for (let i = 0; i < pr.dist.length; i++) {
            const k = pr.dist[i][0], w = pr.dist[i][1];
            sum += w * battleLossValue(k, piece.kind, cellType, sim.sw);
            total += w;
          }
          loss = total > 0 ? sum / total : 0;
        }
        if (loss > worst) worst = loss;
      });
    } finally {
      piece.cell = oldCell;
      view.occ[toIdx] = null;
      view.occ[fromIdx] = oldFrom;
    }
    return worst;
  }

  function landingRisk(view, move, piece) {
    const board = view.board;
    const i = board.idx[move.to];
    const cell = board.cells[i];
    // 行营是安全岛，不能按普通邻格威胁扣分。
    if (cell.type === C.CELL.CAMP) return 0;

    let risk = 0;
    board.adj[i].forEach(e => {
      const q = view.occ[e.to];
      if (!isEnemyViewPiece(view, q)) return;
      if (q.kind === 'zhadan') {
        risk = Math.max(risk, Math.min(30, S_.zhadan * 0.55));
      } else if (q.kind && C.PIECE_MAP[q.kind] && C.PIECE_MAP[piece.kind]) {
        if (C.PIECE_MAP[q.kind].rank > C.PIECE_MAP[piece.kind].rank && piece.kind !== 'zhadan') {
          risk = Math.max(risk, Math.min(30, S_(q.kind) * 0.2));
        }
      } else if (!q.kind) {
        risk = Math.max(risk, 4);
      }
    });

    // 远程驰援只做有限惩罚：完整子力价值会让 AI 过度保守、拉长无吃子和棋。
    risk = Math.max(risk, Math.min(26, railResponseRisk(view, move, piece)));

    // 雷未清时工兵是稀缺排雷子，被远程反吃再小幅加权；继承子不再按稀缺工兵放大。
    if (piece.kind === 'gongbing' && view.obs.sw && view.obs.sw.flagNeedMinesCleared) {
      let minePossible = 0;
      const seats = view.is4p ? [0, 1, 2, 3] : [0, 1];
      seats.forEach(s => {
        if (s === view.mySeat) return;
        if (view.isAllySeat(s)) return;
        try { minePossible += view.enemyPool(s).avail.dilei || 0; } catch (e) { }
      });
      if (minePossible > 0) risk = Math.min(34, risk * 1.2);
    }
    return Math.min(40, risk);
  }
  function S_(k) { return C.EVAL_SCORE[k] || 0; }

  /* ---------- 主入口：生成器求解 ---------- */
  function solve(opts) {
    const obs = opts.obs, board = opts.board;
    /* v1.0.4 明棋两人局：完整 alpha-beta 搜索器（迭代加深 + 置换表 + 静态搜索，
     * 走法集与 Rules 100% 等价已验证）；暗棋/四国仍走确定化采样架构 */
    if (AB && obs.sw && obs.sw.revealLevel >= C.REVEAL.ALL && !board.is4p) {
      return AB.solve(opts);
    }
    const view = new View(obs, board);
    view._memory = opts.memory;   // v1.1.8 P0：priorFor 用 rankBounds 过滤军衔分布
    const params = opts.params, rng = opts.rng || Math.random;
    PROV = params.method === 'mcts' ? 0.3 : (params.method === 'expectimax' ? 0.7 : 1);
    const style = opts.persona && opts.persona.aiStyle || {};
    const memory = opts.memory;
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    function left() { return params.budgetMs - ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0); }
    const flagLocks = opts.flagLocks || {};
    const nowMove = obs.moveNo || 0;

    // 候选：我方全部合法走法（公开信息可算）
    const pub = pubState(view);
    const candidates = [];
    obs.pieces.forEach(p => {
      if (!p.alive || !p.mine) return;
      if (p.kind === 'dilei' || p.kind === 'junqi') return;
      Rules.legalTargets(pub, p.id).forEach(m => {
        // 送死/碰旗也是规则内合法着法；不能在候选生成阶段直接消失，
        // 否则残局会出现“规则有棋、AI 返回 null”的假 stuck。
        if (isBlacklisted(opts.blacklist, m)) return;
        const lock = flagLocks[m.to];
        if (lock && nowMove < lock) return;
        candidates.push(m);
      });
    });
    function pubState(v) {
      const m = {};
      v.obs.pieces.forEach(p => { m[p.id] = p; });
      return {
        board: v.board, pieces: v.obs.pieces, occ: v.occ, pieceById: m, sw: v.obs.sw,
        mineCounts: v.obs.mineCounts || null, flagCells: v.obs.flagCells || {}
      };
    }

    // 我方旗格（真值）
    let myFlagCell = null;
    obs.pieces.some(p => { if (p.alive && p.mine && p.kind === 'junqi') { myFlagCell = p.cell; return true; } return false; });

    const tacticB = T.tacticsBonus(view);
    const scored = [];

    const gen = (function* () {
      // —— 第一层：贪心评分（走法排序先验）——
      for (let i = 0; i < candidates.length; i++) {
        const m = candidates[i];
        const piece = view.byId[m.piece] || pieceByCell(view, m.from);
        let s = moveImmediateScore(view, pub, m, piece, tacticB, memory);
        if (m.suicide) s -= 1000;   // 仅在没有正常着法时作为最后选择
        if (opts.lastMove && m.from === opts.lastMove.to && m.to === opts.lastMove.from) s -= 40;
        scored.push({ move: m, piece: piece, score: s });
        if ((i & 7) === 0) { yield { progress: i / Math.max(1, candidates.length), phase: 'score' }; if (left() < 0 && params.method === 'greedy') break; }
      }

      // —— 老兵/司令：多重确定化世界深搜 ——
      if (params.method === 'expectimax' || params.method === 'mcts') {
        scored.sort((a, b) => b.score - a.score);
        const isCmd = params.method === 'mcts';
        const topN = Math.min(scored.length, isCmd ? 24 : 12);
        const top = scored.slice(0, topN);
        /* v1.0.3：世界数按预算自适应——900ms 预算填满（原固定 10 只用 ~100ms），
         * 更大的确定化采样覆盖 = 更准的回收链/风险估计 */
        const worldsWanted = isCmd ? Math.max(10, Math.min(60, Math.floor(params.budgetMs / 22))) : 4;
        /* v1.0.4：老兵也开 depth3（含敌再威胁第 4 层视界）——分层对打实测老兵档
         * depth2 视界对新手的优势不稳定（3W/2L 两次回归同因）；预算内世界数自动收缩 */
        const deep3Wanted = true;
        const sums = new Array(top.length).fill(0);
        const weights = new Array(top.length).fill(0);
        let worldIdx = 0;
        while (worldIdx < worldsWanted) {
          if (left() < -120) break;                 // 硬超时保护
          const worlds = view.determinize(rng, memory);
          const assign = {};
          worlds.forEach(x => { assign[x.side] = x; });
          const st = buildSynth(view, assign);
          const ctx = {
            myFlagCell: myFlagCell, style: style,
            threatCap: isCmd ? 24 : 8,
            depth: deep3Wanted && left() > params.budgetMs * 0.2 ? 3 : 2,
            left: left
          };
          for (let i = 0; i < top.length; i++) {
            const ent = top[i];
            const w = deepScore(st, view, ent.move, ctx);
            sums[i] += w; weights[i] += 1;
            if ((i & 3) === 0 && left() < -60) break;
          }
          worldIdx++;
          yield { progress: 0.45 + 0.5 * worldIdx / worldsWanted, phase: 'worlds' };
          if (left() < -80) break;
        }
        // 世界均值与贪心先验融合（司令重搜索，老兵重先验）
        // JQ_MIX 环境变量可覆盖（对打调优用：JQ_MIX=0 纯贪心先验）
        let mix = isCmd ? 0.68 : 0.5;
        try { if (typeof process !== 'undefined' && process.env && process.env.JQ_MIX !== undefined) mix = parseFloat(process.env.JQ_MIX); } catch (e) { }
        /* v1.0.3 深搜否决式修正：worldEval 是绝对局面分（~千量纲）。旧加权平均
         * (greedy*(1-mix) + worldAvg*mix*scale) 有两难：scale 小 → 候选间世界分差被
         * 稀释 ~8 倍，深搜"吃饵-83"压不过贪心"+40"（Modou 对打 3W/47L 败因）；
         * scale 大 → 贪心进取信号一并衰减，双方互不进攻（分层对打 7/10 未分、
         * 均步 445 僵持）。改为「否决式」：贪心分完整保留（stall 前压/吃子进取
         * 信号不衰减）；以 top 候选中最高世界均值为基准求差值，差值落在容忍区
         * [-TOL, 0] 内不罚（小风险不挫进取），超出部分按 K 系数强烈否决（吃饵
         * 丢大子一类大风险直接出局）。JQ_K / JQ_TOL 环境变量可调（对打调优用）。 */
        let K = mix * 1.25, TOL = 30;
        try { if (typeof process !== 'undefined' && process.env && process.env.JQ_K !== undefined) K = parseFloat(process.env.JQ_K); } catch (e) { }
        try { if (typeof process !== 'undefined' && process.env && process.env.JQ_TOL !== undefined) TOL = parseFloat(process.env.JQ_TOL); } catch (e) { }
        let maxW = -Infinity;
        top.forEach((ent, i) => { if (weights[i]) { const w = sums[i] / weights[i]; if (w > maxW) maxW = w; } });
        top.forEach((ent, i) => {
          if (!weights[i]) return;
          const diff = sums[i] / weights[i] - maxW;
          if (diff < -TOL) ent.score += (diff + TOL) * K;
        });
      }

      // —— 采样与失误（表9：候选数、温度、失误概率）——
      scored.sort((a, b) => b.score - a.score);
      if (!scored.length) return null;
      const k = Math.min(params.topK, scored.length);
      const topk = scored.slice(0, k);
      let choice;
      if (rng() < params.blunder && topk.length > 1) {
        choice = sampleSoftmax(topk, params.temp * 3 + 0.5, rng);
      } else {
        choice = sampleSoftmax(topk, params.temp, rng);
      }
      const thinkMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
      return { from: choice.move.from, to: choice.move.to, thinkMs: thinkMs, score: choice.score, candidates: scored.length };
    })();

    return gen;
  }

  function isBlacklisted(bl, m) {
    if (!bl) return false;
    return bl.some(x => x.from === m.from && x.to === m.to);
  }
  function pieceByCell(view, cellId) { return view.occ[view.board.idx[cellId]]; }

  function sampleSoftmax(list, temp, rng) {
    if (temp <= 0.001) return list[0];
    const max = list[0].score;
    const ws = list.map(x => Math.exp((x.score - max) / Math.max(1, Math.abs(max) * temp)));
    const sum = ws.reduce((a, b) => a + b, 0);
    let r = rng() * sum;
    for (let i = 0; i < list.length; i++) { r -= ws[i]; if (r <= 0) return list[i]; }
    return list[list.length - 1];
  }

  /* 关键局面：旗将失守/可扛旗/炸弹临司令 → 加深（保留给 ai.js 演出用） */
  function isCriticalSituation(view) {
    const d = E.distances(view.board);
    const myHqs = E.myHq(view.board, view.mySeat);
    let critical = false;
    myHqs.forEach(h => {
      const dd = d['d' + h];
      view.obs.pieces.forEach(p => {
        if (!p.alive || p.mine) return;
        if (view.isAllySeat(p.side)) return;
        if (dd[view.board.idx[p.cell]] <= 2) critical = true;
      });
    });
    const fc = view.obs.flagCells || {};
    Object.keys(fc).forEach(s => {
      const seat = parseInt(s, 10);
      if (seat !== view.mySeat && !view.isAllySeat(seat)) critical = true;
    });
    return critical;
  }

  const NS = {
    solve: solve, buildSynth: buildSynth, makeMove: makeMove, unmakeMove: unmakeMove,
    genThreats: genThreats, isCriticalSituation: isCriticalSituation,
    landingRisk: landingRisk, darkRevealProbability: darkRevealProbability
  };
  global.JQ = global.JQ || {};
  global.JQ.AISearch = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== ai/ai.js ===== */
/* ============================================================
 * 烽火军棋 —— AI 对手代理（把观察视图、搜索、记忆、演出粘合起来）
 * 防作弊结构边界：构造时只传入 observeFn（投影函数）与 applyFn（走子接口），
 * 不引用对局真值对象。
 * ============================================================ */
(function (global) {
  'use strict';
  const Load = (typeof require !== 'undefined') ? {
    C: require('../core/const.js'), Board: require('../core/board.js'),
    Search: require('./search.js'), Memory: require('./memory.js').Memory
  } : { C: global.JQ.C, Board: global.JQ.Board, Search: global.JQ.AISearch, Memory: global.JQ.AIMemory.Memory };
  const C = Load.C, Search = Load.Search, Memory = Load.Memory;

  /* opts: {
   *   observe: () => obs          // 投影函数（引擎 Game.observe(seat)）
   *   eventsSince: (cursor) => [] // v1.1.8 战斗事件游标（Game.eventsSince(seat,cursor)）
   *   board: BoardDef             // 公共棋盘拓扑
   *   seat: number
   *   tierKey: 'novice'|'veteran'|'commander'
   *   persona: 人设对象（可空）
   *   rng: 随机源（可空）
   * }
   * 生成器 think(): 逐步产出决策；最终返回 {from,to,thinkMs}
   */
  function AIAgent(opts) {
    this.observeFn = opts.observe;
    this.eventsSinceFn = opts.eventsSince || null;  // v1.1.8 战斗事件游标
    this.acgEngine = opts.acgEngine || null;   // v1.1.9 暗棋 ACG 内核委托
    this.board = opts.board;
    this.seat = opts.seat;
    this.tierKey = opts.tierKey;
    this.params = Object.assign({}, C.AI_TIERS[opts.tierKey]);
    /* 四国三家 AI 轮流行棋：预算按棋盘类型分档，保持对局节奏 */
    if (this.board && this.board.is4p && this.params.budgetMs4p) {
      this.params.budgetMs = this.params.budgetMs4p;
    }
    this.persona = opts.persona || null;
    this.rng = opts.rng || Math.random;
    this.memory = new Memory(this.params.memory, this.tierKey === 'commander' ? 0.03 : this.tierKey === 'veteran' ? 0.08 : 0);
    this.memory._learn = (typeof require !== 'undefined') ? require('./learn.js').load() : global.JQ.Learn.load();  // v1.1.4 学习库引用
    this.blacklist = [];
    this.flagLocks = {};          // 格子 -> 解封回合号；学习引擎拒绝的扛旗前置条件，冷却逐次加倍
    this.lastMove = null;
    this.lastThinkMs = 0;
  }

  /* 生成器：可分帧驱动；完成时 return {from,to,thinkMs} */
  AIAgent.prototype.think = function () {
    const self = this;
    const obs = this.observeFn();
    // v1.1.8 P0：消费战斗事件 → 记忆（幂等键 moveNo+atkId+defId）
    if (this.eventsSinceFn) {
      try {
        const cursor = this.memory._eventCursor || 0;
        const r = this.eventsSinceFn(cursor);
        const events = (r && r.events) || [];
        const seen = new Set();
        events.forEach(ev => {
          const key = ev.moveNo + ':' + ev.atkId + ':' + ev.defId;
          if (seen.has(key)) return;   // 幂等
          seen.add(key);
          this.memory.noteBattleResult(ev);
        });
        this.memory._eventCursor = (r && r.cursor) || cursor + events.length;
      } catch (e) { /* 事件消费失败不阻塞思考 */ }
    }
    this.memory.observeUpdate({ obs: obs, board: this.board, occ: buildOcc(obs, this.board), byId: byIdOf(obs) }, null);
    this.memory.refreshPositions({ obs: obs, board: this.board, occ: buildOcc(obs, this.board), byId: byIdOf(obs) });
    // 桥接层证据链只给军衔区间/特殊行为约束，不写入真实 kind。
    if (obs.__intel && obs.__intel.memory && this.memory.rankBounds) {
      Object.keys(obs.__intel.memory).forEach(id => {
        const b = obs.__intel.memory[id], old = this.memory.rankBounds[id] || { minRank: 0, maxRank: 99, mustBeSpecial: false };
        old.minRank = Math.max(old.minRank || 0, b.minRank || 0);
        old.maxRank = Math.min(old.maxRank == null ? 99 : old.maxRank, b.maxRank == null ? 99 : b.maxRank);
        this.memory.rankBounds[id] = old;
      });
    }
    const gen = Search.solve({
      obs: obs, board: this.board, params: this.params,
      memory: this.memory, persona: this.persona, rng: this.rng, blacklist: this.blacklist,
      flagLocks: this.flagLocks, lastMove: this.lastMove
    });
    return (function* () {
      let result;
      let yielded = 0;
      while (true) {
        const r = gen.next();
        if (r.done) { result = r.value; break; }
        yielded++;
        if ((yielded & 15) === 0) yield r.value; else yield r.value;
      }
      if (!result) {
        // 无候选（可能全部被引擎拒绝）：换随机兜底
        const any = anyMove(self);
        if (any) return any;
        return null;
      }
      self.lastThinkMs = result.thinkMs;
      self.lastMove = { from: result.from, to: result.to };
      return result;
    })();
  };

  /* 引擎拒绝走法后的回调：拉黑并学习（火本营拒受→锁定该格，冷却逐次加倍） */
  AIAgent.prototype.rejectLast = function (from, to, moveNo) {
    this.blacklist.push({ from: from, to: to });
    if (this.blacklist.length > 40) this.blacklist.shift();
    const tc = this.board.cells[this.board.idx[to]];
    if (tc && tc.type === C.CELL.HQ && tc.owner !== this.seat) {
      const prev = this.flagLocks[to] || 0;
      this.flagLocks[to] = Math.max((moveNo || 0) + 15, prev * 2);
    }
  };

  function buildOcc(obs, board) {
    const occ = new Array(board.N).fill(null);
    obs.pieces.forEach(p => { if (p.alive) occ[board.idx[p.cell]] = p; });
    return occ;
  }
  function byIdOf(obs) {
    const m = {};
    obs.pieces.forEach(p => { if (p.alive) m[p.id] = p; });
    return m;
  }
  function anyMove(agent) {
    const obs = agent.observeFn();
    const pub = {
      board: agent.board, pieces: obs.pieces, occ: buildOcc(obs, agent.board),
      pieceById: byIdOf(obs), sw: obs.sw,
      mineCounts: obs.mineCounts || null, flagCells: obs.flagCells || {}
    };
    const Rules = Load.Rules || global.JQ.Rules;
    let first = null;
    obs.pieces.some(p => {
      if (!p.alive || !p.mine || p.kind === 'dilei' || p.kind === 'junqi') return false;
      const ms = Rules.legalTargets(pub, p.id);
      const m = ms.find(x => !x.suicide
        && !agent.blacklist.some(b => b.from === x.from && b.to === x.to)
        && !(agent.flagLocks[x.to] && (obs.moveNo || 0) < agent.flagLocks[x.to]));
      if (m) { first = { from: m.from, to: m.to, thinkMs: 1 }; return true; }
      return false;
    });
    return first;
  }

  const NS = { AIAgent: AIAgent };
  global.JQ = global.JQ || {};
  global.JQ.AIAgent = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== engine/xinghuo/xinghuo-bundle.js ===== */
/* 星火引擎 v2.0.0 浏览器 bundle：暗棋 + 四国（盟友/乱世）+ 传统翻棋 */
(function (global) {
'use strict';
var _mods = Object.create(null);
var _cache = Object.create(null);
function _dir(id) { var i = id.lastIndexOf("/"); return i < 0 ? "" : id.slice(0, i + 1); }
function _norm(id) {
  var out = [];
  id.split("/").forEach(function (seg) {
    if (!seg || seg === ".") return;
    if (seg === "..") out.pop(); else out.push(seg);
  });
  return out.join("/");
}
function _req(from, rel) {
  var id;
  if (rel.charAt(0) === ".") id = _norm(_dir(from) + rel);
  else { id = _norm(rel); if (!_mods[id]) return undefined; }
  var hit = _cache[id];
  if (hit) return hit.exports;
  var factory = _mods[id];
  if (!factory) throw new Error("[xinghuo] missing module: " + id);
  var mod = { exports: {} };
  _cache[id] = mod;
  factory(mod.exports, function (r) { return _req(id, r); }, mod);
  return mod.exports;
}
/* ---- core/geometry.js ---- */
_mods["core/geometry.js"] = function (exports, require, module) {
/* ============================================================
 * 暗棋引擎 —— 棋盘几何（60 格，全球坐标 12 行 × 5 列）
 * 行 0..5 = 座位 0 阵营（0=大本营端线，5=锋线）
 * 行 6..11 = 座位 1 阵营（6=锋线，11=大本营端线；列镜像）
 * 与《暗棋规则完整文档》/ 参考实现 board.js 同构，已用差分测试校验。
 * ============================================================ */
'use strict';

const COLS = 5, ROWS = 12, N = 60;

/* 棋子编码：1..9 司令..工兵，10 炸弹，11 地雷，12 军旗；+12 表示座位 1 */
const K = {
  SILING: 1, JUNZHANG: 2, SHIZHANG: 3, LVZHANG: 4, TUANZHANG: 5,
  YINGZHANG: 6, LIANZHANG: 7, PAIZHANG: 8, GONGBING: 9,
  ZHADAN: 10, DILEI: 11, JUNQI: 12
};
const KIND_NAME = ['', 'siling', 'junzhang', 'shizhang', 'lvzhang', 'tuanzhang',
  'yingzhang', 'lianzhang', 'paizhang', 'gongbing', 'zhadan', 'dilei', 'junqi'];
const NAME_KIND = {};
for (let k = 1; k <= 12; k++) NAME_KIND[KIND_NAME[k]] = k;

const KIND_COUNT = [0, 1, 1, 2, 2, 2, 2, 3, 3, 3, 2, 3, 1];
const KIND_RANK = [0, 40, 39, 38, 37, 36, 35, 34, 33, 32, 0, 0, 0];
/* 子力分（初版，后续按实战调）：仅用于评估与走法排序，不改变规则 */
const KIND_VALUE = [0, 100, 80, 65, 50, 40, 32, 24, 18, 24, 46, 26, 0];

const IS_CAMP = new Uint8Array(N);
const IS_HQ = new Uint8Array(N);
const OWNER = new Int8Array(N);
const LOCAL_ROW = new Uint8Array(N);
const LOCAL_COL = new Uint8Array(N);

function seatRC(seat, r, c) {
  return seat === 0 ? (6 - r) * 5 + (c - 1) : (r + 5) * 5 + (5 - c);
}

const CAMP_RC = [[2, 2], [2, 4], [3, 3], [4, 2], [4, 4]];
const HQ_RC = [[6, 2], [6, 4]];

for (let i = 0; i < N; i++) {
  const row = (i / 5) | 0, col = i % 5;
  OWNER[i] = row <= 5 ? 0 : 1;
  if (row <= 5) { LOCAL_ROW[i] = 6 - row; LOCAL_COL[i] = col + 1; }
  else { LOCAL_ROW[i] = row - 5; LOCAL_COL[i] = 5 - col; }
}
for (let seat = 0; seat <= 1; seat++) {
  for (const [r, c] of CAMP_RC) IS_CAMP[seatRC(seat, r, c)] = 1;
  for (const [r, c] of HQ_RC) IS_HQ[seatRC(seat, r, c)] = 1;
}

/* ---------- 连线（公路 / 铁路） ---------- */
const edgeMap = new Map(); // key = lo*N+hi -> 1 rail / 0 road
function addEdge(a, b, rail) {
  if (a === b) return;
  const lo = a < b ? a : b, hi = a < b ? b : a;
  const key = lo * N + hi;
  if (edgeMap.has(key)) {
    if (rail) edgeMap.set(key, 1); // 铁路优先
  } else edgeMap.set(key, rail ? 1 : 0);
}
for (let seat = 0; seat <= 1; seat++) {
  for (let r = 1; r <= 6; r++) {
    for (let c = 1; c <= 5; c++) {
      const i = seatRC(seat, r, c);
      if (r < 6) addEdge(i, seatRC(seat, r + 1, c), (c === 1 || c === 5) && r <= 4);
      if (c < 5) addEdge(i, seatRC(seat, r, c + 1), r === 1 || r === 5);
      if (IS_CAMP[i]) {
        for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
          const rr = r + dr, cc = c + dc;
          if (rr >= 1 && rr <= 6 && cc >= 1 && cc <= 5) addEdge(i, seatRC(seat, rr, cc), false);
        }
      }
    }
  }
}
/* 三座跨界铁路桥：西桥 / 中桥 / 东桥 */
addEdge(seatRC(0, 1, 1), seatRC(1, 1, 5), true);
addEdge(seatRC(0, 1, 3), seatRC(1, 1, 3), true);
addEdge(seatRC(0, 1, 5), seatRC(1, 1, 1), true);

/* ---------- 拐点表 ---------- */
const TURNS = new Array(N).fill(null); // Map('prev>next' -> 'str'|'rt')
function setTurn(cell, a, b, cls) {
  if (!TURNS[cell]) TURNS[cell] = new Map();
  TURNS[cell].set(a + '>' + b, cls);
  TURNS[cell].set(b + '>' + a, cls);
}
for (let seat = 0; seat <= 1; seat++) {
  const other = 1 - seat;
  for (const side of ['L', 'R']) {
    const cell = side === 'L' ? seatRC(seat, 1, 1) : seatRC(seat, 1, 5);
    const frontNb = side === 'L' ? seatRC(seat, 1, 2) : seatRC(seat, 1, 4);
    const colNb = side === 'L' ? seatRC(seat, 2, 1) : seatRC(seat, 2, 5);
    const bridgeNb = seat === 0
      ? (side === 'L' ? seatRC(1, 1, 5) : seatRC(1, 1, 1))
      : (side === 'L' ? seatRC(0, 1, 5) : seatRC(0, 1, 1));
    setTurn(cell, colNb, bridgeNb, 'str');
    setTurn(cell, frontNb, bridgeNb, 'rt');
    setTurn(cell, frontNb, colNb, 'rt');
  }
  // 锋线中点 T 枢纽
  const c = seatRC(seat, 1, 3), fl = seatRC(seat, 1, 2), fr = seatRC(seat, 1, 4), b = seatRC(other, 1, 3);
  setTurn(c, fl, fr, 'str');
  setTurn(c, fl, b, 'rt');
  setTurn(c, fr, b, 'rt');
  // 第 5 行角 L 枢纽
  setTurn(seatRC(seat, 5, 1), seatRC(seat, 4, 1), seatRC(seat, 5, 2), 'rt');
  setTurn(seatRC(seat, 5, 5), seatRC(seat, 4, 5), seatRC(seat, 5, 4), 'rt');
}

/* ---------- 邻接表 ---------- */
const ROADADJ = [], RAILADJ = [], ADJ = [];
for (let i = 0; i < N; i++) { ROADADJ.push([]); RAILADJ.push([]); ADJ.push([]); }
for (const [key, rail] of edgeMap) {
  const a = Math.floor(key / N), b = key % N;
  ADJ[a].push({ to: b, rail: !!rail });
  ADJ[b].push({ to: a, rail: !!rail });
  if (rail) { RAILADJ[a].push(b); RAILADJ[b].push(a); }
  else { ROADADJ[a].push(b); ROADADJ[b].push(a); }
}

/* ---------- 普通棋子铁路直线射线 ---------- */
function straightNext(prev, cur) {
  const t = TURNS[cur], nb = RAILADJ[cur];
  if (!t) {
    if (nb.length === 2) {
      const other = nb[0] === prev ? nb[1] : nb[0];
      return other !== prev && other !== undefined ? [other] : [];
    }
    return [];
  }
  const res = [];
  for (const nx of nb) {
    if (nx === prev) continue;
    const cls = t.get(prev + '>' + nx);
    if ((cls === undefined ? 'rt' : cls) === 'str') res.push(nx);
  }
  return res;
}
const RAYS = new Array(N).fill(null).map(() => []); // 每格出发的直线射线（不含起点，含末端格）
function walk(prev, cur, path, out) {
  const nexts = straightNext(prev, cur);
  if (!nexts.length) { out.push(path.slice()); return; }
  for (const nx of nexts) {
    path.push(nx);
    walk(cur, nx, path, out);
    path.pop();
  }
}
for (let i = 0; i < N; i++) {
  for (const nb of RAILADJ[i]) walk(i, nb, [nb], RAYS[i]);
}

/* ---------- 坐标转换（参考软件 cellId ↔ 本引擎 idx） ---------- */
function cellIdToIdx(id) {
  const seat = id.charCodeAt(1) - 48;
  const r = id.charCodeAt(3) - 48;
  const c = id.charCodeAt(5) - 48;
  return seat === 0 ? (6 - r) * 5 + (c - 1) : (r + 5) * 5 + (5 - c);
}
function idxToCellId(i) {
  const row = (i / 5) | 0, col = i % 5;
  if (row <= 5) return 's0r' + (6 - row) + 'c' + (col + 1);
  return 's1r' + (row - 5) + 'c' + (5 - col);
}

/* ---------- 全源最短路（评估用，无权 BFS） ---------- */
const DIST = new Int16Array(N * N).fill(32000);
for (let s = 0; s < N; s++) {
  const d = DIST.subarray(s * N, s * N + N);
  d[s] = 0;
  const q = [s];
  for (let qi = 0; qi < q.length; qi++) {
    const u = q[qi];
    for (const e of ADJ[u]) if (d[e.to] === 32000) { d[e.to] = d[u] + 1; q.push(e.to); }
  }
}
function dist(a, b) { return DIST[a * N + b]; }

module.exports = {
  COLS, ROWS, N, K, KIND_NAME, NAME_KIND, KIND_COUNT, KIND_RANK, KIND_VALUE,
  IS_CAMP, IS_HQ, OWNER, LOCAL_ROW, LOCAL_COL,
  ROADADJ, RAILADJ, ADJ, RAYS, TURNS, DIST, dist,
  seatRC, cellIdToIdx, idxToCellId
};

};
/* ---- core/rules.js ---- */
_mods["core/rules.js"] = function (exports, require, module) {
/* ============================================================
 * 暗棋引擎 —— 规则内核（走法生成 / 战斗裁决 / 工兵职能继承）
 * 与《暗棋规则完整文档》及参考实现 rules.js 语义逐条对齐。
 * 状态：cells = Uint8Array(60)  0 空，1..12 我方(座位0)，13..24 对方(座位1)
 * ============================================================ */
'use strict';
const G = require('./geometry.js');

const DEFAULT_SW = {
  flagRevealOnCommanderDeath: true,
  flagNeedMinesCleared: true,
  onlyGongbingCarryFlag: true,
  bombCanKillFlag: false,
  revealLevel: 2,
  hqCapturable: true,
  mineMinRow: 5,
  bombBannedRow: 1,
  moveTimeLimit: 25,
  timeoutLossCount: 5,
  drawNoCaptureMoves: 120,
  gongbingRailTurn: true,
  gongbingSurviveMine: true,
  stuckLose: true
};
function makeSw(over) { return Object.assign({}, DEFAULT_SW, over || {}); }

/* 工兵职能继承：己方无存活工兵时，存活常规子中军衔最低者（kind 编号最大者）
 * 继承排雷与扛旗职能。返回 0 表示无继承子；有工兵存活返回 0。 */
function inheritorKind(cells, side) {
  const base = side * 12;
  let maxK = 0;
  for (let i = 0; i < G.N; i++) {
    const c = cells[i];
    if (c <= base || c > base + 12) continue;
    const k = c - base;
    if (k === 9) return 0;
    if (k < 9 && k > maxK) maxK = k;
  }
  return maxK;
}

/* 该方拥有工兵职能的棋子种类位掩码（bit k-1） */
function engineerMask(cells, side) {
  const inh = inheritorKind(cells, side);
  return inh ? ((1 << 8) | (1 << (inh - 1))) : (1 << 8);
}
function isEngineerRole(cells, side, kind) {
  return !!(engineerMask(cells, side) & (1 << (kind - 1)));
}
function hasAliveKind(cells, side, kind) {
  const code = side * 12 + kind;
  for (let i = 0; i < G.N; i++) if (cells[i] === code) return true;
  return false;
}
function countAliveKind(cells, side, kind) {
  const code = side * 12 + kind;
  let n = 0;
  for (let i = 0; i < G.N; i++) if (cells[i] === code) n++;
  return n;
}

/* 扛旗前的地雷锁：只要对方仍有地雷，任何子都不能把军旗作为攻击目标。
 * 雷已清空但当前子无扛旗资格时，仍允许生成“碰旗死亡”候选，由搜索打低分，
 * 这与主裁判 legalTargets 的 suicide 口径一致。 */
function flagMineLocked(cells, enemySide, sw, cachedMines) {
  if (!sw || sw.flagNeedMinesCleared === false) return { locked: false, mines: 0 };
  const mines = cachedMines >= 0 ? cachedMines : countAliveKind(cells, enemySide, 11);
  return { locked: mines > 0, mines: mines };
}

/* 战斗裁决（镜像参考 resolveBattle；eng = 攻方是否拥有工兵职能） */
function resolveBattle(ak, dk, sw, eng) {
  const r = { atkDies: false, defDies: false, flag: false, result: '' };
  if (ak === 10) { // 炸弹
    if (dk === 12) {
      if (sw.bombCanKillFlag) { r.atkDies = true; r.defDies = true; r.flag = true; r.result = 'flag'; }
      else { r.atkDies = true; r.result = 'bombSelfOnFlag'; }
    } else { r.atkDies = true; r.defDies = true; r.result = 'mutual'; }
    return r;
  }
  if (dk === 10) { r.atkDies = true; r.defDies = true; r.result = 'mutual'; return r; }
  if (dk === 11) { // 地雷
    if (ak === 9 || eng) {
      r.defDies = true; r.result = 'digMine';
      if (!sw.gongbingSurviveMine) { r.atkDies = true; r.result = 'mutual'; }
    } else { r.atkDies = true; r.result = 'hitMine'; }
    return r;
  }
  if (dk === 12) { // 军旗
    if (ak === 9 || eng || !sw.onlyGongbingCarryFlag) { r.defDies = true; r.flag = true; r.result = 'flag'; }
    else { r.atkDies = true; r.result = 'flagDeny'; }
    return r;
  }
  const ar = G.KIND_RANK[ak], dr = G.KIND_RANK[dk];
  if (ar > dr) { r.defDies = true; r.result = 'win'; }
  else if (ar < dr) { r.atkDies = true; r.result = 'lose'; }
  else { r.atkDies = true; r.defDies = true; r.result = 'mutual'; }
  return r;
}

/* ---------- 走法生成 ---------- */
const _bfsSeen = new Int32Array(G.N);
let _bfsStamp = 0;
const _queue = new Uint8Array(G.N);

function genMoves(cells, side, sw, out) {
  out.length = 0;
  const base = side * 12;
  const other = 1 - side;
  let enemyMines = -1;
  const hqCap = sw.hqCapturable !== false;
  const gbTurn = sw.gongbingRailTurn !== false;

  for (let i = 0; i < G.N; i++) {
    const code = cells[i];
    if (code === 0) continue;
    const ps = code > 12 ? 1 : 0;
    if (ps !== side) continue;
    const k = code - base;
    if (k === 11 || k === 12) continue; // 地雷/军旗不可动
    if (G.IS_HQ[i]) continue;           // 入大本营即冻结

    // 单步（公路 + 行营斜线）
    const road = G.ROADADJ[i];
    for (let q = 0; q < road.length; q++) {
      const j = road[q];
      const t = cells[j];
      if (t === 0) { out.push((i << 6) | j); continue; }
      const ts = t > 12 ? 1 : 0;
      if (ts === side) continue;
      if (G.IS_CAMP[j]) continue;
      if (!hqCap && G.IS_HQ[j]) continue;
      const tk = t - ts * 12;
      if (tk === 12) {
        const mineState = flagMineLocked(cells, other, sw, enemyMines);
        enemyMines = mineState.mines;
        if (mineState.locked) continue;
      }
      out.push((i << 6) | j);
    }

    // 铁路多步
    if (k === 9 && gbTurn) {
      _bfsStamp++;
      const st = _bfsStamp;
      _bfsSeen[i] = st;
      let qh = 0, qt = 0;
      _queue[qt++] = i;
      while (qh < qt) {
        const cur = _queue[qh++];
        const nb = G.RAILADJ[cur];
        for (let q = 0; q < nb.length; q++) {
          const j = nb[q];
          if (_bfsSeen[j] === st) continue;
          _bfsSeen[j] = st;
          const t = cells[j];
          if (t === 0) { out.push((i << 6) | j); _queue[qt++] = j; continue; }
          const ts = t > 12 ? 1 : 0;
          if (ts === side) continue;
          if (G.IS_CAMP[j]) continue;
          if (!hqCap && G.IS_HQ[j]) continue;
          const tk = t - ts * 12;
          if (tk === 12) {
            const mineState = flagMineLocked(cells, other, sw, enemyMines);
            enemyMines = mineState.mines;
            if (mineState.locked) continue;
          }
          out.push((i << 6) | j);
        }
      }
    } else {
      const rays = G.RAYS[i];
      for (let r = 0; r < rays.length; r++) {
        const ray = rays[r];
        for (let q = 0; q < ray.length; q++) {
          const j = ray[q];
          const t = cells[j];
          if (t === 0) { out.push((i << 6) | j); continue; }
          const ts = t > 12 ? 1 : 0;
          if (ts !== side) {
            if (!G.IS_CAMP[j] && (hqCap || !G.IS_HQ[j])) {
              const tk = t - ts * 12;
              let ok = true;
              if (tk === 12) {
                const mineState = flagMineLocked(cells, other, sw, enemyMines);
                enemyMines = mineState.mines;
                if (mineState.locked) ok = false;
              }
              if (ok) out.push((i << 6) | j);
            }
          }
          break; // 射线被占即止
        }
      }
    }
  }
  return out;
}

/* 走子/吃子结算（cells 原地修改）；返回 undo 供回溯 */
function doMove(cells, from, to, sw) {
  const ac = cells[from], dc = cells[to];
  const u = { from, to, ac, dc, win: false, flagWin: false };
  if (dc === 0) { cells[from] = 0; cells[to] = ac; return u; }
  const side = ac > 12 ? 1 : 0;
  const dside = dc > 12 ? 1 : 0;
  if (dside === side) { u.illegal = true; return u; }
  const ak = ac - side * 12, dk = dc - dside * 12;
  const eng = !!(engineerMask(cells, side) & (1 << (ak - 1)));
  const r = resolveBattle(ak, dk, sw, eng);
  if (r.flag) { u.win = true; u.flagWin = true; return u; }
  if (r.atkDies && r.defDies) { cells[from] = 0; cells[to] = 0; u.mutual = true; }
  else if (r.atkDies) { cells[from] = 0; }
  else if (r.defDies) { cells[from] = 0; cells[to] = ac; }
  else { cells[from] = 0; cells[to] = ac; }
  return u;
}
function undoMove(cells, u) {
  if (u.flagWin || u.illegal) return;
  cells[u.from] = u.ac; cells[u.to] = u.dc;
}

module.exports = {
  DEFAULT_SW, makeSw, inheritorKind, engineerMask, isEngineerRole,
  hasAliveKind, countAliveKind, flagMineLocked, resolveBattle, genMoves, doMove, undoMove
};

};
/* ---- core/geometry4.js ---- */
_mods["core/geometry4.js"] = function (exports, require, module) {
/* ============================================================
 * 星火引擎 —— 四国军棋棋盘几何（129 格：4 阵营各 30 格 + 中央九宫 9 格）
 * 与烽火 software 的 Board.build4p() 完全同构（已用差分测试校验）：
 *   座位 0=南 1=西 2=北 3=东；行棋顺序 0→3→2→1；
 *   中央九宫：4 星位 + 4 边宫 + 1 中宫；外切弧形铁路 4 条。
 * 索引顺序与 board.js 的 cells 顺序一致，便于直接对接 host 的 cell id。
 * ============================================================ */
'use strict';

const N = 129;
const SEAT_CELLS = 30;

/* 中央九宫 id 与索引（顺序与 host Board.build4p 的 cells 追加顺序一致） */
const X_IDS = ['x-SW', 'x-S', 'x-SE', 'x-W', 'x-C', 'x-E', 'x-NW', 'x-N', 'x-NE'];
const X_INDEX = {};
X_IDS.forEach((id, i) => { X_INDEX[id] = 120 + i; });

const CELL_TYPE = { STATION: 0, CAMP: 1, HQ: 2, XING: 3, BIAN: 4, ZHONG: 5 };

const IS_CAMP = new Uint8Array(N);
const IS_HQ = new Uint8Array(N);
const OWNER = new Int8Array(N).fill(-1);
const LOCAL_ROW = new Uint8Array(N);
const LOCAL_COL = new Uint8Array(N);
const CELL_TYPE_A = new Uint8Array(N);

const CAMP_RC = [[2, 2], [2, 4], [3, 3], [4, 2], [4, 4]];
const HQ_RC = [[6, 2], [6, 4]];

function idx4(seat, r, c) { return seat * SEAT_CELLS + (r - 1) * 5 + (c - 1); }
function cellId4(seat, r, c) { return 's' + seat + 'r' + r + 'c' + c; }

/* ---------- 阵营格元数据 ---------- */
const CAMP_SET = new Set();
CAMP_RC.forEach(([r, c]) => CAMP_SET.add(r * 10 + c));
const HQ_SET = new Set();
HQ_RC.forEach(([r, c]) => HQ_SET.add(r * 10 + c));

for (let seat = 0; seat < 4; seat++) {
  for (let r = 1; r <= 6; r++) {
    for (let c = 1; c <= 5; c++) {
      const i = idx4(seat, r, c);
      OWNER[i] = seat;
      LOCAL_ROW[i] = r;
      LOCAL_COL[i] = c;
      if (CAMP_SET.has(r * 10 + c)) { IS_CAMP[i] = 1; CELL_TYPE_A[i] = CELL_TYPE.CAMP; }
      else if (HQ_SET.has(r * 10 + c)) { IS_HQ[i] = 1; CELL_TYPE_A[i] = CELL_TYPE.HQ; }
    }
  }
}
X_IDS.forEach((id) => {
  const i = X_INDEX[id];
  if (id === 'x-C') CELL_TYPE_A[i] = CELL_TYPE.ZHONG;
  else if (id === 'x-SW' || id === 'x-SE' || id === 'x-NW' || id === 'x-NE') CELL_TYPE_A[i] = CELL_TYPE.XING;
  else CELL_TYPE_A[i] = CELL_TYPE.BIAN;
});

/* ---------- 边（公路/铁路） ---------- */
const edgeMap = new Map(); // key = lo*N+hi -> 1 rail / 0 road
function addEdge(a, b, rail) {
  if (a === b) return;
  const lo = a < b ? a : b, hi = a < b ? b : a;
  const key = lo * N + hi;
  if (edgeMap.has(key)) { if (rail) edgeMap.set(key, 1); }
  else edgeMap.set(key, rail ? 1 : 0);
}
function addEdgeId(a, b, rail) {
  const ia = a in X_INDEX ? X_INDEX[a] : cellIdToIdx4(a);
  const ib = b in X_INDEX ? X_INDEX[b] : cellIdToIdx4(b);
  if (ia < 0 || ib < 0) throw new Error('geometry4: unknown edge ' + a + ' - ' + b);
  addEdge(ia, ib, rail);
}
function cellIdToIdx4(id) {
  if (id in X_INDEX) return X_INDEX[id];
  if (id.length !== 6) return -1;
  const seat = id.charCodeAt(1) - 48, r = id.charCodeAt(3) - 48, c = id.charCodeAt(5) - 48;
  if (seat < 0 || seat > 3 || r < 1 || r > 6 || c < 1 || c > 5) return -1;
  return idx4(seat, r, c);
}
function idx4ToCellId(i) {
  if (i >= 120) return X_IDS[i - 120];
  const seat = (i / SEAT_CELLS) | 0, rem = i - seat * SEAT_CELLS;
  return 's' + seat + 'r' + (((rem / 5) | 0) + 1) + 'c' + ((rem % 5) + 1);
}

/* 阵营内部连线：与 host campInternalEdges 同构 */
for (let seat = 0; seat < 4; seat++) {
  for (let r = 1; r <= 6; r++) {
    for (let c = 1; c <= 5; c++) {
      const i = idx4(seat, r, c);
      if (r < 6) addEdge(i, idx4(seat, r + 1, c), ((c === 1 || c === 5) && r <= 4) ? 1 : 0);
      if (c < 5) addEdge(i, idx4(seat, r, c + 1), (r === 1 || r === 5) ? 1 : 0);
      if (IS_CAMP[i]) {
        const dirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
        for (const [dr, dc] of dirs) {
          const rr = r + dr, cc = c + dc;
          if (rr >= 1 && rr <= 6 && cc >= 1 && cc <= 5) addEdge(i, idx4(seat, rr, cc), 0);
        }
      }
    }
  }
}

/* 中央九宫环线 + 中宫十字（铁路） */
['x-SW|x-S', 'x-S|x-SE', 'x-SE|x-E', 'x-E|x-NE', 'x-NE|x-N', 'x-N|x-NW', 'x-NW|x-W', 'x-W|x-SW',
  'x-S|x-C', 'x-N|x-C', 'x-W|x-C', 'x-E|x-C'].forEach((p) => {
  const q = p.split('|'); addEdgeId(q[0], q[1], 1);
});
/* 各方锋线与九宫（铁路） */
addEdgeId('s0r1c1', 'x-SW', 1); addEdgeId('s0r1c5', 'x-SE', 1);
addEdgeId('s1r1c1', 'x-NW', 1); addEdgeId('s1r1c5', 'x-SW', 1);
addEdgeId('s2r1c1', 'x-NE', 1); addEdgeId('s2r1c5', 'x-NW', 1);
addEdgeId('s3r1c1', 'x-SE', 1); addEdgeId('s3r1c5', 'x-NE', 1);
/* 四国交界外切弧形铁路 */
addEdgeId('s0r1c1', 's1r1c5', 1); addEdgeId('s0r1c5', 's3r1c1', 1);
addEdgeId('s1r1c1', 's2r1c5', 1); addEdgeId('s2r1c1', 's3r1c5', 1);
/* 公路：锋线中路 → 边宫 */
addEdgeId('s0r1c3', 'x-S', 1); addEdgeId('s1r1c3', 'x-W', 1);
addEdgeId('s2r1c3', 'x-N', 1); addEdgeId('s3r1c3', 'x-E', 1);

/* ---------- 拐点表 ---------- */
const TURNS = new Array(N).fill(null);
function setTurn(cell, a, b, cls) {
  if (!TURNS[cell]) TURNS[cell] = new Map();
  TURNS[cell].set(a * N + b, cls);
  TURNS[cell].set(b * N + a, cls);
}
const idIdx = (id) => (id in X_INDEX ? X_INDEX[id] : cellIdToIdx4(id));

/* 星位：相对方向直通，其余直角 */
function star(id, n, s, w, e) {
  const c = idIdx(id), N_ = idIdx(n), S_ = idIdx(s), W_ = idIdx(w), E_ = idIdx(e);
  setTurn(c, N_, S_, 'str'); setTurn(c, W_, E_, 'str');
  [N_, S_].forEach((a) => { [W_, E_].forEach((b) => setTurn(c, a, b, 'rt')); });
}
star('x-SW', 'x-W', 's0r1c1', 's1r1c5', 'x-S');
star('x-SE', 'x-E', 's0r1c5', 'x-S', 's3r1c1');
star('x-NW', 's2r1c5', 'x-W', 's1r1c1', 'x-N');
star('x-NE', 's2r1c1', 'x-E', 'x-N', 's3r1c5');
/* 边宫 */
function bian(id, w, e, c, railNb) {
  const C_ = idIdx(id), W_ = idIdx(w), E_ = idIdx(e), X_ = idIdx(c), R_ = idIdx(railNb);
  setTurn(C_, W_, E_, 'str');
  setTurn(C_, R_, X_, 'str');
  setTurn(C_, W_, X_, 'rt'); setTurn(C_, E_, X_, 'rt');
  setTurn(C_, W_, R_, 'rt'); setTurn(C_, E_, R_, 'rt');
}
bian('x-S', 'x-SW', 'x-SE', 'x-C', 's0r1c3');
bian('x-N', 'x-NW', 'x-NE', 'x-C', 's2r1c3');
bian('x-W', 'x-SW', 'x-NW', 'x-C', 's1r1c3');
bian('x-E', 'x-SE', 'x-NE', 'x-C', 's3r1c3');
/* 锋线中点与边宫直连（铁路） */
{
  const midBian = { 0: 'x-S', 1: 'x-W', 2: 'x-N', 3: 'x-E' };
  for (let seat = 0; seat < 4; seat++) {
    const m = idx4(seat, 1, 3), l = idx4(seat, 1, 2), r = idx4(seat, 1, 4), x = idIdx(midBian[seat]);
    setTurn(m, l, r, 'str');
    setTurn(m, l, x, 'rt'); setTurn(m, r, x, 'rt');
  }
}
/* 中宫 */
{
  const C_ = idIdx('x-C');
  setTurn(C_, idIdx('x-N'), idIdx('x-S'), 'str');
  setTurn(C_, idIdx('x-W'), idIdx('x-E'), 'str');
  setTurn(C_, idIdx('x-N'), idIdx('x-W'), 'rt'); setTurn(C_, idIdx('x-N'), idIdx('x-E'), 'rt');
  setTurn(C_, idIdx('x-S'), idIdx('x-W'), 'rt'); setTurn(C_, idIdx('x-S'), idIdx('x-E'), 'rt');
}
/* 锋线两端 T 枢纽 */
function starOfCampSide(seat, side) {
  return {
    0: { L: 'x-SW', R: 'x-SE' }, 1: { L: 'x-NW', R: 'x-SW' },
    2: { L: 'x-NE', R: 'x-NW' }, 3: { L: 'x-SE', R: 'x-NE' }
  }[seat][side];
}
function adjacentCorner(seat, side) {
  return {
    0: { L: 's1r1c5', R: 's3r1c1' }, 1: { L: 's2r1c5', R: 's0r1c1' },
    2: { L: 's3r1c5', R: 's1r1c1' }, 3: { L: 's0r1c5', R: 's2r1c1' }
  }[seat][side];
}
for (let seat = 0; seat < 4; seat++) {
  for (const side of ['L', 'R']) {
    const cell = side === 'L' ? idx4(seat, 1, 1) : idx4(seat, 1, 5);
    const frontNb = side === 'L' ? idx4(seat, 1, 2) : idx4(seat, 1, 4);
    const colNb = side === 'L' ? idx4(seat, 2, 1) : idx4(seat, 2, 5);
    const starNb = idIdx(starOfCampSide(seat, side));
    const diagNb = idIdx(adjacentCorner(seat, side));
    setTurn(cell, colNb, starNb, 'str');
    setTurn(cell, frontNb, starNb, 'rt');
    setTurn(cell, frontNb, colNb, 'rt');
    setTurn(cell, diagNb, colNb, 'str');
    setTurn(cell, diagNb, frontNb, 'rt');
    setTurn(cell, diagNb, starNb, 'rt');
  }
  /* 第 5 行角 L 枢纽 */
  setTurn(idx4(seat, 5, 1), idx4(seat, 4, 1), idx4(seat, 5, 2), 'rt');
  setTurn(idx4(seat, 5, 5), idx4(seat, 4, 5), idx4(seat, 5, 4), 'rt');
}

/* ---------- 邻接表 ---------- */
const ADJ = [], RAILADJ = [], ROADADJ = [];
for (let i = 0; i < N; i++) { ADJ.push([]); RAILADJ.push([]); ROADADJ.push([]); }
for (const [key, rail] of edgeMap) {
  const a = (key / N) | 0, b = key % N;
  ADJ[a].push({ to: b, rail: !!rail }); ADJ[b].push({ to: a, rail: !!rail });
  if (rail) { RAILADJ[a].push(b); RAILADJ[b].push(a); }
  else { ROADADJ[a].push(b); ROADADJ[b].push(a); }
}

/* ---------- 普通棋子铁路直线射线（拐点表 str 方向） ---------- */
function straightNext(prev, cur) {
  const t = TURNS[cur], nb = RAILADJ[cur];
  if (!t) {
    if (nb.length === 2) {
      const other = nb[0] === prev ? nb[1] : nb[0];
      return other !== undefined && other !== prev ? [other] : [];
    }
    return [];
  }
  const res = [];
  for (const nx of nb) {
    if (nx === prev) continue;
    const cls = t.get(prev * N + nx);
    if ((cls === undefined ? 'rt' : cls) === 'str') res.push(nx);
  }
  return res;
}
const RAYS = new Array(N).fill(null).map(() => []);
function walkRay(prev, cur, path, visited, out) {
  const nexts = straightNext(prev, cur);
  if (!nexts.length) { out.push(path.slice()); return; }
  for (const nx of nexts) {
    if (visited.has(nx)) { out.push(path.slice()); continue; }
    visited.add(nx);
    path.push(nx);
    walkRay(cur, nx, path, visited, out);
    path.pop();
    visited.delete(nx);
  }
}
for (let i = 0; i < N; i++) {
  for (const nb of RAILADJ[i]) {
    const vis = new Set([i, nb]);
    walkRay(i, nb, [nb], vis, RAYS[i]);
  }
}

/* ---------- 全源最短路（BFS，无权） ---------- */
const DIST = new Int16Array(N * N).fill(32000);
for (let s = 0; s < N; s++) {
  const base = s * N, d = DIST.subarray(base, base + N);
  d[s] = 0;
  const q = new Int16Array(N);
  let qh = 0, qt = 0; q[qt++] = s;
  while (qh < qt) {
    const u = q[qh++];
    const du = d[u] + 1;
    for (const e of ADJ[u]) if (d[e.to] === 32000) { d[e.to] = du; q[qt++] = e.to; }
  }
}
function dist(a, b) { return DIST[a * N + b]; }

const HQ_CELLS = [0, 1, 2, 3].map((seat) => [idx4(seat, 6, 2), idx4(seat, 6, 4)]);
const FLAG_HOME = HQ_CELLS;

module.exports = {
  N, SEAT_CELLS, SEAT_COUNT: 4, COLS: 5,
  X_IDS, X_INDEX, CELL_TYPE: CELL_TYPE_A, CELL_TYPE_ENUM: CELL_TYPE,
  IS_CAMP, IS_HQ, OWNER, LOCAL_ROW, LOCAL_COL,
  ADJ, RAILADJ, ROADADJ, TURNS, RAYS, DIST, dist,
  HQ_CELLS, FLAG_HOME,
  idx4, cellId4, cellIdToIdx4, idx4ToCellId
};

};
/* ---- core/rules4.js ---- */
_mods["core/rules4.js"] = function (exports, require, module) {
/* ============================================================
 * 星火引擎 —— 四国军棋规则内核（129 格 / 4 座位 / 连横合纵 & 乱世争锋）
 * 与烽火 1.2.2 Rules 语义逐条对齐（差分校验）：
 *   cells = Uint8Array(129)，0 空；code = side*12 + kind（1..48）
 *   side = ((code-1)/12)|0，kind = code - side*12（1..12 同两国）
 *   走法编码：(from << 8) | to
 *   fourMode: 'allies'（0-2、1-3 同盟）| 'chaos'（各自为战）
 * ============================================================ */
'use strict';
const G = require('./geometry4.js');

const N = G.N;
const CAMP = G.CELL_TYPE_ENUM.CAMP;
const HQ = G.CELL_TYPE_ENUM.HQ;

const DEFAULT_SW = {
  flagRevealOnCommanderDeath: true,
  flagNeedMinesCleared: true,
  onlyGongbingCarryFlag: true,
  bombCanKillFlag: false,
  revealLevel: 2,
  hqCapturable: true,
  mineMinRow: 5,
  bombBannedRow: 1,
  allyShareIntel: true,
  allyEnterCamps: false,
  moveTimeLimit: 25,
  timeoutLossCount: 5,
  drawNoCaptureMoves: 120,
  gongbingRailTurn: true,
  gongbingSurviveMine: true,
  stuckLose: true
};

const KIND_COUNT = [0, 1, 1, 2, 2, 2, 2, 3, 3, 3, 2, 3, 1];
const KIND_RANK = [0, 40, 39, 38, 37, 36, 35, 34, 33, 32, 0, 0, 0];
const KIND_VALUE = [0, 100, 80, 65, 50, 40, 32, 24, 18, 24, 46, 26, 0];

function sideOf(code) { return ((code - 1) / 12) | 0; }
function kindOf(code) { return code - sideOf(code) * 12; }
function mkMv(from, to) { return (from << 8) | to; }

/* ---------- 阵营关系 ---------- */
function isAllies(a, b, fourMode) {
  if (a === b) return true;
  if (fourMode === 'chaos') return false;
  return ((a + 2) % 4) === b;
}
/* 敌方座位列表（allies：相对两家；chaos：其余三家） */
const _enemiesCache = {};
function enemiesOf(side, fourMode) {
  const key = side + '|' + (fourMode === 'chaos' ? 'c' : 'a');
  let e = _enemiesCache[key];
  if (!e) {
    e = [];
    for (let s = 0; s < 4; s++) if (s !== side && !isAllies(side, s, fourMode)) e.push(s);
    _enemiesCache[key] = e;
  }
  return e;
}
const TURN_ORDER = [0, 3, 2, 1];
function nextSeat(side) {
  const k = TURN_ORDER.indexOf(side);
  return TURN_ORDER[(k + 1) & 3];
}

/* ---------- 工兵职能继承（同两国） ---------- */
function inheritorKind(cells, side) {
  const base = side * 12;
  let maxK = 0;
  for (let i = 0; i < N; i++) {
    const c = cells[i];
    if (c <= base || c > base + 12) continue;
    const k = c - base;
    if (k === 9) return 0;
    if (k < 9 && k > maxK) maxK = k;
  }
  return maxK;
}
function engineerMask(cells, side) {
  const inh = inheritorKind(cells, side);
  return inh ? ((1 << 8) | (1 << (inh - 1))) : (1 << 8);
}
function isEngineerRole(cells, side, kind) {
  return !!(engineerMask(cells, side) & (1 << (kind - 1)));
}
function hasAliveKind(cells, side, kind) {
  const code = side * 12 + kind;
  for (let i = 0; i < N; i++) if (cells[i] === code) return true;
  return false;
}
function countAliveKind(cells, side, kind) {
  const code = side * 12 + kind;
  let n = 0;
  for (let i = 0; i < N; i++) if (cells[i] === code) n++;
  return n;
}
function aliveMask(cells) {
  let mask = 0;
  for (let i = 0; i < N; i++) {
    const c = cells[i];
    if (c) mask |= 1 << sideOf(c);
  }
  return mask;
}
function aliveSeats(cells) {
  const mask = aliveMask(cells);
  const seen = [false, false, false, false];
  let cnt = 0;
  for (let s = 0; s < 4; s++) {
    if (mask & (1 << s)) { seen[s] = true; cnt++; }
  }
  seen[4] = cnt;
  return seen;
}

/* ---------- 战斗裁决（镜像 host resolveBattle；eng=攻方拥有工兵职能） ----------
 * 返回 { atkDies, defDies, flag, result }；行营 safe island 由走法生成保证不进入。 */
function resolveBattle(ak, dk, sw, eng) {
  const r = { atkDies: false, defDies: false, flag: false, result: '' };
  if (ak === 10) { // 炸弹
    if (dk === 12) {
      if (sw.bombCanKillFlag) { r.atkDies = true; r.defDies = true; r.flag = true; r.result = 'flag'; }
      else { r.atkDies = true; r.result = 'bombSelfOnFlag'; }
    } else { r.atkDies = true; r.defDies = true; r.result = 'mutual'; }
    return r;
  }
  if (dk === 10) { r.atkDies = true; r.defDies = true; r.result = 'mutual'; return r; }
  if (dk === 11) { // 地雷
    if (ak === 9 || eng) {
      r.defDies = true; r.result = 'digMine';
      if (!sw.gongbingSurviveMine) { r.atkDies = true; r.result = 'mutual'; }
    } else { r.atkDies = true; r.result = 'hitMine'; }
    return r;
  }
  if (dk === 12) { // 军旗
    if (ak === 9 || eng || !sw.onlyGongbingCarryFlag) { r.defDies = true; r.flag = true; r.result = 'flag'; }
    else { r.atkDies = true; r.result = 'flagDeny'; }
    return r;
  }
  const ar = KIND_RANK[ak], dr = KIND_RANK[dk];
  if (ar > dr) { r.defDies = true; r.result = 'win'; }
  else if (ar < dr) { r.atkDies = true; r.result = 'lose'; }
  else { r.atkDies = true; r.defDies = true; r.result = 'mutual'; }
  return r;
}

/* ---------- 走法生成辅助 ---------- */
const _bfsSeen = new Int32Array(N);
let _bfsStamp = 0;
const _mvSeen = new Int32Array(N);   // 单回合走法去重（铁路射线分叉会共享前缀）
let _mvStamp = 0;
const _queue = new Uint8Array(N);
const _mineCnt = new Int8Array(4);

/* 落点判定：0=不可入/不可攻；1=空格可入；2=敌子可攻（军旗锁已判定） */
function landCode(cells, j, side, sw, fourMode) {
  const t = cells[j];
  if (t === 0) {
    const own = G.OWNER[j];
    if (own >= 0 && own !== side && isAllies(side, own, fourMode) && !sw.allyEnterCamps) {
      const ct = G.CELL_TYPE[j];
      if (ct === CAMP || ct === HQ) return 0;
    }
    return 1;
  }
  const ts = sideOf(t);
  if (ts === side) return 0;
  if (isAllies(side, ts, fourMode)) return 0;   // 同盟占格不可穿/停
  if (G.IS_CAMP[j]) return 0;                    // 行营安全岛
  if (sw.hqCapturable === false && G.IS_HQ[j]) return 0;
  const tk = kindOf(t);
  if (tk === 12) {
    if (sw.flagNeedMinesCleared !== false && _mineCnt[ts] > 0) return 0;
  }
  return 2;
}

function genMoves(cells, side, sw, fourMode, out, capOnly) {
  out.length = 0;
  const base = side * 12;
  const hqCap = sw.hqCapturable !== false;
  const gbTurn = sw.gongbingRailTurn !== false;
  _mineCnt.fill(-1);
  function minesOf(s) {
    let m = _mineCnt[s];
    if (m < 0) { m = countAliveKind(cells, s, 11); _mineCnt[s] = m; }
    return m;
  }
  function land(j) {
    const t = cells[j];
    if (t === 0) {
      const own = G.OWNER[j];
      if (own >= 0 && own !== side && isAllies(side, own, fourMode) && !sw.allyEnterCamps) {
        const ct = G.CELL_TYPE[j];
        if (ct === CAMP || ct === HQ) return 0;
      }
      return 1;
    }
    const ts = sideOf(t);
    if (ts === side) return 0;
    if (isAllies(side, ts, fourMode)) return 0;
    if (G.IS_CAMP[j]) return 0;
    if (!hqCap && G.IS_HQ[j]) return 0;
    const tk = t - ts * 12;
    if (tk === 12 && sw.flagNeedMinesCleared !== false && minesOf(ts) > 0) return 0;
    return 2;
  }

  for (let i = 0; i < N; i++) {
    const code = cells[i];
    if (code === 0) continue;
    if (sideOf(code) !== side) continue;
    const k = code - base;
    if (k === 11 || k === 12) continue; // 地雷/军旗不可动
    if (G.IS_HQ[i]) continue;           // 入大本营即冻结
    const ms = ++_mvStamp;

    // 单步（公路 + 行营斜线；铁路邻格由下面铁路段统一生成，避免重复走法）
    const adj = G.ADJ[i];
    for (let q = 0; q < adj.length; q++) {
      const e = adj[q];
      if (e.rail) continue;
      const j = e.to;
      const lc = land(j);
      if (lc && !(capOnly && lc === 1) && _mvSeen[j] !== ms) { _mvSeen[j] = ms; out.push((i << 8) | j); }
    }

    // 铁路多步
    if (k === 9 && gbTurn) {
      // 工兵：铁路任意转弯（BFS；不可落格阻断延伸，占格敌子可吃但终止）
      _bfsStamp++;
      const st = _bfsStamp;
      _bfsSeen[i] = st;
      let qh = 0, qt = 0;
      _queue[qt++] = i;
      while (qh < qt) {
        const cur = _queue[qh++];
        const nb = G.RAILADJ[cur];
        for (let q = 0; q < nb.length; q++) {
          const j = nb[q];
          if (_bfsSeen[j] === st) continue;
          const lc = land(j);
          if (!lc) continue;
          _bfsSeen[j] = st;
          if (!capOnly || lc === 2) out.push((i << 8) | j);
          if (lc === 1) _queue[qt++] = j;
        }
      }
    } else {
      // 常规子：仅可沿直线（str）铁路通道移动
      const rays = G.RAYS[i];
      for (let r = 0; r < rays.length; r++) {
        const ray = rays[r];
        for (let q = 0; q < ray.length; q++) {
          const j = ray[q];
          const lc = land(j);
          if (lc === 1) { if (!capOnly && _mvSeen[j] !== ms) { _mvSeen[j] = ms; out.push((i << 8) | j); } continue; }
          if (lc === 2 && _mvSeen[j] !== ms) { _mvSeen[j] = ms; out.push((i << 8) | j); }
          break; // 占格或不可落格：射线终止
        }
      }
    }
  }
  return out;
}

/* ---------- 走子结算 ----------
 * 返回 undo：{ from, to, ac, dc, flagWin, elim:[{side, removed:[[idx,code]...]}], term }
 *   term: 0 未终局；1 行动方（队）胜；-1 行动方（队）负；2 和棋
 * 行动方固定为 ac 的座位（由调用者保证 cells[from] 属行动方）。 */
function doMove(cells, from, to, sw, fourMode) {
  const ac = cells[from], dc = cells[to];
  const u = { from: from, to: to, ac: ac, dc: dc, flagWin: false, elim: null, term: 0 };
  if (dc === 0) { cells[from] = 0; cells[to] = ac; return u; }
  const side = sideOf(ac), dside = sideOf(dc);
  if (dside === side || isAllies(side, dside, fourMode)) { u.illegal = true; return u; }
  const ak = ac - side * 12, dk = dc - dside * 12;
  // 军旗保护：守方尚有存活地雷时攻击其军旗非法（与 host legalTargets 一致，拒绝走法不改变局面）
  if (dk === 12 && sw.flagNeedMinesCleared !== false && hasAliveKind(cells, dside, 11)) {
    u.illegal = true; return u;
  }
  // 仅攻击地雷/军旗时才需要工兵职能判定（避免每步全盘扫描）
  const eng = ak === 9 || ((dk === 11 || dk === 12) && !!(engineerMask(cells, side) & (1 << (ak - 1))));
  const r = resolveBattle(ak, dk, sw, eng);
  if (r.flag) {
    // 扛旗成功：防守方全军覆没（无论攻方是否同尽）
    cells[from] = 0;
    cells[to] = 0;
    u.flagWin = true;
    u.elim = _eliminateSide(cells, dside);
    // 攻方同尽（炸弹炸旗：bombCanKillFlag）时攻击子已离开棋盘
    if (!r.atkDies) cells[to] = ac;
    u.term = _gameTerm(cells, side, fourMode);
    return u;
  }
  if (r.atkDies && r.defDies) { cells[from] = 0; cells[to] = 0; u.mutual = true; }
  else if (r.atkDies) { cells[from] = 0; }
  else if (r.defDies) { cells[from] = 0; cells[to] = ac; }
  else { cells[from] = 0; cells[to] = ac; }
  u.result = r.result;
  return u;
}

/* 移除某座位全部存活棋子，返回记录供回溯 */
function _eliminateSide(cells, side) {
  const removed = [];
  for (let i = 0; i < N; i++) {
    const c = cells[i];
    if (c && sideOf(c) === side) { removed.push(i, c); cells[i] = 0; }
  }
  return { side: side, removed: removed };
}

/* 终局判定（行动方 s 视角）：0 继续；1 行动方胜；-1 行动方负；2 和 */
function _gameTerm(cells, s, fourMode) {
  const mask = aliveMask(cells);
  if (fourMode === 'chaos') {
    let n = 0;
    for (let q = 0; q < 4; q++) if (mask & (1 << q)) n++;
    if (n <= 1) return (mask & (1 << s)) ? 1 : (n === 0 ? 2 : -1);
    return 0;
  }
  const teamA = !!(mask & ((1 << 0) | (1 << 2)));
  const teamB = !!(mask & ((1 << 1) | (1 << 3)));
  if (teamA && teamB) return 0;
  if (!teamA && !teamB) return 2;
  // 仅剩一方存活：行动方 s 与该方同队即胜
  const sTeamA = (s === 0 || s === 2);
  return (sTeamA === teamA) ? 1 : -1;
}

function undoMove(cells, u) {
  if (!u || u.illegal) return;
  if (u.elim) {
    const rem = u.elim.removed;
    for (let i = 0; i < rem.length; i += 2) cells[rem[i]] = rem[i + 1];
  }
  cells[u.from] = u.ac;
  cells[u.to] = u.dc;
}

/* 行动顺序中的下一个仍有棋子的座位（跳过已覆没方） */
function nextAliveSeat(cells, side) {
  const mask = aliveMask(cells);
  const k = TURN_ORDER.indexOf(side);
  for (let i = 1; i <= 4; i++) {
    const ns = TURN_ORDER[(k + i) & 3];
    if (mask & (1 << ns)) return ns;
  }
  return side;
}

/* 困毙处理：某方无任何合法走法 → 按 host _checkStuck 整方移除并判负/轮转。
 * 这里只做「移除该方全部棋子」并返回记录 + 终局判定（行动方视角 term）。 */
function stuckElim(cells, s, fourMode) {
  const elim = _eliminateSide(cells, s);
  return { elim: elim, term: _gameTerm(cells, s, fourMode) };
}
function undoStuck(cells, rec) {
  const rem = rec.elim.removed;
  for (let i = 0; i < rem.length; i += 2) cells[rem[i]] = rem[i + 1];
}

/* 简单走子检查（用于模拟：不做全部验证，genMoves 产物一定合法） */

module.exports = {
  N, DEFAULT_SW, KIND_COUNT, KIND_RANK, KIND_VALUE, TURN_ORDER,
  sideOf, kindOf, mkMv, isAllies, enemiesOf, nextSeat, nextAliveSeat,
  inheritorKind, engineerMask, isEngineerRole, hasAliveKind, countAliveKind, aliveSeats,
  resolveBattle, genMoves, doMove, undoMove, stuckElim, undoStuck,
  _gameTerm
};

};
/* ---- ai/eval.js ---- */
_mods["ai/eval.js"] = function (exports, require, module) {
/* ============================================================
 * 暗棋引擎 —— 局面评估 v6（完全信息求值，参数化可演进版）
 * 统一先算「座位 0 视角」总分 v0，再按 side to move 翻转（negamax 约定）。
 * 组成：子力 + 雷数/铁路/行营 + 工兵职能子趋雷（雷未清）/ 扛旗（雷已清）
 *       + 清雷后全体压旗 + 机动底线 + 无职能子惩罚
 * 说明：所有数值都集中在 DEFAULT_PARAMS；外部可传入部分参数覆盖（成长模块演化用），
 *       不传时与 v6 原版逐点一致。
 * ============================================================ */
'use strict';
const G = require('../core/geometry.js');

const MATE = 100000;

/* 子力价值（工兵含排雷/扛旗职能溢价；炸弹可换任意大子；地雷守家+拖延） */
const VAL = [0, 100, 78, 62, 48, 37, 28, 21, 15, 24, 48, 24, 0];

const DEFAULT_PARAMS = {
  val: VAL.slice(1),            // 12 维：司令..军旗
  wMine: 22, wRail: 2.5, wCamp: 6,
  wDigGB: 1.8, wDigOther: 1.2, wDigClose: 6,
  wNearGB: 800, wNearOther: 650,
  wMidGB: 200, wMidOther: 140,
  wFar3GB: 55, wFar3Other: 35,
  wFlagFarGB: 2.2, wFlagFarOther: 1.4,
  wPush: 0.8,
  wMobPen: 16, wNoEng: 60
};

const IS_RAIL = new Uint8Array(G.N);
for (let i = 0; i < G.N; i++) IS_RAIL[i] = G.RAILADJ[i].length > 0 ? 1 : 0;

/* 可注入权重 → 评估函数工厂 */
function makeEvalV6(over) {
  const P = Object.assign({}, DEFAULT_PARAMS, over || {});
  const myVal = [0].concat(P.val);            // 1..12
  const wMine = P.wMine, wRail = P.wRail, wCamp = P.wCamp;
  const wDigGB = P.wDigGB, wDigOther = P.wDigOther, wDigClose = P.wDigClose;
  const wNearGB = P.wNearGB, wNearOther = P.wNearOther;
  const wMidGB = P.wMidGB, wMidOther = P.wMidOther;
  const wFar3GB = P.wFar3GB, wFar3Other = P.wFar3Other;
  const wFlagFarGB = P.wFlagFarGB, wFlagFarOther = P.wFlagFarOther;
  const wPush = P.wPush, wMobPen = P.wMobPen, wNoEng = P.wNoEng;

  const _mine = [new Int8Array(8), new Int8Array(8)];
  const _eng = [new Int8Array(8), new Int8Array(8)];
  const _engK = [new Int8Array(8), new Int8Array(8)]; // 职能子种类：0=原生工兵
  const _movCells = [new Int8Array(30), new Int8Array(30)];

  function attackScore(a, defFlag, defMines, mineBuf, eCnt, engBuf, kindBuf, movCnt, movCells) {
    if (defFlag < 0) return 0;
    let sc = 0;
    if (defMines > 0) {
      for (let q = 0; q < eCnt; q++) {
        const p = engBuf[q];
        const isGB = kindBuf[q] === 0;
        let dm = 99;
        for (let m = 0; m < defMines; m++) {
          const d = G.DIST[p * 60 + mineBuf[m]];
          if (d < dm) dm = d;
        }
        if (dm <= 10) {
          sc += (10 - dm) * (isGB ? wDigGB : wDigOther);
          if (dm <= 1) sc += wDigClose;
        }
      }
    } else {
      for (let q = 0; q < eCnt; q++) {
        const p = engBuf[q];
        const isGB = kindBuf[q] === 0;
        const df = G.DIST[p * 60 + defFlag];
        if (df <= 1) sc += isGB ? wNearGB : wNearOther;
        else if (df === 2) sc += isGB ? wMidGB : wMidOther;
        else if (df === 3) sc += isGB ? wFar3GB : wFar3Other;
        else if (df <= 12) sc += (12 - df) * (isGB ? wFlagFarGB : wFlagFarOther);
      }
      const lim = movCnt < 30 ? movCnt : 30;
      for (let q = 0; q < lim; q++) {
        const p = movCells[q];
        const df = G.DIST[p * 60 + defFlag];
        if (df <= 10) sc += (10 - df) * wPush;
      }
    }
    return sc;
  }

  return function evaluateV6(cells, side, ctx) {
    let mat0 = 0, mat1 = 0;
    let mineCnt0 = 0, mineCnt1 = 0;
    let flag0 = -1, flag1 = -1;
    let mov0 = 0, mov1 = 0, rail0 = 0, rail1 = 0, camp0 = 0, camp1 = 0;
    let gb0 = 0, gb1 = 0, inh0 = 0, inh1 = 0;

    for (let i = 0; i < G.N; i++) {
      const code = cells[i];
      if (!code) continue;
      const s = code > 12 ? 1 : 0;
      const k = code - s * 12;
      if (s === 0) {
        mat0 += myVal[k];
        if (k === 12) flag0 = i;
        else if (k === 11) { if (mineCnt0 < 8) _mine[0][mineCnt0++] = i; }
        else {
          if (mov0 < 30) _movCells[0][mov0] = i;
          mov0++;
          if (IS_RAIL[i]) rail0++;
          if (G.IS_CAMP[i]) camp0++;
          if (k === 9) gb0++;
          else if (k <= 8 && k > inh0) inh0 = k;
        }
      } else {
        mat1 += myVal[k];
        if (k === 12) flag1 = i;
        else if (k === 11) { if (mineCnt1 < 8) _mine[1][mineCnt1++] = i; }
        else {
          if (mov1 < 30) _movCells[1][mov1] = i;
          mov1++;
          if (IS_RAIL[i]) rail1++;
          if (G.IS_CAMP[i]) camp1++;
          if (k === 9) gb1++;
          else if (k <= 8 && k > inh1) inh1 = k;
        }
      }
    }

    let e0 = 0, e1 = 0;
    for (let i = 0; i < G.N; i++) {
      const code = cells[i];
      if (!code) continue;
      const s = code > 12 ? 1 : 0;
      const k = code - s * 12;
      if (s === 0) {
        if (k === 9) { if (e0 < 8) { _eng[0][e0] = i; _engK[0][e0] = 0; e0++; } }
        else if (gb0 === 0 && k === inh0 && k <= 8) { if (e0 < 8) { _eng[0][e0] = i; _engK[0][e0] = k; e0++; } }
      } else {
        if (k === 9) { if (e1 < 8) { _eng[1][e1] = i; _engK[1][e1] = 0; e1++; } }
        else if (gb1 === 0 && k === inh1 && k <= 8) { if (e1 < 8) { _eng[1][e1] = i; _engK[1][e1] = k; e1++; } }
      }
    }

    let v0 = mat0 - mat1;
    v0 += (mineCnt0 - mineCnt1) * wMine;
    v0 += (rail0 - rail1) * wRail;
    v0 += (camp0 - camp1) * wCamp;
    v0 += attackScore(0, flag1, mineCnt1, _mine[1], e0, _eng[0], _engK[0], mov0, _movCells[0]);
    v0 -= attackScore(1, flag0, mineCnt0, _mine[0], e1, _eng[1], _engK[1], mov1, _movCells[1]);

    if (mov0 <= 2) v0 -= (3 - mov0) * wMobPen;
    if (mov1 <= 2) v0 += (3 - mov1) * wMobPen;
    if (e0 === 0) v0 -= wNoEng;
    if (e1 === 0) v0 += wNoEng;

    if (side === 0) {
      if (mov0 === 0) return -MATE + 50;
      if (mov1 === 0) return MATE - 150;
      return v0;
    } else {
      if (mov1 === 0) return -MATE + 50;
      if (mov0 === 0) return MATE - 150;
      return -v0;
    }
  };
}

const evaluate = makeEvalV6();

/* 评估档案选择：'v6'（默认，可注入成长权重）| 'acg'（ACG 六项式移植，可注入成长权重） */
function pickEval(profile, weights) {
  if (profile === 'acg') return require('./eval-acg.js').makeAcgEval(weights);
  if (weights && typeof weights === 'object' && Object.keys(weights).length) return makeEvalV6(weights);
  return evaluate;
}
module.exports = { evaluate, MATE, VAL, DEFAULT_PARAMS, makeEvalV6, pickEval };

};
/* ---- ai/eval-acg.js ---- */
_mods["ai/eval-acg.js"] = function (exports, require, module) {
/* ============================================================
 * 暗棋引擎 —— 评估档案「acg」：ACG(open-ai) 六项式评估的忠实移植
 * 来源：烽火军棋 v1.1.7 ACG worker_1223.js evaluate()
 *   F*wMat + R*wFlag + V*wRail + camp*wCamp + dig*wDig + guard*wGuard
 * 说明：ACG 全局格号(row*5+col, 行0..11) 与本引擎 idx 完全同构（已核对四格大本营
 *   {1,3,56,58} 与三座跨界桥 25-30 / 27-32 / 29-34），距离表直接用 G.DIST。
 * 权重可外部注入（成长模块演化用）；不注入时用 ACG tier2 原值。
 * ============================================================ */
'use strict';
const G = require('../core/geometry.js');

const MATE = 100000;

/* ACG 子力分：司令60 军长45 师长32 旅长24 团长18 营长14 连长10 排长7 工兵12 炸弹35 地雷8 军旗0 */
const MAT = [0, 60, 45, 32, 24, 18, 14, 10, 7, 12, 35, 8, 0];

const ACG_W = {
  wMat: 1, wFlag: 12, wRail: 4, wCamp: 8, wDig: 12, wGuard: 4,
  flagRingMax: 8, evalClamp: 4000,
  /* 成长扩展项（默认 0 = 与 ACG 原版完全一致）：
   *   wMob  : 机动子数差（未冻结：非雷/旗且不在大本营）
   *   wAdv  : 越过中线（压入敌方半场）的子数差
   *   wBomb : 炸弹基础分偏移（对手大子存活时更有价值）
   *   wMine : 地雷基础分偏移（清雷前护旗价值）
   *   matShift: 对 MAT 的乘区 12 维（默认 null = 全 1）
   */
  wMob: 0, wAdv: 0, wBomb: 0, wMine: 0, matShift: null
};

const IS_RAIL = new Uint8Array(G.N);
for (let i = 0; i < G.N; i++) IS_RAIL[i] = G.RAILADJ[i].length > 0 ? 1 : 0;

function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }

/* 可注入权重 → 评估函数工厂 */
function makeAcgEval(over) {
  const W = Object.assign({}, ACG_W, over || {});
  const wMat = W.wMat, wFlag = W.wFlag, wRail = W.wRail, wCamp = W.wCamp, wDig = W.wDig, wGuard = W.wGuard;
  const ringMax = W.flagRingMax, evClamp = W.evalClamp;
  const wMob = W.wMob || 0, wAdv = W.wAdv || 0, wBomb = W.wBomb || 0, wMine = W.wMine || 0;
  const ringCut = Math.floor(ringMax / 4);
  const B = new Float64Array(13);
  for (let k = 1; k <= 12; k++) {
    let v = MAT[k];
    if (W.matShift && W.matShift.length >= 12 && W.matShift[k - 1] != null) v *= W.matShift[k - 1];
    if (k === 10) v += wBomb;
    if (k === 11) v += wMine;
    B[k] = v;
  }
  return function evaluateAcg(cells, side, ctx) {
    let mat0 = 0, mat1 = 0, rail0 = 0, rail1 = 0, camp0 = 0, camp1 = 0;
    let eng0 = 0, eng1 = 0, mine0 = 0, mine1 = 0, mob0 = 0, mob1 = 0, adv0 = 0, adv1 = 0;
    let flag0 = -1, flag1 = -1, live0 = 0, live1 = 0;
    for (let i = 0; i < G.N; i++) {
      const c = cells[i];
      if (!c) continue;
      const s = c > 12 ? 1 : 0, k = c - s * 12;
      if (s === 0) mat0 += B[k]; else mat1 += B[k];
      if (k === 11) { if (s === 0) mine0++; else mine1++; continue; }
      if (k === 12) { if (s === 0) flag0 = i; else flag1 = i; continue; }
      if (k === 9) { if (s === 0) eng0++; else eng1++; }
      if (s === 0) {
        live0++; rail0 += IS_RAIL[i]; camp0 += G.IS_CAMP[i];
        if (!G.IS_HQ[i]) mob0++;
        if (i >= 30) adv0++;
      } else {
        live1++; rail1 += IS_RAIL[i]; camp1 += G.IS_CAMP[i];
        if (!G.IS_HQ[i]) mob1++;
        if (i < 30) adv1++;
      }
    }
    let md0 = 99, md1 = 99, ring0 = 0, ring1 = 0;
    for (let i = 0; i < G.N; i++) {
      const c = cells[i];
      if (!c) continue;
      const s = c > 12 ? 1 : 0, k = c - s * 12;
      if (k === 11 || k === 12) continue;
      if (s === 0 && flag1 >= 0) {
        const d = G.DIST[i * 60 + flag1];
        if (d < md0) md0 = d;
        if (d <= ringCut) ring0++;
      } else if (s === 1 && flag0 >= 0) {
        const d = G.DIST[i * 60 + flag0];
        if (d < md1) md1 = d;
        if (d <= ringCut) ring1++;
      }
    }
    const kf = (x) => { const t = ringMax - x; return t < 0 ? 0 : (t > ringMax ? ringMax : t); };
    const ding0 = Math.min(eng0, mine1), ding1 = Math.min(eng1, mine0);
    let v = wMat * (mat0 - mat1) + wFlag * (kf(md0) - kf(md1)) + wRail * (rail0 - rail1)
      + wCamp * (camp0 - camp1) + wDig * (ding0 - ding1) + wGuard * (ring0 - ring1)
      + wMob * (mob0 - mob1) + wAdv * (adv0 - adv1);
    v = clamp(v, -evClamp, evClamp);
    if (side === 0) {
      if (flag0 < 0 || live0 === 0) return -MATE + 50;
      if (flag1 < 0 || live1 === 0) return MATE - 150;
      return v;
    } else {
      if (flag1 < 0 || live1 === 0) return -MATE + 50;
      if (flag0 < 0 || live0 === 0) return MATE - 150;
      return -v;
    }
  };
}

module.exports = { makeAcgEval, ACG_W, MAT };

};
/* ---- ai/belief.js ---- */
_mods["ai/belief.js"] = function (exports, require, module) {
/* ============================================================
 * 暗棋引擎 —— 信念层（不读真值，只吃 observe/eventsSince 视图）
 * 维护每个敌方棋子的军衔约束（来自交战结果/走位/大本营/配额），
 * 并采样“一致世界”（所有军衔分配满足约束与配额）。
 *
 * 采样：先在约束用 DFS 找一个可行分配；再用 MCMC 交换链
 * （在两枚未知棋子间互换军衔，保持配额与域约束）收敛到
 * 约束满足集上的均匀分布 —— 避免 DFS 随机顺序带来的边际偏差。
 * ============================================================ */
'use strict';
const G = require('../core/geometry.js');

const ALL_MASK = (1 << 12) - 1;
const REG_MASK = (1 << 9) - 1;
const BOMB_BIT = 1 << 9;
const MINE_BIT = 1 << 10;
const FLAG_BIT = 1 << 11;
const RANK_GT_MASK = new Int32Array(41);
for (let m = 0; m <= 40; m++) {
  let mask = 0;
  for (let k = 1; k <= 9; k++) if (G.KIND_RANK[k] > m) mask |= (1 << (k - 1));
  RANK_GT_MASK[m] = mask;
}
function popcount(x) { let c = 0; while (x) { x &= x - 1; c++; } return c; }

class Belief {
  constructor(mySeat, sw) {
    this.mySeat = mySeat;
    this.enemySeat = 1 - mySeat;
    this.sw = sw;
    this.info = Object.create(null); // enemyId -> constraint record
    this.processed = new Set();
    this.lastObs = null;
    this.flagCell = -1;
    this.unknowns = [];
    this.rem = new Int16Array(13);
    this.baseCells = new Uint8Array(G.N);
    this.enemyIds = new Set();
    this.stats = { worldsReq: 0, failed: 0, inits: 0 };
    this._chain = null;
  }

  _rec(id) {
    let r = this.info[id];
    if (!r) r = this.info[id] = { minRank: 0, engOnly: false, exact: 0, seenMoved: false };
    return r;
  }

  /* 吃掉战斗事件（参考 Game.eventsSince 的输出；幂等） */
  ingestEvents(events) {
    if (!events) return;
    for (const ev of events) {
      if (!ev) continue;
      const key = (ev.moveNo | 0) + ':' + ev.atkId + ':' + ev.defId;
      if (this.processed.has(key)) continue;
      this.processed.add(key);
      const atkMine = ev.atkSide === this.mySeat, defMine = ev.defSide === this.mySeat;
      if (atkMine && !defMine) {
        // 我方攻，敌方守
        const rec = this._rec(ev.defId);
        if (ev.defKind) rec.exact = G.NAME_KIND[ev.defKind] || 0;
        else if (ev.result === 'lose') { // 我方阵亡：敌方更强
          if (ev.atkKind) {
            const rk = G.KIND_RANK[G.NAME_KIND[ev.atkKind]] || 0;
            if (rk > rec.minRank) rec.minRank = rk;
          }
        } else if (ev.result === 'hitMine') rec.exact = 11;
        else if (ev.result === 'flagDeny') rec.exact = 12;
        else if (ev.result === 'bombSelfOnFlag') rec.exact = 12;
      } else if (defMine && !atkMine) {
        // 敌方攻，我方守
        const rec = this._rec(ev.atkId);
        if (ev.atkKind) rec.exact = G.NAME_KIND[ev.atkKind] || 0;
        else if (ev.result === 'win') { // 敌胜：敌方攻击者比被我吃的子强
          if (ev.defKind) {
            const rk = G.KIND_RANK[G.NAME_KIND[ev.defKind]] || 0;
            if (rk > rec.minRank) rec.minRank = rk;
          }
        } else if (ev.result === 'digMine') rec.engOnly = true;
      }
    }
  }

  /* 主更新：吃最新观察视图，重算未知敌子域与配额 */
  update(obs) {
    this.lastObs = obs;
    this._chain = null;
    const en = this.enemySeat, sw = this.sw;
    const base = new Uint8Array(G.N);
    const ids = new Set();
    const info = this.info;
    const aliveKnown = new Int16Array(13);
    const deadKnown = new Int16Array(13);
    const unknownList = [];

    if (obs.flagCells && obs.flagCells[en]) {
      const cell = obs.flagCells[en];
      if (cell) this.flagCell = G.cellIdToIdx(cell);
    }

    for (const p of obs.pieces) {
      const idx = G.cellIdToIdx(p.cell);
      if (p.side === this.mySeat) {
        if (p.alive && p.kind) base[idx] = G.NAME_KIND[p.kind] + this.mySeat * 12;
        continue;
      }
      if (!p.alive) {
        if (p.kind) deadKnown[G.NAME_KIND[p.kind]]++;
        continue;
      }
      ids.add(p.id);
      const rec = this._rec(p.id);
      if (p.hasMoved) rec.seenMoved = true;
      if (p.kind) {
        const k = G.NAME_KIND[p.kind];
        rec.exact = k;
        aliveKnown[k]++;
        base[idx] = k + en * 12;
      } else if (this.flagCell >= 0 && idx === this.flagCell) {
        rec.exact = 12;
        aliveKnown[12]++;
        base[idx] = 12 + en * 12;
      } else {
        unknownList.push({ id: p.id, idx, cellId: p.cell, hasMoved: !!p.hasMoved });
      }
    }
    this.enemyIds = ids;

    // 配额 = 总数 - 已明存活 - 已明阵亡
    const rem = new Int16Array(13);
    for (let k = 1; k <= 12; k++) {
      rem[k] = G.KIND_COUNT[k] - aliveKnown[k] - deadKnown[k];
      if (rem[k] < 0) rem[k] = 0;
    }
    let sumRem = 0;
    for (let k = 1; k <= 12; k++) sumRem += rem[k];

    // 工兵职能子的军衔：有工兵存活→必为工兵(9)；否则为存活常规子中军衔最低者
    let roleKind = 0;
    if (aliveKnown[9] + rem[9] > 0) roleKind = 9;
    else {
      for (let k = 1; k <= 8; k++) if (aliveKnown[k] + rem[k] > 0) roleKind = k;
    }

    const unknowns = [];
    for (const u of unknownList) {
      const rec = info[u.id];
      let mask = ALL_MASK;
      if (rec.exact) {
        mask = 1 << (rec.exact - 1);
      } else if (rec.engOnly && roleKind > 0 && (roleKind === 9 || roleKind <= 8)) {
        mask = 1 << (roleKind - 1);
        if (rec.minRank > 0) {
          const m2 = mask & RANK_GT_MASK[Math.min(40, rec.minRank)];
          if (m2) mask = m2;
        }
      } else {
        const idx = u.idx;
        const isHQ = !!G.IS_HQ[idx], isCamp = !!G.IS_CAMP[idx];
        const lr = G.LOCAL_ROW[idx];
        if (rec.seenMoved || isCamp) { mask &= ~MINE_BIT; mask &= ~FLAG_BIT; }
        else if (isHQ) { mask &= (MINE_BIT | FLAG_BIT); }
        else {
          mask &= ~FLAG_BIT;
          if (lr < (sw.mineMinRow || 5)) mask &= ~MINE_BIT;
          if (lr === (sw.bombBannedRow || 1)) mask &= ~BOMB_BIT;
        }
        if (rec.minRank > 0) mask &= RANK_GT_MASK[Math.min(40, rec.minRank)];
        if (rec.engOnly) {
          // 职能子：工兵或任一常规（继承）—— 由 roleKind 处理；此处退化处理
          mask &= REG_MASK;
        }
      }
      // 剔除配额为 0 的军衔
      let m2 = 0;
      for (let k = 1; k <= 12; k++) if ((mask & (1 << (k - 1))) && rem[k] > 0) m2 |= 1 << (k - 1);
      mask = m2;
      if (!mask) {
        for (let k = 1; k <= 12; k++) if (rem[k] > 0) { mask = 1 << (k - 1); break; }
        if (!mask) mask = 1 << 7;
      }
      unknowns.push({ id: u.id, idx: u.idx, side: en, mask, engOnly: rec.engOnly, cellId: u.cellId });
    }
    this.unknowns = unknowns;
    this.rem = rem;
    this.baseCells = base;
    this.sumRem = sumRem;
    this.engOnlyIds = unknowns.filter(u => u.engOnly).map(u => u.id);
    return this;
  }

  _cellsFromAssign(assign) {
    const cells = this.baseCells.slice();
    const en = this.enemySeat;
    const unknowns = this.unknowns;
    for (let i = 0; i < unknowns.length; i++) {
      const k = assign[i];
      if (k) cells[unknowns[i].idx] = k + en * 12;
    }
    return cells;
  }

  /* DFS 找一个可行初始分配（返回 Int8Array(n)，失败返回 null） */
  _findAssign(rng) {
    const unknowns = this.unknowns;
    const n = unknowns.length;
    if (n === 0) return new Int8Array(0);
    const rem = this.rem;
    let sumRem = 0;
    for (let k = 1; k <= 12; k++) sumRem += rem[k];
    let remUse = rem;
    if (sumRem < n) { // 配额缺口（理论不应发生）→ 放宽
      remUse = new Int16Array(13);
      for (let k = 1; k <= 12; k++) remUse[k] = G.KIND_COUNT[k];
    }
    const leftoverOK = sumRem - n;
    const order = unknowns.map((u, i) => ({ i, c: popcount(u.mask), r: rng() }));
    order.sort((a, b) => a.c - b.c || a.r - b.r);
    const assign = new Int8Array(n);
    const remW = new Int16Array(remUse);
    let nodes = 0, aborted = false;
    const limit = 80000;
    const self = this;
    function dfs(pos) {
      if (pos === n) return true;
      if (++nodes > limit) { aborted = true; return false; }
      const u = unknowns[order[pos].i];
      let mask = u.mask;
      const cands = [];
      while (mask) {
        const bit = mask & -mask;
        const k = 31 - Math.clz32(bit) + 1;
        if (remW[k] > 0) cands.push(k);
        mask ^= bit;
      }
      // 随机顺序
      for (let i = cands.length - 1; i > 0; i--) {
        const j = (rng() * (i + 1)) | 0;
        const t = cands[i]; cands[i] = cands[j]; cands[j] = t;
      }
      // 配额充裕度检查：其余未分配格是否能容纳必须放置的军衔（简单界）
      for (let i = 0; i < cands.length; i++) {
        const k = cands[i];
        remW[k]--; assign[order[pos].i] = k;
        if (dfs(pos + 1)) return true;
        remW[k]++;
        if (aborted) return false;
      }
      return false;
    }
    if (!dfs(0)) { this.stats.failed++; return null; }
    return assign;
  }

  /* MCMC：在未知棋子间交换军衔（对称提议，保持配额与域约束） */
  _mcmcSteps(assign, rng, steps) {
    const unknowns = this.unknowns;
    const n = unknowns.length;
    if (n < 2) return;
    for (let t = 0; t < steps; t++) {
      const i = (rng() * n) | 0;
      let j = (rng() * n) | 0;
      if (i === j) continue;
      const ki = assign[i], kj = assign[j];
      if (ki === kj) continue;
      if (!(unknowns[i].mask & (1 << (kj - 1)))) continue;
      if (!(unknowns[j].mask & (1 << (ki - 1)))) continue;
      assign[i] = kj; assign[j] = ki;
    }
  }

  /* 一次完整确定化采样：返回 Uint8Array(60) 或 null（重试） */
  sampleWorld(rng) {
    this.stats.worldsReq++;
    const unknowns = this.unknowns;
    const n = unknowns.length;
    if (n === 0) return this.baseCells.slice();
    let ch = this._chain;
    if (!ch) {
      const a = this._findAssign(rng);
      if (!a) { this.stats.failed++; return null; }
      ch = this._chain = { assign: a, steps: 0 };
      this.stats.inits++;
      this._mcmcSteps(ch.assign, rng, 3000 + n * 150);
    } else {
      this._mcmcSteps(ch.assign, rng, 1500 + n * 120);
    }
    return this._cellsFromAssign(ch.assign);
  }

  /* 采样 W 个世界 */
  sampleWorlds(rng, W) {
    const out = [];
    let tries = 0;
    const maxTries = W * 6 + 12;
    while (out.length < W && tries < maxTries) {
      tries++;
      const w = this.sampleWorld(rng);
      if (w) out.push(w);
    }
    return out;
  }

  /* ACG 风格无战斗约束采样（对照用）：仅按配额 + 雷/旗位置约束随机重排 */
  sampleWorldsAcg(rng, W) {
    const unk = this.unknowns, n = unk.length, en = this.enemySeat;
    const out = [];
    if (n === 0) { for (let t = 0; t < W; t++) out.push(this.baseCells.slice()); return out; }
    const pool = [];
    for (let k = 1; k <= 12; k++) {
      const c = Math.max(0, this.rem[k]);
      for (let t = 0; t < c; t++) pool.push(k);
    }
    // 配额缺口时补齐（防御）
    while (pool.length < n) pool.push(7);
    for (let t = 0; t < W; t++) {
      // 洗牌
      for (let i = pool.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const x = pool[i]; pool[i] = pool[j]; pool[j] = x; }
      const cellsIdx = unk.map(u => u.idx);
      for (let i = cellsIdx.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const x = cellsIdx[i]; cellsIdx[i] = cellsIdx[j]; cellsIdx[j] = x; }
      const assign = new Int8Array(n);
      const used = new Uint8Array(n);
      // 先放军旗（HQ 格优先）与地雷（5、6 行非行营）
      const rest = [];
      for (const k of pool) {
        if (k === 12) {
          let placed = false;
          for (let i = 0; i < n; i++) if (!used[i] && G.IS_HQ[cellsIdx[i]]) { assign[i] = 12; used[i] = 1; placed = true; break; }
          if (!placed) rest.push(12);
        } else if (k === 11) {
          let placed = false;
          for (let i = 0; i < n; i++) if (!used[i] && !G.IS_CAMP[cellsIdx[i]] && G.LOCAL_ROW[cellsIdx[i]] >= 5) { assign[i] = 11; used[i] = 1; placed = true; break; }
          if (!placed) rest.push(11);
        } else rest.push(k);
      }
      for (const k of rest) {
        for (let i = 0; i < n; i++) if (!used[i]) { assign[i] = k; used[i] = 1; break; }
      }
      out.push(this._cellsFromAssign(assign));
    }
    return out;
  }
}

module.exports = { Belief, popcount, RANK_GT_MASK };

};
/* ---- ai/search.js ---- */
_mods["ai/search.js"] = function (exports, require, module) {
/* ============================================================
 * 暗棋引擎 —— 确定化搜索（v2：TT + PVS + LMR + 迭代加深 + 逐级淘汰）
 *
 * 决策：信念采样 W 个一致世界 → 三级逐步加宽/加深（逐级淘汰候选）
 *       每个候选分 = 跨世界均值 + 风险折价（对最差世界折价）
 * 搜索：negamax(PVS) + 置换表 + 迟到着法削减(LMR) + 吃子静态扩展 + 历史/杀手
 * ============================================================ */
'use strict';
const G = require('../core/geometry.js');
const R = require('../core/rules.js');
const E = require('./eval.js');

const N = G.N;
const INF = 1e9;
const MATE = E.MATE;
const MATE_LO = MATE - 200;

function removeForbiddenMoves(moves, opts) {
  const forbidden = opts && opts.forbiddenMvs;
  if (!forbidden || !forbidden.size || !moves.length) return moves;
  return moves.filter(mv => !forbidden.has(mv));
}

/* ---------------- Zobrist ---------------- */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const _rnd = mulberry32(0x9E3779B9);
const Z1 = new Int32Array(N * 32), Z2 = new Int32Array(N * 32);
for (let i = 0; i < N * 32; i++) { Z1[i] = (_rnd() * 4294967296) | 0; Z2[i] = (_rnd() * 4294967296) | 0; }
const SIDE_H1 = (_rnd() * 4294967296) | 0, SIDE_H2 = (_rnd() * 4294967296) | 0;

/* ---------------- 置换表（全局复用，键校验防串位） ---------------- */
const TT_BITS = 20, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;
const TT_K1 = new Int32Array(TT_SIZE), TT_K2 = new Int32Array(TT_SIZE);
const TT_MV = new Int32Array(TT_SIZE);          // mv+1；0 空
const TT_SC = new Int32Array(TT_SIZE);
const TT_DEP = new Int8Array(TT_SIZE);
const TT_FLAG = new Uint8Array(TT_SIZE);        // 0 空 1 精确 2 下界 3 上界
let TT_FULL = false;
function ttClear() { TT_FLAG.fill(0); }
function zhash(cells, side) {
  let h1 = side ? SIDE_H1 : 0, h2 = side ? SIDE_H2 : 0;
  for (let i = 0; i < N; i++) {
    const c = cells[i];
    if (c) { h1 ^= Z1[i * 32 + c]; h2 ^= Z2[i * 32 + c]; }
  }
  return [h1 | 0, h2 | 0];
}
function hashAfter(h1, h2, from, to, ac, dc, nf, nt) {
  // 增量哈希必须与 zhash（跳过空格：Z[i*32+0] 不参与）严格一致：
  // 移走 from 的 ac；to 原有 dc 仅在非空时移除；再加 from/to 的落子 nf/nt（非空时）
  h1 ^= Z1[from * 32 + ac] ^ SIDE_H1;
  h2 ^= Z2[from * 32 + ac] ^ SIDE_H2;
  if (dc) { h1 ^= Z1[to * 32 + dc]; h2 ^= Z2[to * 32 + dc]; }
  if (nf) { h1 ^= Z1[from * 32 + nf]; h2 ^= Z2[from * 32 + nf]; }
  if (nt) { h1 ^= Z1[to * 32 + nt]; h2 ^= Z2[to * 32 + nt]; }
  return [h1 | 0, h2 | 0];
}

/* ---------------- 走法排序 ---------------- */
function moveOrderScore(cells, mv, side, sw, engBits, enemyMines, ctx, ply) {
  const from = mv >> 6, to = mv & 63;
  const dc = cells[to];
  const ac = cells[from];
  const ak = ac - side * 12;
  const av = G.KIND_VALUE[ak];
  if (dc === 0) {
    let s = (ctx.hist ? ctx.hist[from * 60 + to] : 0) + 40;
    if (ctx.killer[ply] === mv) s += 300;
    return s;
  }
  const dside = dc > 12 ? 1 : 0;
  const dk = dc - dside * 12;
  const dv = G.KIND_VALUE[dk];
  const canEng = !!(engBits & (1 << (ak - 1)));
  if (dk === 12) {
    const canCarry = canEng || sw.onlyGongbingCarryFlag === false;
    if (canCarry) return (enemyMines > 0 && sw.flagNeedMinesCleared !== false) ? -50000 : 900000 + av;
    return -50000;
  }
  if (ak === 10) {
    if (dk === 11) return 300 + 2600;
    return 4000 + dv * 8 - av * 4;
  }
  if (dk === 10) return 400 + 460 - av * 4;
  if (dk === 11) {
    if (canEng) return 6000 + 2800;
    return -3000 - av * 4;
  }
  const ar = G.KIND_RANK[ak], dr = G.KIND_RANK[dk];
  if (ar > dr) return 3000 + dv * 10 - av;
  if (ar < dr) return -1500 - av * 6;
  return 500 + dv * 6 - av * 6;
}

function orderMoves(cells, moves, side, sw, engBits, enemyMines, ctx, ply, ttMv) {
  const n = moves.length;
  if (n <= 1) return;
  let sc = ctx._sc;
  if (!sc || sc.length < n) sc = ctx._sc = new Float64Array(Math.max(n, 160));
  for (let i = 0; i < n; i++) {
    const mv = moves[i];
    sc[i] = mv === ttMv ? 1e9 : moveOrderScore(cells, mv, side, sw, engBits, enemyMines, ctx, ply);
  }
  // 插入排序（n 一般 < 60；n 大时退化为分段）
  if (n <= 80) {
    for (let i = 1; i < n; i++) {
      const mv = moves[i], s = sc[i];
      let j = i - 1;
      while (j >= 0 && sc[j] < s) { moves[j + 1] = moves[j]; sc[j + 1] = sc[j]; j--; }
      moves[j + 1] = mv; sc[j + 1] = s;
    }
  } else {
    const idx = new Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    idx.sort((a, b) => sc[b] - sc[a] || a - b);
    const tmp = moves.slice();
    for (let i = 0; i < n; i++) moves[i] = tmp[idx[i]];
  }
}

/* ---------------- 静态吃子扩展 ---------------- */
function quiesce(cells, side, h1, h2, alpha, beta, ply, ctx, qd) {
  ctx.nodes++;
  if ((ctx.nodes & 511) === 0 && Date.now() > ctx.deadline) ctx.aborted = true;
  if (ctx.aborted) return 0;
  const stand = (ctx.evFn || E.evaluate)(cells, side, ctx);
  if (qd <= 0) return stand;
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;

  const sb = ctx.moveBufs[ply] || (ctx.moveBufs[ply] = []);
  const tmp = ctx.qBufs[ply] || (ctx.qBufs[ply] = []);
  tmp.length = 0;
  R.genMoves(cells, side, ctx.sw, sb);
  for (let i = 0; i < sb.length; i++) {
    const mv = sb[i];
    if (cells[mv & 63] !== 0) tmp.push(mv);
  }
  if (!tmp.length) return alpha;
  const engBits = R.engineerMask(cells, side);
  const enemyMines = R.countAliveKind(cells, 1 - side, 11);
  orderMoves(cells, tmp, side, ctx.sw, engBits, enemyMines, ctx, ply, 0);
  for (let i = 0; i < tmp.length; i++) {
    const mv = tmp[i];
    const from = mv >> 6, to = mv & 63;
    const ac = cells[from], dc = cells[to];
    if (dc !== 0) {
      const dside = dc > 12 ? 1 : 0, dk = dc - dside * 12;
      const ak = ac - side * 12;
      const av = G.KIND_VALUE[ak], dv = G.KIND_VALUE[dk];
      if (ak !== 10 && dk !== 10 && ak !== 9 && dk !== 11 && dk !== 12) {
        const ar = G.KIND_RANK[ak], dr = G.KIND_RANK[dk];
        if (ar < dr && av > 30 && stand + dv + 60 < alpha) continue;
      }
    }
    const u = R.doMove(cells, from, to, ctx.sw);
    let val;
    if (u.win) val = MATE - ply;
    else {
      const nf = cells[from], nt = cells[to];
      const nh = hashAfter(h1, h2, from, to, ac, dc, nf, nt);
      val = -quiesce(cells, 1 - side, nh[0], nh[1], -beta, -alpha, ply + 1, ctx, qd - 1);
    }
    R.undoMove(cells, u);
    if (ctx.aborted) return 0;
    if (val > alpha) alpha = val;
    if (alpha >= beta) return alpha;
  }
  return alpha;
}

/* ---------------- 主搜索：negamax PVS ---------------- */
function negamax(cells, side, depth, alpha, beta, ply, ctx, h1, h2) {
  ctx.nodes++;
  if ((ctx.nodes & 511) === 0 && Date.now() > ctx.deadline) ctx.aborted = true;
  if (ctx.aborted) return 0;
  if (depth <= 0) return quiesce(cells, side, h1, h2, alpha, beta, ply, ctx, ctx.qdepth);

  const ti = (h1 & TT_MASK);
  let ttMv = 0;
  if (TT_K1[ti] === h1 && TT_K2[ti] === h2) {
    const tmvp = TT_MV[ti];
    if (tmvp) ttMv = tmvp - 1;
    if (TT_DEP[ti] >= depth) {
      let v = TT_SC[ti];
      if (v >= MATE_LO) v -= ply; else if (v <= -MATE_LO) v += ply;
      const fl = TT_FLAG[ti];
      if (fl === 1) return v;
      if (fl === 2 && v >= beta) return v;
      if (fl === 3 && v <= alpha) return v;
    }
  }

  const moves = ctx.moveBufs[ply] || (ctx.moveBufs[ply] = []);
  R.genMoves(cells, side, ctx.sw, moves);
  if (moves.length === 0) return -MATE + ply;
  const engBits = R.engineerMask(cells, side);
  const enemyMines = R.countAliveKind(cells, 1 - side, 11);
  orderMoves(cells, moves, side, ctx.sw, engBits, enemyMines, ctx, ply, ttMv);

  const alpha0 = alpha;
  let best = -INF, bestMv = 0;
  const n = moves.length;
  for (let i = 0; i < n; i++) {
    const mv = moves[i];
    const from = mv >> 6, to = mv & 63;
    const ac = cells[from], dc = cells[to];
    const u = R.doMove(cells, from, to, ctx.sw);
    let val;
    if (u.win) {
      val = MATE - ply;
    } else {
      const nf = cells[from], nt = cells[to];
      const nh = hashAfter(h1, h2, from, to, ac, dc, nf, nt);
      if (i === 0) {
        val = -negamax(cells, 1 - side, depth - 1, -beta, -alpha, ply + 1, ctx, nh[0], nh[1]);
      } else {
        // LMR：靠后的安静着法削减深度
        let red = 0;
        if (depth >= 3 && i >= 4 && dc === 0 && mv !== ttMv) {
          red = 1 + ((i >= 10 && depth >= 4) ? 1 : 0);
        }
        // 零窗口试探（PVS）
        val = -negamax(cells, 1 - side, depth - 1 - red, -alpha - 1, -alpha, ply + 1, ctx, nh[0], nh[1]);
        if (!ctx.aborted && val > alpha && (red > 0 || val < beta)) {
          val = -negamax(cells, 1 - side, depth - 1, -beta, -alpha, ply + 1, ctx, nh[0], nh[1]);
        }
      }
    }
    R.undoMove(cells, u);
    if (ctx.aborted) return 0;
    if (val > best) { best = val; bestMv = mv; }
    if (val > alpha) {
      alpha = val;
      if (dc === 0) {
        ctx.hist[from * 60 + to] += depth * depth;
        if (ctx.hist[from * 60 + to] > 1000000) ctx.hist[from * 60 + to] = 1000000;
      }
    }
    if (alpha >= beta) {
      if (dc === 0) { ctx.killer[ply] = mv; }
      break;
    }
  }
  // 写置换表（不覆盖更深条目，除非换键）
  if (!ctx.aborted) {
    const old = TT_K1[ti] === h1 && TT_K2[ti] === h2 && TT_FLAG[ti] !== 0;
    if (!old || TT_DEP[ti] <= depth) {
      let sv = best;
      if (sv >= MATE_LO) sv += ply; else if (sv <= -MATE_LO) sv -= ply;
      TT_K1[ti] = h1; TT_K2[ti] = h2; TT_MV[ti] = bestMv ? bestMv + 1 : 0;
      TT_SC[ti] = sv; TT_DEP[ti] = depth;
      TT_FLAG[ti] = best <= alpha0 ? 3 : (best >= beta ? 2 : 1);
    }
  }
  return best;
}

/* 在一个世界内求候选走法精确分（根全窗口） */
function searchRootWorld(cellsBase, side, moves, depth, ctx) {
  const n = moves.length;
  const out = new Float64Array(n);
  const cells = cellsBase.slice();
  const h0 = zhash(cells, side);
  for (let i = 0; i < n; i++) {
    const mv = moves[i];
    const from = mv >> 6, to = mv & 63;
    const ac = cells[from], dc = cells[to];
    const u = R.doMove(cells, from, to, ctx.sw);
    if (u.illegal) { out[i] = -INF; continue; }
    let val;
    if (u.win) val = MATE;
    else {
      const nf = cells[from], nt = cells[to];
      const nh = hashAfter(h0[0], h0[1], from, to, ac, dc, nf, nt);
      if (depth - 1 <= 0) {
        const chk = ctx.chkBuf || (ctx.chkBuf = []);
        R.genMoves(cells, 1 - side, ctx.sw, chk);
        if (chk.length === 0) val = MATE - 1;
        else val = -quiesce(cells, 1 - side, nh[0], nh[1], -INF, INF, 1, ctx, ctx.qdepth);
      } else {
        val = -negamax(cells, 1 - side, depth - 1, -INF, INF, 1, ctx, nh[0], nh[1]);
      }
    }
    R.undoMove(cells, u);
    if (ctx.aborted) return null;
    out[i] = val;
  }
  return out;
}

/* ---------------- 根决策 ---------------- */
function chooseMove(belief, rng, opts) {
  opts = opts || {};
  const side = belief.mySeat, sw = belief.sw;
  const t0 = Date.now();
  const budget = opts.budgetMs || 1000;
  const deadline = t0 + Math.max(100, budget - 15);
  const W = Math.max(1, opts.worlds || 12);
  const maxDepth = opts.depth || 4;
  const rootK = opts.rootK || 12;
  const risk = opts.risk == null ? 0.28 : opts.risk;
  const qdepth = opts.qdepth == null ? 3 : opts.qdepth;

  const worlds = belief.sampleWorlds(rng, W);
  if (!worlds.length) return null;
  let cands = [];
  R.genMoves(worlds[0], side, sw, cands);
  const allowedCands = removeForbiddenMoves(cands, opts);
  cands.length = 0;
  Array.prototype.push.apply(cands, allowedCands);
  if (!cands.length) return null;

  ttClear();
  const ctx = {
    sw, deadline, nodes: 0, aborted: false, qdepth, evFn: E.pickEval(opts.evalProfile, opts.evalWeights),
    hist: new Int32Array(3600), killer: new Int32Array(128), moveBufs: [], qBufs: [], rootSide: side
  };

  // 每个候选跨世界累计
  let K = cands.length;
  let cur = cands.slice();          // 当前候选（mv）
  const sum = new Float64Array(K), mn = new Float64Array(K), cnt = new Int32Array(K);
  let bestInfo = null;
  let doneWorlds = 0, doneDepth = 0;

  // 逐级淘汰计划: [depth, worldsUsed, keep]
  const plan = [];
  if (maxDepth >= 2) plan.push([Math.min(2, maxDepth), Math.min(W, Math.max(4, Math.ceil(W / 8))), Math.min(K, Math.max(rootK, 16))]);
  if (maxDepth >= 3) plan.push([Math.min(3, maxDepth), Math.min(W, Math.max(6, Math.ceil(W / 3))), Math.min(K, rootK)]);
  plan.push([maxDepth, W, Math.min(K, Math.max(4, Math.min(rootK, 8)))]);

  const tStart = Date.now();
  for (let st = 0; st < plan.length; st++) {
    const [d, wUse, keep] = plan[st];
    const nC = cur.length;
    sum.fill(0, 0, nC); mn.fill(Infinity, 0, nC); cnt.fill(0, 0, nC);
    let complete = true;
    for (let wi = 0; wi < wUse; wi++) {
      // 时间不足则缩减世界数
      if (wi > 0 && Date.now() > deadline - 10) { complete = false; break; }
      ctx.aborted = false;
      const vals = searchRootWorld(worlds[wi], side, cur, d, ctx);
      if (!vals) { complete = false; break; }
      for (let i = 0; i < nC; i++) { sum[i] += vals[i]; if (vals[i] < mn[i]) mn[i] = vals[i]; }
      for (let i = 0; i < nC; i++) cnt[i] = wi + 1;
    }
    // 若本级被打断：用已完成的部分做判断（若一个都没完成则保留上一级结果）
    const used = cnt[0] || 0;
    if (!used) break;
    const arr = [];
    for (let i = 0; i < nC; i++) {
      const mean = sum[i] / used;
      const downside = used > 1 ? Math.min(0, mn[i] - mean) : 0;
      const sel = mean + risk * downside;
      arr.push({ mv: cur[i], mean, min: mn[i], sel });
    }
    arr.sort((a, b) => b.sel - a.sel);
    bestInfo = { depth: d, worlds: used, requested: W, nodes: ctx.nodes, ms: Date.now() - t0, picked: arr[0], top: arr.slice(0, 6) };
    doneWorlds = used; doneDepth = d;
    // 下一级候选
    if (st + 1 < plan.length) {
      if (!complete) break;
      const kNext = Math.min(keep, arr.length);
      cur = [];
      for (let i = 0; i < kNext; i++) cur.push(arr[i].mv);
    }
  }
  if (!bestInfo) return null;
  // 当前候选请以 bestInfo 为准
  const mv = bestInfo.picked.mv;
  return { fromIdx: mv >> 6, toIdx: mv & 63, mv, info: bestInfo };
}

/* ---------------- 并行（工作线程池）根决策 ----------------
 * 三级：R1 浅层全体候选（深度2，12世界）→ 保留 K1
 *       R2 中层（深度4，16世界）→ 保留 K2
 *       R3 按 R2 实测单位成本估算可负担深度，直接跳到该深度（24~W 世界）全体重算
 * 每轮：任务 = 一个世界内的根候选搜索；跨候选共用同一批世界；跨世界取均值
 *       （+风险折价 risk×最差世界偏离，默认 0）
 */
async function chooseMovePar(belief, rng, opts) {
  opts = opts || {};
  const side = belief.mySeat, sw = belief.sw;
  const t0 = Date.now();
  const budget = opts.budgetMs || 1000;
  let deadline = t0 + Math.max(120, budget - 20);
  const W = Math.max(1, opts.worlds || 32);
  const maxDepth = opts.maxDepth || opts.depth || 6;
  const rootK1 = opts.rootK1 || opts.rootK || 20;
  const rootK2 = opts.rootK2 || Math.min(8, opts.rootK || 8);
  const risk = opts.risk == null ? 0 : opts.risk;
  const qdepth = opts.qdepth == null ? 3 : opts.qdepth;
  const nWorkers = Math.max(1, Math.min(opts.workers || 6, W));

  const worlds = opts.acgSampler && belief.sampleWorldsAcg ? belief.sampleWorldsAcg(rng, W) : belief.sampleWorlds(rng, W);
  if (!worlds.length) return null;
  const cands = [];
  R.genMoves(worlds[0], side, sw, cands);
  const allowedCands = removeForbiddenMoves(cands, opts);
  cands.length = 0;
  Array.prototype.push.apply(cands, allowedCands);
  if (!cands.length) return null;
  const pool = nWorkers > 1 ? require('./pool.js').getPool(nWorkers) : null;
  if (pool) {
    await pool.ready();
    // 工作线程首次拉起耗时不计入本步预算（仅冷启动一次）
    const now = Date.now();
    if (now > t0 + 15) deadline = now + Math.max(120, budget - 20);
  }

  async function runRound(moves, depth, wList, stageDeadline) {
    const rs = Date.now();
    const n = moves.length;
    let results;
    if (pool) {
      results = await Promise.all(wList.map(w => pool.run({
        cells: w, side, moves, depth, sw, qdepth, deadline: stageDeadline,
        ev: opts.evalProfile || 'v6', evW: opts.evalWeights || null
      })));
    } else {
      results = wList.map(w => {
        const ctx = { sw, deadline: stageDeadline, nodes: 0, aborted: false, qdepth, evFn: E.pickEval(opts.evalProfile, opts.evalWeights),
          hist: new Int32Array(3600), killer: new Int32Array(128), moveBufs: [], qBufs: [], rootSide: side };
        ttClear();
        const v = searchRootWorld(w, side, moves, depth, ctx);
        return v ? { vals: Array.from(v), nodes: ctx.nodes } : null;
      });
    }
    const sum = new Float64Array(n), mn = new Float64Array(n).fill(Infinity);
    let cnt = 0, nodes = 0;
    for (const r of results) {
      if (!r || !r.vals) continue;
      cnt++; nodes += r.nodes || 0;
      for (let j = 0; j < n; j++) { const v = r.vals[j]; sum[j] += v; if (v < mn[j]) mn[j] = v; }
    }
    if (!cnt) return null;
    // 风险折价：默认用「最差 1/8 世界的均值」(CVaR) 与均值之差，riskMode='min' 用最差单世界
    const kRisk = Math.max(1, cnt >> 3);
    const arr = [];
    let valsJ = null;
    if (risk !== 0 && opts.riskMode !== 'min') valsJ = new Float64Array(cnt);
    for (let j = 0; j < n; j++) {
      const mean = sum[j] / cnt;
      let down = 0;
      if (risk !== 0) {
        if (!valsJ) { down = cnt > 1 ? Math.min(0, mn[j] - mean) : 0; }
        else {
          let t = 0;
          for (const r of results) { if (r && r.vals) valsJ[t++] = r.vals[j]; }
          valsJ.sort();
          let cs = 0; for (let x = 0; x < kRisk; x++) cs += valsJ[x];
          down = Math.min(0, cs / kRisk - mean);
        }
      }
      arr.push({ mv: moves[j], mean, min: mn[j], sel: mean + risk * down });
    }
    arr.sort((a, b) => b.sel - a.sel);
    return { arr, cnt, total: wList.length, nodes, ms: Date.now() - rs, depth };
  }

  let best = null, cur = cands.slice();
  const mkInfo = (res) => ({ depth: res.depth, worlds: res.cnt, requested: W, nodes: res.nodes,
    ms: Date.now() - t0, picked: res.arr[0], top: res.arr.slice(0, opts.topN || 6) });

  // ---- R1：深度 2，少量世界，滤出前 min(K1,18) ----
  const r1w = Math.min(W, 12);
  const r1d = Math.min(2, maxDepth);
  let res = await runRound(cur, r1d, worlds.slice(0, r1w), Math.min(deadline, Date.now() + Math.max(100, budget * 0.12)));
  if (!res) res = await runRound(cur, r1d, worlds.slice(0, r1w), deadline);
  if (res) {
    best = res;
    const k = Math.min(cur.length, Math.max(rootK2, Math.min(rootK1, 18)));
    if (k < cur.length) cur = res.arr.slice(0, k).map(a => a.mv);
  }
  // ---- R2：深度 4，16 世界，滤出前 K2 ----
  if (maxDepth > r1d && cur.length > 1 && Date.now() < deadline - 40) {
    const r2d = Math.min(4, maxDepth);
    const r2w = Math.min(W, 16);
    res = await runRound(cur, r2d, worlds.slice(0, r2w), Math.min(deadline, Date.now() + Math.max(120, budget * 0.30)));
    if (res && res.cnt >= Math.ceil(r2w * 0.5)) {
      best = res;
      const top2 = res.arr.slice(0, Math.min(cur.length, rootK2)).map(a => a.mv);
      // ---- R3：按实测单位成本估算深度，直接跳到该深度、全 W 世界重算 ----
      const remain = deadline - Date.now();
      if (maxDepth > r2d && remain > 40 && top2.length) {
        const cpuPerMW = res.ms * nWorkers / Math.max(1, res.cnt * cur.length);
        const kFin = top2.length;
        let d = r2d;
        while (d < maxDepth) {
          const wall = cpuPerMW * W * kFin * Math.pow(3.1, (d + 1) - r2d) / nWorkers;
          if (wall > remain * 0.85) break;
          d++;
        }
        if (d > r2d) {
          const r3 = await runRound(top2, d, worlds, deadline);
          if (r3 && r3.cnt >= Math.ceil(W * 0.5)) { best = r3; }
          else if (d > r2d + 1 && Date.now() < deadline - 40) {
            // 估深失败（节点数超预期被截断）：退回低一档再试
            const r3b = await runRound(top2, d - 1, worlds, deadline);
            if (r3b && r3b.cnt >= Math.ceil(W * 0.5)) best = r3b;
          }
        }
      }
    }
  }
  if (!best) return null;
  const mv = best.arr[0].mv;
  return { fromIdx: mv >> 6, toIdx: mv & 63, mv, info: mkInfo(best) };
}

module.exports = { chooseMove, chooseMovePar, searchRootWorld, quiesce, negamax, orderMoves, moveOrderScore, ttClear, zhash, hashAfter };

};
/* ---- ai/eval4.js ---- */
_mods["ai/eval4.js"] = function (exports, require, module) {
/* ============================================================
 * 星火引擎 —— 四国局面评估（129 格 / 2v2 连横 & 乱世）
 * 全信息确定化世界求值：基线（子力 + 雷/铁路/行营 + 机动 + 职能）
 *   + 攻势项（工兵职能趋敌雷 / 清雷后趋旗 + 全体压旗）
 * 视角约定：evaluate4(cells, side, fourMode) 返回「side 所在阵营」视角分。
 *   allies：teamA(0,2) − teamB(1,3)
 *   chaos ：自己 − 其余存活方最高分（偏保守防围剿）
 * 性能：工作缓冲在闭包内复用（零分配热路径），供搜索叶子高频调用。
 *   —— 评估占搜索时间约六成，故实现上处处按「同一语义、更少访存」优化：
 *      · 位置表 POS/MOVP/NEAR 全部展平为类型化数组，消除多层数组的指针追踪
 *      · 兵种归属改查表（消除每格的除法）
 *      · 大本营/行营/铁路三种格属性合并为一个标志位数组
 *      · 前压梯度用「兵种×距离」预计算表，循环内只剩一次查表与一次累加
 * ============================================================ */
'use strict';
const G = require('../core/geometry4.js');
const N = G.N;

/* 格属性合并标志：1=大本营 2=行营 4=铁路 */
const CF = new Uint8Array(N);
for (let i = 0; i < N; i++) {
  let f = 0;
  if (G.IS_HQ[i]) f |= 1;
  if (G.IS_CAMP[i]) f |= 2;
  if (G.RAILADJ[i].length > 0) f |= 4;
  CF[i] = f;
}

/* 棋子编码 → 座位 / 兵种（省掉每格的除法与乘法） */
const CODE_SEAT = new Int8Array(49);
const CODE_KIND = new Uint8Array(49);
for (let c = 1; c <= 48; c++) { CODE_SEAT[c] = ((c - 1) / 12) | 0; CODE_KIND[c] = c - CODE_SEAT[c] * 12; }

const MATE = 100000;
const VAL = [0, 100, 80, 65, 50, 40, 32, 24, 18, 24, 46, 26, 0];

const DEFAULT_PARAMS = {
  val: VAL.slice(1),
  wMine: 24, wRail: 2.5, wCamp: 6,
  wAdv: 0.10,
  wOff: 2.0,
  wMobPen: 18, wNoEng: 60, wFrozen: 8,
  wDigGB: 2.2, wDigOther: 1.4, wDigClose: 8, wDigReach: 14,
  wFlagGB: 700, wFlagOther: 520,
  wFlagNear: 260, wFlagNear2: 170,
  wFlagMid: 85, wFlagMid2: 55,
  wFlagReach: 18, wFlagFarGB: 1.8, wFlagFarOther: 1.1,
  wPushReach: 14, wPush: 0.75,
  wElim: 400,       // 乱世：每淘汰一家对手的额外收益（把「减少对手数」变成明确的多步目标）
  wPartial: 0.45,  // 雷盾折损底数：敌旗潜力按 wPartial^(剩余雷数) 折算（每挖一雷兑现一截）
  // 乱世对手权重（仅 'fixed' 口径使用）：按对手分数由高到低（最强→最弱）依次施加。
  // 历史取值 0.15/0.25/0.60 把残局分辨率压到 1/6.7，且「最强对手权重反而最小」。
  wChaosW1: 0.15, wChaosW2: 0.25, wChaosW3: 0.60,
  // 乱世合成模型：
  //   'adaptive'（默认）—— 按相对强度自适应：λ_t = o_t/(S+o_t)，即对手越接近/超过我方实力，
  //                 其威胁权重越接近 1；明显弱于我方的对手几乎不计入威胁。
  //                 该式对四席完全对称，不含任何席位/引擎特判。
  //   'fixed'    —— 历史口径：按对手分数排序，最强方施加 wChaosW1 的惩罚系数（保留作对照）。
  wChaosModel: 'adaptive',
  wChaosK: 1.0   // adaptive 模式下的整体缩放（1.0 = 原量纲）
};

function makeEval4(over) {
  const P = Object.assign({}, DEFAULT_PARAMS, over || {});
  const val = [0].concat(P.val);
  const VALK = new Float64Array(13);
  for (let k = 0; k < 13; k++) VALK[k] = val[k];
  const wMine = P.wMine, wRail = P.wRail, wCamp = P.wCamp, wAdv = P.wAdv;
  const wOff = P.wOff;
  const wMobPen = P.wMobPen, wNoEng = P.wNoEng, wFrozen = P.wFrozen;
  const wDigGB = P.wDigGB, wDigOther = P.wDigOther, wDigClose = P.wDigClose, wDigReach = P.wDigReach;
  const wFlagGB = P.wFlagGB, wFlagOther = P.wFlagOther, wFlagNear = P.wFlagNear, wFlagNear2 = P.wFlagNear2;
  const wFlagMid = P.wFlagMid, wFlagMid2 = P.wFlagMid2, wFlagReach = P.wFlagReach;
  const wFlagFarGB = P.wFlagFarGB, wFlagFarOther = P.wFlagFarOther;
  const wPushReach = P.wPushReach, wPush = P.wPush;
  const wPartial = P.wPartial, wElim = P.wElim;
  const wCW1 = P.wChaosW1, wCW2 = P.wChaosW2, wCW3 = P.wChaosW3;
  const chaosAdaptive = P.wChaosModel === 'adaptive';
  const wChaosK = P.wChaosK != null ? P.wChaosK : 1.0;

  const D = G.DIST;
  // 复用工作缓冲（单线程同步求值，无重入）
  /* 位置表全部展平：POS[(s*13+k)*N + i] ＝ 座位 s 的 k 兵种第 i 个所在格 */
  const POS = new Uint8Array(4 * 13 * N);
  const MOVP = new Uint8Array(4 * N);        // MOVP[s*N + i] ＝ 座位 s 的第 i 个可动子所在格
  const CNT = new Int16Array(52);            // s*13+k 全部存活子
  const MOVCNT = new Int16Array(4);
  const FLAGP = new Int16Array(4);
  const MAT = new Float64Array(4);
  const RAILC = new Int16Array(4), CAMPC = new Int16Array(4), FROZEN = new Int16Array(4);
  const ALIVE = new Int16Array(4);
  const ENGK = new Int8Array(4);             // 工兵职能兵种：9=工兵；1..8=继承者；-1=无
  const ADV = new Float64Array(4);           // 各座位机动子前压敌旗的推进分
  const SCORE = new Float64Array(4);
  const NEAR = new Int16Array(4 * N);        // NEAR[s*N + p] ＝ p 到最近敌旗的距离
  let nearKey = -1, nearChaos = false;

  /* 前压梯度查表：ADV_BY_KIND_D[k*21 + d] ＝ 兵种 k 距敌旗 d 时的推进分 */
  const ADV_BY_KIND_D = new Float64Array(13 * 21);
  for (let k = 0; k < 13; k++) for (let d = 0; d < 21; d++) ADV_BY_KIND_D[k * 21 + d] = VALK[k] * (20 - d);

  function baseScore(s) {
    let v = MAT[s] + CNT[s * 13 + 11] * wMine + RAILC[s] * wRail + CAMPC[s] * wCamp + ADV[s] - FROZEN[s] * wFrozen;
    const mc = MOVCNT[s];
    if (mc <= 2) v -= (3 - mc) * wMobPen;
    if (ENGK[s] < 0) v -= wNoEng;
    return v;
  }

  /* 攻势项：s 攻 t（对 t 的雷/旗威胁；大本营冻结子不参与） */
  function attackPot(s, t) {
    const ft = FLAGP[t];
    if (ft < 0) return 0;
    let sc = 0;
    const ek = ENGK[s], epn = ek >= 0 ? CNT[s * 13 + ek] : 0;
    const isGB = ek === 9;
    const eb = ek >= 0 ? (s * 13 + ek) * N : 0;
    // 逼近敌旗的终结潜力：工兵职能子越靠近敌旗，扛旗威胁越大
    let fsc = 0;
    for (let q = 0; q < epn; q++) {
      const p = POS[eb + q];
      if (CF[p] & 1) continue;
      const df = D[p * N + ft];
      if (df <= 1) fsc += isGB ? wFlagGB : wFlagOther;
      else if (df === 2) fsc += isGB ? wFlagNear : wFlagNear2;
      else if (df === 3) fsc += isGB ? wFlagMid : wFlagMid2;
      else if (df <= wFlagReach) fsc += (wFlagReach - df) * (isGB ? wFlagFarGB : wFlagFarOther);
    }
    const mc = CNT[t * 13 + 11];
    if (mc > 0) {
      // 雷盾折损：每清一雷兑现一截（wPartial^剩余雷数），三雷俱在也保留起步激励
      let sh = wPartial;
      for (let q = 1; q < mc; q++) sh *= wPartial;
      sc += fsc * sh;
      // 清雷：工兵职能子趋近敌雷
      const mb = (t * 13 + 11) * N;
      for (let q = 0; q < epn; q++) {
        const p = POS[eb + q];
        if (CF[p] & 1) continue;
        let dm = 32000;
        for (let m = 0; m < mc; m++) {
          const d = D[p * N + POS[mb + m]];
          if (d < dm) dm = d;
        }
        if (dm <= wDigReach) {
          sc += (wDigReach - dm) * (isGB ? wDigGB : wDigOther);
          if (dm <= 1) sc += wDigClose;
        }
      }
    } else {
      sc += fsc;
      // 雷已清：全体可动子压向敌旗
      const mb = s * N, mn = MOVCNT[s];
      for (let q = 0; q < mn; q++) {
        const df = D[MOVP[mb + q] * N + ft];
        if (df <= wPushReach) sc += (wPushReach - df) * wPush;
      }
    }
    return sc;
  }

  return function evaluate4(cells, side, fourMode) {
    CNT.fill(0); MOVCNT.fill(0); MAT.fill(0);
    RAILC.fill(0); CAMPC.fill(0); FROZEN.fill(0); ALIVE.fill(0); ADV.fill(0);
    FLAGP.fill(-1);
    for (let i = 0; i < N; i++) {
      const c = cells[i];
      if (!c) continue;
      const s = CODE_SEAT[c], k = CODE_KIND[c];
      MAT[s] += VALK[k];
      ALIVE[s]++;
      POS[(s * 13 + k) * N + CNT[s * 13 + k]++] = i;
      if (k === 12) { FLAGP[s] = i; continue; }
      if (k === 11) continue;
      const f = CF[i];
      if (f & 1) FROZEN[s]++;
      else MOVP[s * N + MOVCNT[s]++] = i;
      if (f & 4) RAILC[s]++;
      if (f & 2) CAMPC[s]++;
    }
    if (ALIVE[side] === 0) return -MATE + 80;
    if (MOVCNT[side] === 0) return -(MATE - 120);

    // 工兵职能兵种：有工兵→工兵；否则当前最低军衔常规子（排长→…→司令）继承；-1 无职能
    for (let s = 0; s < 4; s++) {
      let ek = -1;
      if (CNT[s * 13 + 9] > 0) ek = 9;
      else {
        for (let k = 8; k >= 1; k--) if (CNT[s * 13 + k] > 0) { ek = k; break; }
      }
      ENGK[s] = ek;
    }

    // 前压分：机动常规子按子力 × 距最近敌旗的接近度累积（给静着走位一个方向性梯度；
    // 炸弹不参与前压，保留作防守/破雷用）。敌旗格罕见变化 → 到最近敌旗的距离表按需缓存。
    if (wAdv > 0) {
      const chaos = fourMode === 'chaos';
      const key = (FLAGP[0] + 1) | ((FLAGP[1] + 1) << 8) | ((FLAGP[2] + 1) << 16) | ((FLAGP[3] + 1) << 24);
      if (key !== nearKey || chaos !== nearChaos) {
        nearKey = key; nearChaos = chaos;
        for (let s = 0; s < 4; s++) {
          const base = s * N;
          for (let p = 0; p < N; p++) NEAR[base + p] = 32000;
          for (let t = 0; t < 4; t++) {
            if (t === s || FLAGP[t] < 0) continue;
            if (fourMode !== 'chaos' && ((s & 1) === (t & 1))) continue;
            const ft = FLAGP[t];
            for (let p = 0; p < N; p++) { const dd = D[p * N + ft]; if (dd < NEAR[base + p]) NEAR[base + p] = dd; }
          }
        }
      }
      for (let s = 0; s < 4; s++) {
        if (ALIVE[s] === 0) continue;
        const mb = s * N, mn = MOVCNT[s];
        let adv = 0;
        for (let q = 0; q < mn; q++) {
          const p = MOVP[mb + q];
          const d = NEAR[mb + p];
          if (d < 20) {
            const k = CODE_KIND[cells[p]];
            if (k !== 10) adv += ADV_BY_KIND_D[k * 21 + d];
          }
        }
        ADV[s] = adv * (wAdv / 20);
      }
    }

    if (fourMode === 'chaos') {
      for (let s = 0; s < 4; s++) {
        if (ALIVE[s] === 0) { SCORE[s] = -1e9; continue; }
        // 多方混战宜集中兵力：主攻方向给满权重，其余方向只给四分之一，
        // 避免把棋子摊到三家敌旗前、同时与所有对手消耗。
        let off = 0, main = 0;
        for (let t = 0; t < 4; t++) {
          if (t === s || ALIVE[t] === 0) continue;
          const a = attackPot(s, t);
          off += a;
          if (a > main) main = a;
        }
        SCORE[s] = baseScore(s) + wOff * (main + 0.25 * (off - main));
      }
      // 多方混战：只按「仍存活」的对手计罚（已覆没方的 -1e9 是终局哨兵，
      // 混进来会把评估值淹没成常量、抹掉一切走位梯度）。
      let n = 0;
      for (let t = 0; t < 4; t++) {
        if (t === side || ALIVE[t] === 0) continue;
        n++;
      }
      const elim = wElim * (3 - n);
      if (n === 0) return SCORE[side] + elim;
      if (chaosAdaptive) {
        // 相对强度自适应：λ_t = o_t / (S + o_t)，S 为我方分
        //   · 对手明显弱于我方 → λ→0，几乎不构成威胁，不必分心
        //   · 对手与我方相当   → λ→0.5
        //   · 对手强于我方     → λ→1，视作实打实的威胁
        // 该式对四席完全对称：只依赖公开的子力/态势分，不含任何席位或引擎特判。
        const S = Math.max(1, SCORE[side]);
        let pen = 0;
        for (let t = 0; t < 4; t++) {
          if (t === side || ALIVE[t] === 0) continue;
          const o = Math.max(1, SCORE[t]);
          pen += (o / (S + o)) * o;
        }
        return SCORE[side] - wChaosK * pen + elim;
      }
      // 历史口径：按对手分数由高到低施加固定权重（最强方权重最小）
      let o1 = -1e9, o2 = -1e9, o3 = -1e9;
      for (let t = 0; t < 4; t++) {
        if (t === side || ALIVE[t] === 0) continue;
        const v = SCORE[t];
        if (v > o1) { o3 = o2; o2 = o1; o1 = v; }
        else if (v > o2) { o3 = o2; o2 = v; }
        else if (v > o3) o3 = v;
      }
      if (n === 1) return SCORE[side] - wCW1 * o1 + elim;
      if (n === 2) return SCORE[side] - (wCW1 * o1 + wCW2 * o2) + elim;
      return SCORE[side] - (wCW1 * o1 + wCW2 * o2 + wCW3 * o3) + elim;
    }
    // allies 2v2（座位奇偶同队：0,2 一队 vs 1,3 一队）
    let offA = 0, offB = 0;
    for (let s = 0; s < 4; s++) {
      if (ALIVE[s] === 0) continue;
      let off = 0;
      for (let t = 0; t < 4; t++) {
        if ((s & 1) === (t & 1) || ALIVE[t] === 0) continue;
        off += attackPot(s, t);
      }
      if (s & 1) offB += off; else offA += off;
    }
    const v = (baseScore(0) + baseScore(2) + wOff * offA) - (baseScore(1) + baseScore(3) + wOff * offB);
    return (side & 1) ? -v : v;
  };
}

const evaluate4 = makeEval4();
module.exports = { evaluate4, makeEval4, MATE, VAL, DEFAULT_PARAMS };

};
/* ---- ai/belief4.js ---- */
_mods["ai/belief4.js"] = function (exports, require, module) {
/* ============================================================
 * 星火引擎 —— 四国信念层（多座位 / 不读真值，只吃 observe + eventsSince）
 * 为每个非己方座位维护 25 枚棋子的军衔约束（交战结果 / 走位 / 大本营 / 配额），
 * 按座位独立 DFS + MCMC 交换链采样一致世界，拼成 129 格确定化棋盘。
 * 座位关系（盟友/敌/乱世）只影响评估与搜索，不影响采样约束。
 * ============================================================ */
'use strict';
const G = require('../core/geometry4.js');

const N = G.N;
const ALL_MASK = (1 << 12) - 1;
const REG_MASK = (1 << 8) - 1;      // 1..8 常规作战子
const GB_BIT = 1 << 8;              // 9 工兵
const BOMB_BIT = 1 << 9;            // 10 炸弹
const MINE_BIT = 1 << 10;           // 11 地雷
const FLAG_BIT = 1 << 11;           // 12 军旗

const NAME_KIND = {};
const KIND_NAME = ['', 'siling', 'junzhang', 'shizhang', 'lvzhang', 'tuanzhang',
  'yingzhang', 'lianzhang', 'paizhang', 'gongbing', 'zhadan', 'dilei', 'junqi'];
for (let k = 1; k <= 12; k++) NAME_KIND[KIND_NAME[k]] = k;

const KIND_COUNT = [0, 1, 1, 2, 2, 2, 2, 3, 3, 3, 2, 3, 1];
const KIND_RANK = [0, 40, 39, 38, 37, 36, 35, 34, 33, 32, 0, 0, 0];

const RANK_EQ_MASK = new Int32Array(13);
for (let k = 1; k <= 12; k++) RANK_EQ_MASK[k] = (1 << (k - 1));

function popcount(x) { let c = 0; while (x) { x &= x - 1; c++; } return c; }

class Belief4 {
  constructor(mySeat, sw, fourMode) {
    this.mySeat = mySeat | 0;
    this.sw = sw || {};
    this.fourMode = fourMode === 'chaos' ? 'chaos' : 'allies';
    this.info = Object.create(null);   // pieceId -> constraint record
    this.processed = new Set();
    this.inferredFlags = {};           // 由「攻击被裁判拒绝」反推的敌旗格：seat -> cellId
    this.forcedMines = {};             // 由「攻旗被拒」反推：该座位确定仍有存活地雷
    this.lastObs = null;
    this.baseCells = new Uint8Array(N);
    this.unknownsBySeat = [[], [], [], []];
    this.remBySeat = [null, new Int16Array(13), new Int16Array(13), new Int16Array(13)];
    this.sumRemBySeat = [0, 0, 0, 0];
    this._chains = [null, null, null, null];
    this.stats = { worldsReq: 0, failed: 0, relaxed: 0 };
  }

  _rec(id) {
    let r = this.info[id];
    if (!r) r = this.info[id] = { exact: 0, minRank: 0, maxRank: 0, mask: ALL_MASK, engOnly: false, notEng: false, seenMoved: false };
    return r;
  }

  /* 吃掉战斗事件（幂等；无论是否涉及己方都用于推断公开军衔关系） */
  ingestEvents(events) {
    if (!events) return;
    const sw = this.sw;
    for (const ev of events) {
      if (!ev || !ev.atkId || !ev.defId) continue;
      const key = (ev.moveNo | 0) + ':' + ev.atkId + ':' + ev.defId;
      if (this.processed.has(key)) continue;
      this.processed.add(key);
      const atkRec = ev.atkSide !== this.mySeat ? this._rec(ev.atkId) : null;
      const defRec = ev.defSide !== this.mySeat ? this._rec(ev.defId) : null;
      if (!atkRec && !defRec) continue;
      const ak = ev.atkKind ? (NAME_KIND[ev.atkKind] || 0) : 0;
      const dk = ev.defKind ? (NAME_KIND[ev.defKind] || 0) : 0;
      // 事件携带的公开军衔（若该方非己方则写入精确约束）
      if (ak && atkRec) atkRec.exact = ak;
      if (dk && defRec) defRec.exact = dk;
      if (ak && dk) continue;
      const res = ev.result;
      if (ak) { if (defRec) this._inferVsKnownAtk(ak, res, defRec, sw, ev); }
      else if (dk) { if (atkRec) this._inferVsKnownDef(dk, res, atkRec, sw, ev); }
      else { this._inferBoth(res, atkRec, defRec, sw, ev); }
    }
  }

  _setExact(rec, k) { if (k >= 1 && k <= 12) { rec.exact = k; } }

  /* 攻方军衔已知：推断守方（若守方未知） */
  _inferVsKnownAtk(ak, res, defRec, sw, ev) {
    if (res === 'win') {
      if (ak >= 1 && ak <= 9) {
        defRec.mask &= REG_MASK;
        const r = KIND_RANK[ak];
        if (r > 0 && (!defRec.maxRank || r < defRec.maxRank)) defRec.maxRank = r;
      }
    } else if (res === 'lose') {
      if (ak >= 1 && ak <= 9) {
        defRec.mask &= REG_MASK;
        const r = KIND_RANK[ak];
        if (r > defRec.minRank) defRec.minRank = r;
      }
    } else if (res === 'mutual') {
      if (ak === 10) {
        defRec.mask &= (ALL_MASK & ~FLAG_BIT); // 炸弹撞任何非旗子同尽（含地雷）
      } else if (ak >= 1 && ak <= 9) {
        let m = BOMB_BIT | RANK_EQ_MASK[ak];
        if (sw.gongbingSurviveMine === false) m |= MINE_BIT;
        defRec.mask &= m;
      }
    } else if (res === 'hitMine' || res === 'digMine') {
      this._setExact(defRec, 11);
    } else if (res === 'flag' || res === 'flagDeny' || res === 'bombSelfOnFlag') {
      this._setExact(defRec, 12);
    }
  }

  /* 守方军衔已知：推断攻方（若攻方未知） */
  _inferVsKnownDef(dk, res, atkRec, sw, ev) {
    if (res === 'win') {
      if (dk >= 1 && dk <= 9) {
        atkRec.mask &= REG_MASK;
        const r = KIND_RANK[dk];
        if (r > atkRec.minRank) atkRec.minRank = r;
      }
    } else if (res === 'lose') {
      if (dk >= 1 && dk <= 9) {
        atkRec.mask &= REG_MASK;
        const r = KIND_RANK[dk];
        if (r > 0 && (!atkRec.maxRank || r < atkRec.maxRank)) atkRec.maxRank = r;
      }
    } else if (res === 'mutual') {
      if (dk === 10) {
        atkRec.mask &= (REG_MASK | GB_BIT | BOMB_BIT);
      } else if (dk === 11) {
        if (sw.gongbingSurviveMine === false) atkRec.mask &= (REG_MASK | GB_BIT | BOMB_BIT);
        else atkRec.mask &= BOMB_BIT;
      } else if (dk >= 1 && dk <= 9) {
        atkRec.mask &= (BOMB_BIT | RANK_EQ_MASK[dk]);
      }
    } else if (res === 'hitMine') {
      // 撞雷：攻方无工兵职能且不是炸弹（炸弹撞雷同尽）
      atkRec.mask &= REG_MASK;
      atkRec.notEng = true;
    } else if (res === 'digMine') {
      // 挖雷：攻方拥有工兵职能
      atkRec.engOnly = true;
    } else if (res === 'flag') {
      if (ev.atkDies) this._setExact(atkRec, 10);        // 炸弹炸旗同尽
      else if (sw.onlyGongbingCarryFlag !== false) atkRec.engOnly = true;
      else atkRec.mask &= (REG_MASK | GB_BIT | BOMB_BIT);
    } else if (res === 'flagDeny') {
      atkRec.mask &= REG_MASK;
      atkRec.notEng = true;
    } else if (res === 'bombSelfOnFlag') {
      this._setExact(atkRec, 10);
    }
  }

  /* 双方军衔都未知：保守推断 */
  _inferBoth(res, atkRec, defRec, sw, ev) {
    if (res === 'win' || res === 'lose') {
      if (atkRec) atkRec.mask &= REG_MASK;
      if (defRec) defRec.mask &= REG_MASK;
    } else if (res === 'mutual') {
      if (atkRec) atkRec.mask &= (REG_MASK | GB_BIT | BOMB_BIT);
      if (defRec) defRec.mask &= (REG_MASK | GB_BIT | BOMB_BIT | MINE_BIT);
    } else if (res === 'hitMine') {
      this._setExact(defRec, 11);
      if (atkRec) { atkRec.mask &= REG_MASK; atkRec.notEng = true; }
    } else if (res === 'digMine') {
      this._setExact(defRec, 11);
      if (atkRec) atkRec.engOnly = true;
    } else if (res === 'flag') {
      this._setExact(defRec, 12);
      if (atkRec) {
        if (ev.atkDies) this._setExact(atkRec, 10);
        else if (sw.onlyGongbingCarryFlag !== false) atkRec.engOnly = true;
        else atkRec.mask &= (REG_MASK | GB_BIT | BOMB_BIT);
      }
    } else if (res === 'flagDeny') {
      this._setExact(defRec, 12);
      if (atkRec) { atkRec.mask &= REG_MASK; atkRec.notEng = true; }
    } else if (res === 'bombSelfOnFlag') {
      this._setExact(defRec, 12);
      if (atkRec) this._setExact(atkRec, 10);
    }
  }

  /* 主更新：吃观察视图，重算各座位未知子域与配额 */
  update(obs) {
    this.lastObs = obs;
    for (let s = 0; s < 4; s++) this._chains[s] = null;
    const sw = this.sw;
    const base = new Uint8Array(N);
    const info = this.info;
    const flagCell = [-1, -1, -1, -1];
    if (obs.flagCells) {
      for (let s = 0; s < 4; s++) {
        const cell = obs.flagCells[s];
        if (cell) { const ci = G.cellIdToIdx4(cell); if (ci >= 0) flagCell[s] = ci; }
      }
    }
    for (let s = 0; s < 4; s++) {
      if (flagCell[s] < 0 && this.inferredFlags[s]) {
        const ci = G.cellIdToIdx4(this.inferredFlags[s]);
        if (ci >= 0) flagCell[s] = ci;
      }
    }
    // 收集各座位存活/已明/未知
    const aliveKnown = [new Int16Array(13), new Int16Array(13), new Int16Array(13), new Int16Array(13)];
    const deadKnown = [new Int16Array(13), new Int16Array(13), new Int16Array(13), new Int16Array(13)];
    const unknownList = [[], [], [], []];
    const idsBySeat = [[], [], [], []];
    const allIds = new Set();

    for (const p of obs.pieces) {
      const s = p.side;
      const idx = G.cellIdToIdx4(p.cell);
      if (idx < 0) continue;
      if (s === this.mySeat) {
        if (p.alive && p.kind) base[idx] = NAME_KIND[p.kind] + this.mySeat * 12;
        continue;
      }
      const rec = this._rec(p.id);
      if (p.hasMoved) rec.seenMoved = true;
      if (!p.alive) {
        if (!p.kind) {
          if (rec.exact) {
            // 交战推断已确定阵亡子军衔
            deadKnown[s][rec.exact]++;
          } else if (p.inf && p.inf.exactKind) {
            // v5.2.8：公开披露确定的阵亡棋子（如工兵排雷后的地雷）
            const ekd = NAME_KIND[p.inf.exactKind] || 0;
            if (ekd) deadKnown[s][ekd]++;
          }
        }
        continue;
      }
      idsBySeat[s].push(p.id);
      allIds.add(p.id);
      // 桥接层证据链只收窄候选集合，不把推断结果写成真实军衔。
      if (p.inf) {
        if (p.inf.exactKind) {
          const ek = NAME_KIND[p.inf.exactKind] || 0;
          if (ek) { rec.exact = ek; rec.mask &= (1 << (ek - 1)); }
        }
        if (p.inf.allowedKinds && p.inf.allowedKinds.length) {
          let am = 0;
          for (const kk of p.inf.allowedKinds) { const kv = NAME_KIND[kk] || 0; if (kv) am |= 1 << (kv - 1); }
          if (am) rec.mask &= am;
        }
        if (p.inf.ordinary) rec.mask &= (REG_MASK | GB_BIT);
        if (p.inf.notMine) rec.mask &= ~MINE_BIT;
        if (p.inf.notBomb) rec.mask &= ~BOMB_BIT;
        if (p.inf.notFlag) rec.mask &= ~FLAG_BIT;
        if (p.inf.rankGt) {
          rec.minRank = Math.max(rec.minRank || 0, p.inf.rankGt);
          if (p.inf.rankGt >= 32) rec.mask &= REG_MASK;
        }
        if (p.inf.railEngineer || p.inf.mineEngineer) {
          rec.engOnly = true;
          rec.mask &= GB_BIT;
        }
        if (p.inf.highExhausted) rec.mask &= ~(1 | 2);
      }
      if (p.kind) {
        const k = NAME_KIND[p.kind];
        rec.exact = k;
        aliveKnown[s][k]++;
        base[idx] = k + s * 12;
      } else if (flagCell[s] >= 0 && idx === flagCell[s]) {
        rec.exact = 12;
        aliveKnown[s][12]++;
        base[idx] = 12 + s * 12;
      } else if (rec.exact) {
        aliveKnown[s][rec.exact]++;
        base[idx] = rec.exact + s * 12;
      } else {
        unknownList[s].push({ id: p.id, idx: idx, cellId: p.cell });
      }
    }
    // 阵亡且已知军衔的棋子（obs 带 kind 的）
    for (const p of obs.pieces) {
      if (p.alive || p.side === this.mySeat) continue;
      if (p.kind) deadKnown[p.side][NAME_KIND[p.kind]]++;
    }
    this.baseCells = base;
    this.aliveKnown = aliveKnown;

    // 逐座位计算未知域与配额
    for (let s = 0; s < 4; s++) {
      if (s === this.mySeat) { this.unknownsBySeat[s] = []; continue; }
      const rem = new Int16Array(13);
      for (let k = 1; k <= 12; k++) {
        let v = KIND_COUNT[k] - aliveKnown[s][k] - deadKnown[s][k];
        if (v < 0) v = 0;
        rem[k] = v;
      }
      let sumRem = 0;
      for (let k = 1; k <= 12; k++) sumRem += rem[k];
      this.remBySeat[s] = rem;
      this.sumRemBySeat[s] = sumRem;
      // 反推约束与配额冲突时以配额为准（例如三枚雷已全部确认阵亡）
      if (this.forcedMines[s] && (rem[11] <= 0 || (obs.eliminated && obs.eliminated[s]))) delete this.forcedMines[s];

      // 工兵职能继承候选：关闭继承时，排雷/铁路转弯证据只能对应原生工兵。
      let roleKind = 0;
      if (sw.engineerInheritance === false) {
        if (aliveKnown[s][9] + rem[9] > 0) roleKind = 9;
      } else if (aliveKnown[s][9] + rem[9] > 0) roleKind = 9;
      else for (let k = 8; k >= 1; k--) if (aliveKnown[s][k] + rem[k] > 0) { roleKind = k; break; }

      const unk = [];
      const ul = unknownList[s];
      for (let qi = 0; qi < ul.length; qi++) {
        const u = ul[qi];
        const rec = info[u.id];
        // 位置/走位约束
        let cellMask = ALL_MASK;
        const idx = u.idx;
        const isHQ = !!G.IS_HQ[idx], isCamp = !!G.IS_CAMP[idx];
        if (rec.seenMoved || isCamp) { cellMask &= ~MINE_BIT; cellMask &= ~FLAG_BIT; }
        else if (isHQ) { cellMask &= (MINE_BIT | FLAG_BIT); }
        else {
          cellMask &= ~FLAG_BIT;
          const lr = G.LOCAL_ROW[idx];
          if (lr < (sw.mineMinRow || 5)) cellMask &= ~MINE_BIT;
          if (lr === (sw.bombBannedRow || 1)) cellMask &= ~BOMB_BIT;
        }
        let mask = cellMask & rec.mask;
        // 职能约束
        if (rec.engOnly && roleKind > 0) {
          mask &= (1 << (roleKind - 1));
        }
        if (rec.notEng) {
          mask &= ~GB_BIT;
          if (roleKind > 0) mask &= ~(1 << (roleKind - 1));
        }
        // 军衔关系约束
        if (rec.minRank > 0 || rec.maxRank > 0) {
          let mr = 0;
          for (let k = 1; k <= 12; k++) {
            if (!(mask & (1 << (k - 1)))) continue;
            const rk = KIND_RANK[k];
            if (rk <= 0) continue;                 // 炸弹/雷/旗不参与军衔关系
            if (rec.minRank > 0 && rk <= rec.minRank) continue;
            if (rec.maxRank > 0 && rk >= rec.maxRank) continue;
            mr |= 1 << (k - 1);
          }
          // 只在原 mask 含非常规子时才可能为空；为空视为约束冲突 → 保留位置约束
          if (mr) mask = mr;
        }
        // 剔除配额为 0 的军衔
        let m2 = 0;
        for (let k = 1; k <= 12; k++) if ((mask & (1 << (k - 1))) && rem[k] > 0) m2 |= 1 << (k - 1);
        mask = m2;
        if (!mask) {
          // 约束过紧（理论上不应发生）：退化为按配额任取
          for (let k = 1; k <= 12; k++) if (rem[k] > 0) { mask = 1 << (k - 1); break; }
          if (!mask) mask = 1 << 7;
        }
        // 仅位置约束的退路（严格约束无解时使用）
        let cellAllowed = 0;
        for (let k = 1; k <= 12; k++) if ((cellMask & (1 << (k - 1))) && rem[k] > 0) cellAllowed |= 1 << (k - 1);
        if (!cellAllowed) for (let k = 1; k <= 12; k++) if (rem[k] > 0) { cellAllowed = 1 << (k - 1); break; }
        unk.push({ id: u.id, idx: idx, mask: mask, maskCell: cellAllowed, weak: false });
      }
      this.unknownsBySeat[s] = unk;
    }
    this.pieceIds = idsBySeat;
    this.aliveKnown = aliveKnown;
    return this;
  }

  /* 由裁判拒绝反推：守方尚有雷时攻击其军旗是唯一会被拒绝的走法 → 该格即其军旗，
   * 且该座位确定至少还有一枚存活地雷（后续世界必须体现这一约束）。 */
  markFlag(seat, cellId) {
    if (seat === this.mySeat || seat < 0 || seat > 3) return;
    if (G.cellIdToIdx4(cellId) >= 0) { this.inferredFlags[seat] = cellId; this.forcedMines[seat] = true; }
  }

  /* 该座位是否确定已无存活地雷（己方知识视角；用于扛旗/攻 HQ 安全性判定） */  sureNoMinesAlive(seat) {
    const ak = this.aliveKnown && this.aliveKnown[seat];
    if (!ak) return false;
    if (ak[11] > 0) return false;
    if (seat === this.mySeat) return true;
    const rem = this.remBySeat[seat];
    return !!rem && rem[11] === 0;
  }

  /* DFS 找某座位一个可行分配（使用 strict 或 weak 掩码） */
  _findAssign(s, rng, weak, needMine) {
    const unknowns = this.unknownsBySeat[s];
    const n = unknowns.length;
    if (n === 0) return new Int8Array(0);
    let rem = this.remBySeat[s];
    let sumRem = this.sumRemBySeat[s];
    if (sumRem < n) { // 配额缺口（理论不应发生）→ 放宽
      rem = new Int16Array(13);
      for (let k = 1; k <= 12; k++) rem[k] = KIND_COUNT[k];
    }
    const order = new Array(n);
    for (let i = 0; i < n; i++) {
      const m = weak ? unknowns[i].maskCell : unknowns[i].mask;
      order[i] = { i: i, c: popcount(m), r: rng() };
    }
    order.sort((a, b) => a.c - b.c || a.r - b.r);
    const assign = new Int8Array(n);
    const remW = new Int16Array(rem);
    let nodes = 0, aborted = false, mineCnt = 0;
    const limit = 60000;
    function dfs(pos) {
      if (pos === n) return !needMine || mineCnt > 0;
      if (++nodes > limit) { aborted = true; return false; }
      const u = unknowns[order[pos].i];
      const m = weak ? u.maskCell : u.mask;
      let mm = m;
      const cands = [];
      while (mm) {
        const bit = mm & -mm;
        const k = 31 - Math.clz32(bit) + 1;
        if (remW[k] > 0) cands.push(k);
        mm ^= bit;
      }
      // 剪枝：若某军衔在此后已无候选位会自然回溯失败；随机顺序
      for (let i = cands.length - 1; i > 0; i--) {
        const j = (rng() * (i + 1)) | 0;
        const t = cands[i]; cands[i] = cands[j]; cands[j] = t;
      }
      for (let i = 0; i < cands.length; i++) {
        const k = cands[i];
        remW[k]--; assign[order[pos].i] = k; if (k === 11) mineCnt++;
        if (dfs(pos + 1)) return true;
        if (k === 11) mineCnt--; remW[k]++;
        if (aborted) return false;
      }
      return false;
    }
    if (!dfs(0)) { return null; }
    return assign;
  }

  _mcmcSteps(s, assign, rng, steps) {
    const unknowns = this.unknownsBySeat[s];
    const n = unknowns.length;
    if (n < 2) return;
    for (let t = 0; t < steps; t++) {
      const i = (rng() * n) | 0;
      const j = (rng() * n) | 0;
      if (i === j) continue;
      const ki = assign[i], kj = assign[j];
      if (ki === kj) continue;
      const ui = unknowns[i], uj = unknowns[j];
      if (!(ui.mask & (1 << (kj - 1))) || !(uj.mask & (1 << (ki - 1)))) continue;
      if (ui.weak || uj.weak) {
        if (!(ui.maskCell & (1 << (kj - 1))) || !(uj.maskCell & (1 << (ki - 1)))) continue;
      }
      assign[i] = kj; assign[j] = ki;
    }
  }

  /* 一次确定化采样：返回 Uint8Array(129) 或 null */
  sampleWorld(rng) {
    this.stats.worldsReq++;
    const cells = this.baseCells.slice();
    for (let s = 0; s < 4; s++) {
      if (s === this.mySeat) continue;
      const unknowns = this.unknownsBySeat[s];
      const n = unknowns.length;
      if (n === 0) continue;
      const needMine = !!this.forcedMines[s];
      let assign;
      if (n <= 8) {
        // 未知子很少时紧约束会让 MCMC 链无法扰动，所有世界会退化成同一个猜测；
        // 改为每个世界独立构造分配，让「可能是雷/不是雷」等分歧真实进入期望值。
        let a = this._findAssign(s, rng, false, needMine);
        if (!a) {
          this.stats.relaxed++;
          a = this._findAssign(s, rng, true, needMine);
          if (a) for (const u of unknowns) u.weak = true;
        }
        if (!a) { this.stats.failed++; return null; }
        assign = a;
        this._mcmcSteps(s, assign, rng, n * 40);
      } else {
        let ch = this._chains[s];
        if (!ch) {
          let a = this._findAssign(s, rng, false, needMine);
          let weak = false;
          if (!a) {
            this.stats.relaxed++;
            a = this._findAssign(s, rng, true, needMine);
            weak = true;
            if (a) for (const u of unknowns) u.weak = true;
          }
          if (!a) { this.stats.failed++; return null; }
          ch = this._chains[s] = { assign: a, weak: weak };
          this._mcmcSteps(s, ch.assign, rng, 2500 + n * 140);
        } else {
          this._mcmcSteps(s, ch.assign, rng, 1200 + n * 90);
        }
        assign = ch.assign;
      }
      for (let i = 0; i < n; i++) cells[unknowns[i].idx] = s * 12 + assign[i];
    }
    return cells;
  }

  sampleWorlds(rng, W) {
    const out = [];
    let tries = 0;
    const maxTries = W * 5 + 16;
    while (out.length < W && tries < maxTries) {
      tries++;
      const w = this.sampleWorld(rng);
      if (w) out.push(w);
    }
    return out;
  }
}

module.exports = { Belief4, NAME_KIND, KIND_NAME, KIND_COUNT, KIND_RANK, popcount, ALL_MASK, REG_MASK, GB_BIT, BOMB_BIT, MINE_BIT, FLAG_BIT };

};
/* ---- ai/search4.js ---- */
_mods["ai/search4.js"] = function (exports, require, module) {
/* ============================================================
 * 星火引擎 —— 四国确定化搜索（129 格，4 座位）
 *   negamax(PVS) + TT + LMR + 吃子静态扩展 + 历史/杀手
 *   视角：节点返回「当前行棋方所在阵营」的分数。
 *     allies：下一手若为同盟（同队）→ 值不取反；否则取反
 *     chaos ：每一手不同座位 → 取反（偏保守近似）
 *   终局：扛旗整方覆没（allies 全队覆没判胜，chaos 仅剩一家判胜）
 *         困毙（无合法走法）整方移除后继续或终局
 * 根决策：信念采样 W 个世界 → 逐级淘汰加深（R1 浅层全体 → R2 → R3 迭代加深）
 * ============================================================ */
'use strict';
const G = require('../core/geometry4.js');
const R = require('../core/rules4.js');
const E = require('./eval4.js');

const N = G.N;
const INF = 1e9;
const MATE = E.MATE;
const MATE_LO = MATE - 200;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const _rnd = mulberry32(0x51F15EED);
const Z1 = new Int32Array(N * 64), Z2 = new Int32Array(N * 64);
for (let i = 0; i < N * 64; i++) { Z1[i] = (_rnd() * 4294967296) | 0; Z2[i] = (_rnd() * 4294967296) | 0; }
const SIDE_H1 = new Int32Array(4), SIDE_H2 = new Int32Array(4);
for (let s = 0; s < 4; s++) { SIDE_H1[s] = (_rnd() * 4294967296) | 0; SIDE_H2[s] = (_rnd() * 4294967296) | 0; }

/* ---------------- 置换表 ---------------- */
const TT_BITS = 20, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;
const TT_K1 = new Int32Array(TT_SIZE), TT_K2 = new Int32Array(TT_SIZE);
const TT_MV = new Int32Array(TT_SIZE);
const TT_SC = new Int32Array(TT_SIZE);
const TT_DEP = new Int8Array(TT_SIZE);
const TT_FLAG = new Uint8Array(TT_SIZE); // 0 空 1 精确 2 下界 3 上界
function ttClear4() { TT_FLAG.fill(0); }

function zhash4(cells, side) {
  let h1 = SIDE_H1[side & 3], h2 = SIDE_H2[side & 3];
  for (let i = 0; i < N; i++) {
    const c = cells[i];
    if (c) { h1 ^= Z1[i * 64 + c]; h2 ^= Z2[i * 64 + c]; }
  }
  return [h1 | 0, h2 | 0];
}
const _hOut = new Int32Array(2);
function hashAfter4To(out, h1, h2, from, to, ac, dc, nf, nt, oldSide, newSide) {
  h1 ^= Z1[from * 64 + ac]; h2 ^= Z2[from * 64 + ac];
  if (dc) { h1 ^= Z1[to * 64 + dc]; h2 ^= Z2[to * 64 + dc]; }
  if (nf) { h1 ^= Z1[from * 64 + nf]; h2 ^= Z2[from * 64 + nf]; }
  if (nt) { h1 ^= Z1[to * 64 + nt]; h2 ^= Z2[to * 64 + nt]; }
  h1 ^= SIDE_H1[oldSide & 3] ^ SIDE_H1[newSide & 3];
  h2 ^= SIDE_H2[oldSide & 3] ^ SIDE_H2[newSide & 3];
  out[0] = h1 | 0; out[1] = h2 | 0;
}
/* 对外纯函数版（返回新数组，供测试/根节点使用） */
function hashAfter4(h1, h2, from, to, ac, dc, nf, nt, oldSide, newSide) {
  const out = new Int32Array(2);
  hashAfter4To(out, h1, h2, from, to, ac, dc, nf, nt, oldSide, newSide);
  return [out[0], out[1]];
}

/* ---------------- 走法排序 ---------------- */
function moveOrderScore4(cells, mv, side, sw, engBits, ctx, ply) {
  const from = mv >> 8, to = mv & 255;
  const ac = cells[from], dc = cells[to];
  const ak = ac - side * 12;
  const av = R.KIND_VALUE[ak];
  if (dc === 0) {
    let s = (ctx.hist ? ctx.hist[from * N + to] : 0) + 40;
    if (ctx.killer[ply] === mv) s += 300;
    return s;
  }
  const ds = R.sideOf(dc), dk = dc - ds * 12;
  const dv = R.KIND_VALUE[dk];
  const canEng = !!(engBits & (1 << (ak - 1)));
  if (dk === 12) {
    const canCarry = canEng || sw.onlyGongbingCarryFlag === false;
    if (canCarry) return 900000 + av;
    return -50000;
  }
  if (ak === 10) {
    if (dk === 11) return 300 + 2600;
    return 4000 + dv * 8 - av * 4;
  }
  if (dk === 10) return 400 + 460 - av * 4;
  if (dk === 11) {
    if (canEng) return 6000 + 2800;
    return -3000 - av * 4;
  }
  const ar = R.KIND_RANK[ak], dr = R.KIND_RANK[dk];
  if (ar > dr) return 3000 + dv * 10 - av;
  if (ar < dr) return -1500 - av * 6;
  return 500 + dv * 6 - av * 6;
}

function orderMoves4(cells, moves, side, sw, engBits, ctx, ply, ttMv) {
  const n = moves.length;
  if (n <= 1) return;
  let sc = ctx._sc;
  if (!sc || sc.length < n) sc = ctx._sc = new Float64Array(Math.max(n, 400));
  for (let i = 0; i < n; i++) {
    const mv = moves[i];
    sc[i] = mv === ttMv ? 1e9 : moveOrderScore4(cells, mv, side, sw, engBits, ctx, ply);
  }
  if (n <= 100) {
    for (let i = 1; i < n; i++) {
      const mv = moves[i], s = sc[i];
      let j = i - 1;
      while (j >= 0 && sc[j] < s) { moves[j + 1] = moves[j]; sc[j + 1] = sc[j]; j--; }
      moves[j + 1] = mv; sc[j + 1] = s;
    }
  } else {
    const idx = new Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    idx.sort((a, b) => sc[b] - sc[a] || a - b);
    const tmp = moves.slice();
    for (let i = 0; i < n; i++) moves[i] = tmp[idx[i]];
  }
}

/* 搜索层阵营关系（显式化，供公平性回归直接断言）。
 * 连横合纵：座位奇偶同队（0-2 / 1-3）；乱世争锋：其余三家互为对手、同桌即同号。
 * 该关系只回答「两席是否同阵营」，与「对手用的是哪个引擎、来自哪一方」毫无关系，
 * 因此引擎在四人局中对四个席位一视同仁——这是「武德」的可验证实现。 */
function sameCamp(s, ns, ctx) {
  if (ctx.fourMode === 'chaos') return s === ns;
  return ((s + 2) % 4) === ns;
}

/* 吃子静态扩展：只看吃子走法 */
function quiesce(cells, side, alpha, beta, ply, ctx, qd) {
  ctx.nodes++;
  if ((ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) ctx.aborted = true;
  if (ctx.aborted) return 0;
  const stand = ctx.evFn(cells, side, ctx.fourMode);
  if (qd <= 0) return stand;
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  const sb = ctx.moveBufs[ply] || (ctx.moveBufs[ply] = []);
  const tmp = ctx.qBufs[ply] || (ctx.qBufs[ply] = []);
  tmp.length = 0;
  R.genMoves(cells, side, ctx.sw, ctx.fourMode, sb);
  for (let i = 0; i < sb.length; i++) {
    const mv = sb[i];
    if (cells[mv & 255] !== 0) tmp.push(mv);
  }
  if (!tmp.length) return alpha;
  const engBits = R.engineerMask(cells, side);
  orderMoves4(cells, tmp, side, ctx.sw, engBits, ctx, ply, 0);
  for (let i = 0; i < tmp.length; i++) {
    const mv = tmp[i];
    const from = mv >> 8, to = mv & 255;
    const ac = cells[from], dc = cells[to];
    // 明显亏损交换剪枝（非特殊子）
    if (dc !== 0) {
      const dk = R.kindOf(dc), ak = ac - side * 12;
      if (ak !== 10 && dk !== 10 && ak !== 9 && dk !== 11 && dk !== 12) {
        const dv = R.KIND_VALUE[dk], av = R.KIND_VALUE[ak];
        if (R.KIND_RANK[ak] < R.KIND_RANK[dk] && av > 30 && stand + dv + 60 < alpha) continue;
      }
    }
    const u = R.doMove(cells, from, to, ctx.sw, ctx.fourMode);
    if (u.illegal) continue;
    let val;
    if (u.term) {
      val = u.term === 1 ? (MATE - ply) : (u.term === 2 ? 0 : (-MATE + ply));
    } else {
      const ns = R.nextAliveSeat(cells, side);
      const child = quiesce(cells, ns, -beta, -alpha, ply + 1, ctx, qd - 1);
      val = sameCamp(side, ns, ctx) ? child : -child;
    }
    R.undoMove(cells, u);
    if (ctx.aborted) return 0;
    if (val > alpha) alpha = val;
    if (alpha >= beta) return alpha;
  }
  return alpha;
}

/* ---------------- 主搜索：negamax PVS ---------------- */
function negamax(cells, side, depth, alpha, beta, ply, ctx, h1, h2) {
  ctx.nodes++;
  if ((ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) ctx.aborted = true;
  if (ctx.aborted) return 0;
  if (depth <= 0) return quiesce(cells, side, alpha, beta, ply, ctx, ctx.qdepth);

  const ti = (h1 & TT_MASK);
  let ttMv = 0;
  if (TT_K1[ti] === h1 && TT_K2[ti] === h2) {
    const tmvp = TT_MV[ti];
    if (tmvp) ttMv = tmvp - 1;
    if (TT_DEP[ti] >= depth) {
      let v = TT_SC[ti];
      if (v >= MATE_LO) v -= ply; else if (v <= -MATE_LO) v += ply;
      const fl = TT_FLAG[ti];
      if (fl === 1) return v;
      if (fl === 2 && v >= beta) return v;
      if (fl === 3 && v <= alpha) return v;
    }
  }

  const moves = ctx.moveBufs[ply] || (ctx.moveBufs[ply] = []);
  R.genMoves(cells, side, ctx.sw, ctx.fourMode, moves);
  if (moves.length === 0) {
    // 困毙：整方移除（同 host _checkStuck）；若含终局则直接判分，否则换下一家继续
    const rec = R.stuckElim(cells, side, ctx.fourMode);
    let val;
    if (rec.term) {
      val = rec.term === 1 ? (MATE - ply) : (rec.term === 2 ? 0 : (-MATE + ply));
    } else {
      const ns = R.nextAliveSeat(cells, side);
      const h = zhash4(cells, ns);
      const child = negamax(cells, ns, depth, alpha, beta, ply + 1, ctx, h[0], h[1]);
      val = sameCamp(side, ns, ctx) ? child : -child;
    }
    R.undoStuck(cells, rec);
    return val;
  }
  const engBits = R.engineerMask(cells, side);
  orderMoves4(cells, moves, side, ctx.sw, engBits, ctx, ply, ttMv);

  const alpha0 = alpha;
  let best = -INF, bestMv = 0;
  const n = moves.length;
  for (let i = 0; i < n; i++) {
    const mv = moves[i];
    const from = mv >> 8, to = mv & 255;
    const ac = cells[from], dc = cells[to];
    const u = R.doMove(cells, from, to, ctx.sw, ctx.fourMode);
    if (u.illegal) continue;
    let val;
    if (u.term) {
      val = u.term === 1 ? (MATE - ply) : (u.term === 2 ? 0 : (-MATE + ply));
    } else {
      const ns = R.nextAliveSeat(cells, side);
      hashAfter4To(_hOut, h1, h2, from, to, ac, dc, cells[from], cells[to], side, ns);
      const nh1 = _hOut[0], nh2 = _hOut[1];
      const sameTeam = sameCamp(side, ns, ctx);
      if (sameTeam) {
        // 同盟方行棋（allies 且搭档存活）：同一阵营视角，极值方向一致
        let red = 0;
        if (depth >= 3 && i >= 4 && dc === 0 && mv !== ttMv) red = 1 + ((i >= 10 && depth >= 4) ? 1 : 0);
        val = negamax(cells, ns, depth - 1 - red, alpha, beta, ply + 1, ctx, nh1, nh2);
        if (!ctx.aborted && red > 0 && val > alpha) {
          val = negamax(cells, ns, depth - 1, alpha, beta, ply + 1, ctx, nh1, nh2);
        }
      } else if (i === 0) {
        val = -negamax(cells, ns, depth - 1, -beta, -alpha, ply + 1, ctx, nh1, nh2);
      } else {
        let red = 0;
        if (depth >= 3 && i >= 4 && dc === 0 && mv !== ttMv) red = 1 + ((i >= 10 && depth >= 4) ? 1 : 0);
        val = -negamax(cells, ns, depth - 1 - red, -alpha - 1, -alpha, ply + 1, ctx, nh1, nh2);
        if (!ctx.aborted && val > alpha && (red > 0 || val < beta)) {
          val = -negamax(cells, ns, depth - 1, -beta, -alpha, ply + 1, ctx, nh1, nh2);
        }
      }
    }
    R.undoMove(cells, u);
    if (ctx.aborted) return 0;
    if (val > best) { best = val; bestMv = mv; }
    if (val > alpha) {
      alpha = val;
      if (dc === 0) {
        ctx.hist[from * N + to] += depth * depth;
        if (ctx.hist[from * N + to] > 1000000) ctx.hist[from * N + to] = 1000000;
      }
    }
    if (alpha >= beta) {
      if (dc === 0) ctx.killer[ply] = mv;
      break;
    }
  }
  if (!ctx.aborted) {
    const old = TT_K1[ti] === h1 && TT_K2[ti] === h2 && TT_FLAG[ti] !== 0;
    if (!old || TT_DEP[ti] <= depth) {
      let sv = best;
      if (sv >= MATE_LO) sv += ply; else if (sv <= -MATE_LO) sv -= ply;
      TT_K1[ti] = h1; TT_K2[ti] = h2; TT_MV[ti] = bestMv ? bestMv + 1 : 0;
      TT_SC[ti] = sv; TT_DEP[ti] = depth;
      TT_FLAG[ti] = best <= alpha0 ? 3 : (best >= beta ? 2 : 1);
    }
  }
  return best;
}

/* 单世界根搜索：对每个候选走法求精确分（根全窗口） */
function searchRootWorld(cellsBase, side, moves, depth, ctx) {
  const n = moves.length;
  const out = new Float64Array(n);
  const cells = cellsBase.slice();
  const h0 = zhash4(cells, side);
  const sw = ctx.sw, fourMode = ctx.fourMode;
  for (let i = 0; i < n; i++) {
    const mv = moves[i];
    const from = mv >> 8, to = mv & 255;
    const ac = cells[from], dc = cells[to];
    const u = R.doMove(cells, from, to, sw, fourMode);
    if (u.illegal) { out[i] = -INF; continue; }
    let val;
    if (u.term) {
      val = u.term === 1 ? MATE : (u.term === 2 ? 0 : -MATE);
    } else {
      const ns = R.nextAliveSeat(cells, side);
      hashAfter4To(_hOut, h0[0], h0[1], from, to, ac, dc, cells[from], cells[to], side, ns);
      const child = negamax(cells, ns, depth - 1, -INF, INF, 1, ctx, _hOut[0], _hOut[1]);
      val = sameCamp(side, ns, ctx) ? child : -child;
    }
    R.undoMove(cells, u);
    if (ctx.aborted) return null;
    out[i] = val;
  }
  return out;
}

function removeForbiddenMoves4(moves, opts) {
  const forbidden = opts && opts.forbiddenMvs;
  const risky = opts && opts.riskyTo;
  if ((!forbidden || !forbidden.size) && (!risky || !risky.size)) return moves;
  return moves.filter(mv => {
    if (forbidden && forbidden.has(mv)) return false;
    if (risky && risky.has(mv & 255)) return false;
    return true;
  });
}

/* ---------------- 根决策（单线程 / 预算内逐级淘汰） ----------------
 * opts: { budgetMs, worlds, depth, rootK, rootK2, risk, qdepth, forbiddenMvs, evalWeights }
 * 轮次：A 深1（全体候选 × 少量世界，leaf=静态吃子扩展）→ 保留 K1
 *       B 深2（K1 × 半数世界）→ 保留 K2
 *       C 深3..maxDepth 迭代加深（K2 × 全体世界），预算内最后一轮完整结果为准
 */
function chooseMove4(belief, rng, opts) {
  opts = opts || {};
  const side = belief.mySeat, sw = belief.sw, fourMode = belief.fourMode;
  const t0 = Date.now();
  const budget = opts.budgetMs || 400;
  const deadline = t0 + Math.max(100, budget - 15);
  const W = Math.max(1, Math.min(32, opts.worlds || 8));
  const maxDepth = Math.max(1, opts.depth || 4);
  const rootK1 = Math.max(2, opts.rootK1 || opts.rootK || 16);
  const rootK2 = Math.max(1, opts.rootK2 || 7);
  const risk = opts.risk == null ? 0 : opts.risk;
  const qdepth = opts.qdepth == null ? 2 : opts.qdepth;

  const worlds = belief.sampleWorlds(rng, W);
  if (!worlds.length) return null;
  let cands = [];
  R.genMoves(worlds[0], side, sw, fourMode, cands);
  cands = removeForbiddenMoves4(cands, opts);
  if (!cands.length) return null;

  ttClear4();
  const evFn = opts.evalWeights ? E.makeEval4(opts.evalWeights) : E.evaluate4;
  const ctx = {
    sw: sw, fourMode: fourMode, deadline: deadline, nodes: 0, aborted: false, qdepth: qdepth,
    evFn: evFn, hist: new Int32Array(N * N), killer: new Int32Array(256), moveBufs: [], qBufs: [], rootSide: side
  };

  function evalCands(moves, depth, wList) {
    const n = moves.length;
    const sum = new Float64Array(n), mn = new Float64Array(n).fill(INF);
    let cnt = 0;
    for (let wi = 0; wi < wList.length; wi++) {
      if (wi > 0 && Date.now() > deadline - 8) break;
      ctx.aborted = false;
      const vals = searchRootWorld(wList[wi], side, moves, depth, ctx);
      if (!vals) break;
      cnt++;
      for (let i = 0; i < n; i++) { sum[i] += vals[i]; if (vals[i] < mn[i]) mn[i] = vals[i]; }
      if (ctx.nodes > 0 && Date.now() > deadline) break;
    }
    if (!cnt) return null;
    const arr = [];
    for (let i = 0; i < n; i++) {
      const mean = sum[i] / cnt;
      const down = cnt > 1 ? Math.min(0, mn[i] - mean) : 0;
      arr.push({ mv: moves[i], mean: mean, min: mn[i], sel: mean + risk * down });
    }
    arr.sort((a, b) => b.sel - a.sel || a.mv - b.mv);
    return { arr: arr, cnt: cnt, total: wList.length, depth: depth, nodes: ctx.nodes, ms: Date.now() - t0 };
  }

  let best = null;
  function accept(res) {
    if (!res) return;
    if (!best || res.depth > best.depth || (res.depth === best.depth && res.cnt > best.cnt)) best = res;
  }
  const mkInfo = (res) => ({
    mode: '4p', depth: res.depth, worlds: res.cnt, requested: W, nodes: res.nodes,
    ms: Date.now() - t0, picked: res.arr[0], top: res.arr.slice(0, opts.topN || 6)
  });

  // ---- A：深度 1，少量世界，全体候选 ----
  let cur = cands.slice();
  let res = evalCands(cur, 1, worlds.slice(0, Math.min(W, 4)));
  if (!res) res = evalCands(cur, 1, worlds.slice(0, 1));
  if (!res) return null;
  accept(res);
  const K1 = Math.min(cur.length, Math.max(rootK1, 12));
  if (K1 < cur.length) cur = res.arr.slice(0, K1).map(a => a.mv);

  if (maxDepth >= 2) {
    // ---- B：深度 2，K1 × 最多 8 世界 ----
    if (cur.length > 1 && Date.now() < deadline - 30) {
      res = evalCands(cur, 2, worlds.slice(0, Math.min(W, 8)));
      if (res && res.cnt >= 1) {
        accept(res);
        const K2 = Math.min(cur.length, Math.max(1, rootK2));
        if (K2 < cur.length) cur = res.arr.slice(0, K2).map(a => a.mv);
      }
    }
    // ---- C：迭代加深 3..maxDepth（K2 × 全体世界） ----
    for (let d = 3; d <= maxDepth; d++) {
      if (Date.now() > deadline - 25) break;
      const r = evalCands(cur, d, worlds);
      if (!r || r.cnt < Math.max(1, Math.ceil(worlds.length * 0.5))) break;
      accept(r);
      if (d + 1 <= maxDepth && r.arr.length > 2 && cur.length > 3) {
        const kNext = Math.min(cur.length, 3);
        cur = r.arr.slice(0, kNext).map(a => a.mv);
      }
      if (Date.now() > deadline - 15) break;
    }
  }

  const mv = best.arr[0].mv;
  return { fromIdx: mv >> 8, toIdx: mv & 255, mv: mv, info: mkInfo(best) };
}

module.exports = {
  chooseMove4, searchRootWorld, negamax, quiesce, orderMoves4, moveOrderScore4,
  ttClear4, zhash4, hashAfter4, removeForbiddenMoves4, sameCamp
};

};
/* ---- ai/agent.js ---- */
_mods["ai/agent.js"] = function (exports, require, module) {
/* ============================================================
 * 暗棋引擎 —— 决策代理（可直接替换参考软件 AIAgent 的 think 接口）
 * 输入只有 observe(seat) 投影与 eventsSince 情报流，不触碰真值。
 *   const agent = new DarkAgent({ observe, eventsSince, seat, rng, budgetMs });
 *   const mv = await agent.think();   // { from:'s0r1c1', to:'s0r2c1', thinkMs, info }
 * ============================================================ */
'use strict';
/* 浏览器兼容：os/fs/path 仅 Node 环境；浏览器降级 workers=1 + 默认权重 */
let os, fs, path;
try { os = require('os'); fs = require('fs'); path = require('path'); } catch (e) { /* 浏览器 */ }
const G = require('../core/geometry.js');
const XR = require('../core/rules.js');
const { Belief } = require('./belief.js');
const Search = require('./search.js');

const CHAMPION_FILE = path ? path.join(__dirname, '..', '..', 'data', 'champion.json') : null;
let _championCache = null, _championLoaded = false;
function loadChampion() {
  if (!_championLoaded) {
    _championLoaded = true;
    try {
      if (!fs || !CHAMPION_FILE) return null;
      const j = JSON.parse(fs.readFileSync(CHAMPION_FILE, 'utf8'));
      if (j && j.profile === 'v6' && j.params) _championCache = j.params;
    } catch (e) { _championCache = null; }
  }
  return _championCache;
}

function defaultWorkers() {
  if (!os) return 1;   // 浏览器/APK：单线程
  const n = (os.cpus() || []).length || 2;
  return Math.max(1, Math.min(8, n - 1));
}

class DarkAgent {
  constructor(opts) {
    opts = opts || {};
    this.observeFn = opts.observe;
    this.eventsSinceFn = opts.eventsSince || null;
    this.seat = opts.seat | 0;
    this.rng = opts.rng || Math.random;
    this.obs0 = null;
    this.belief = null;
    this.lastInfo = null;
    this.lastMove = null;
    this.opts = {
      budgetMs: opts.budgetMs || 1500,
      worlds: opts.worlds || 32,
      depth: opts.depth || 6,
      rootK: opts.rootK || 20,
      rootK2: opts.rootK2 || opts.rootK || 8,
      risk: opts.risk == null ? 0 : opts.risk,
      riskMode: opts.riskMode || 'cvar',
      qdepth: opts.qdepth == null ? 3 : opts.qdepth,
      workers: opts.workers == null ? defaultWorkers() : opts.workers,
      acgSampler: !!opts.acgSampler,
      evalProfile: opts.evalProfile || 'v6',
      evalWeights: opts.evalWeights != null ? opts.evalWeights : loadChampion()
    };
    if (opts.sw) this.opts.sw = opts.sw;
  }

  _ensureBelief(obs) {
    const sw = this.opts.sw || obs.sw || {};
    if (!this.belief) this.belief = new Belief(this.seat, sw);
    else if (obs.sw) this.belief.sw = obs.sw;
    return this.belief;
  }

  async think() {
    const t0 = Date.now();
    const obs = this.observeFn();
    this.obs0 = obs;
    const belief = this._ensureBelief(obs);

    if (this.eventsSinceFn) {
      try {
        let r = this.eventsSinceFn(0);
        let events = r;
        if (r && !Array.isArray(r) && r.events) events = r.events;
        if (Array.isArray(events)) belief.ingestEvents(events);
      } catch (e) { /* 情报流失败不阻塞 */ }
    }
    belief.update(obs);

    if (obs.phase && obs.phase !== 'play') return null;
    const searchOpts = Object.assign({}, this.opts);
    if (Array.isArray(this.blacklist) && this.blacklist.length) {
      const forbiddenMvs = new Set();
      this.blacklist.forEach(item => {
        try {
          const fromIdx = G.cellIdToIdx(item.from);
          const toIdx = G.cellIdToIdx(item.to);
          forbiddenMvs.add((fromIdx << 6) | toIdx);
        } catch (e) { /* 旧坐标格式无效时忽略 */ }
      });
      if (forbiddenMvs.size) searchOpts.forbiddenMvs = forbiddenMvs;
    }
    let res = await Search.chooseMovePar(belief, this.rng, searchOpts);

    // 低端机/极短预算下，深度搜索可能一个完整世界都没跑完。
    // 不能让代理返回 null 后在 UI 上表现为“卡死/不走棋”，依次降级到浅层搜索和合法走法。
    if (!res) {
      try {
        res = Search.chooseMove(belief, this.rng, Object.assign({}, searchOpts, {
          workers: 1, worlds: Math.min(4, searchOpts.worlds || 4),
          depth: 1, rootK: 8, rootK2: 4, qdepth: 1,
          budgetMs: Math.min(250, searchOpts.budgetMs || 250)
        }));
        if (res && res.info) res.info.fallback = 'shallow';
      } catch (e) { res = null; }
    }

    if (!res) {
      try {
        const worlds = belief.sampleWorlds(this.rng, 1);
        const cells = worlds && worlds[0];
        const moves = [];
        if (cells) XR.genMoves(cells, this.seat, belief.sw, moves);
        if (moves.length) {
          // 优先选择非吃子送命候选；没有时仍返回合法动作，由主机规则做最终裁决。
          const mv = moves[Math.floor(this.rng() * moves.length)];
          res = { fromIdx: mv >> 6, toIdx: mv & 63, mv, info: { fallback: 'legalMove' } };
        }
      } catch (e) { res = null; }
    }

    if (!res) return null;
    const out = {
      from: G.idxToCellId(res.fromIdx),
      to: G.idxToCellId(res.toIdx),
      thinkMs: Date.now() - t0,
      info: res.info
    };
    this.lastInfo = res.info;
    this.lastMove = { from: out.from, to: out.to };
    return out;
  }

  /* 兼容参考 AIAgent 的 rejectLast；非法候选只在当前局面短期屏蔽。 */
  rejectLast(from, to, moveNo) {
    this.blacklist = this.blacklist || [];
    this.blacklist.push({ from, to, moveNo: moveNo | 0 });
    if (this.blacklist.length > 64) this.blacklist.shift();
  }

  clearRejections() {
    this.blacklist = [];
  }
}

module.exports = { DarkAgent, loadChampion, CHAMPION_FILE };

};
/* ---- ai/agent4.js ---- */
_mods["ai/agent4.js"] = function (exports, require, module) {
/* ============================================================
 * 星火引擎 —— 四国决策代理（四国 129 格 / 连横合纵 & 乱世争锋）
 * 输入只有 observe(seat) 投影与 eventsSince 情报流，不触碰对局真值。
 *   const agent = new FourAgent({ observe, eventsSince, seat, rng, sw, budgetMs });
 *   const mv = await agent.think(); // { from:'s0r1c1', to:'s0r2c1', thinkMs, info }
 * ============================================================ */
'use strict';
const G4 = require('../core/geometry4.js');
const R4 = require('../core/rules4.js');
const { Belief4, NAME_KIND } = require('./belief4.js');
const S4 = require('./search4.js');

class FourAgent {
  constructor(opts) {
    opts = opts || {};
    this.observeFn = opts.observe;
    this.eventsSinceFn = opts.eventsSince || null;
    this.seat = opts.seat | 0;
    this.rng = opts.rng || Math.random;
    this.sw = opts.sw || null;
    this.opts = {
      budgetMs: opts.budgetMs || 450,
      worlds: opts.worlds || 10,
      depth: opts.depth || 6,          // 迭代加深上限；实际深度由预算内能否完成决定
      rootK: opts.rootK || 18,
      rootK2: opts.rootK2 || 7,
      risk: opts.risk == null ? 0 : opts.risk,
      qdepth: opts.qdepth == null ? 2 : opts.qdepth,
      evalWeights: opts.evalWeights != null ? opts.evalWeights : null
    };
    this.belief = null;
    this.blacklist = [];
    this.lastInfo = null;
    this.lastMove = null;
  }

  async think() {
    const t0 = Date.now();
    const obs = this.observeFn();
    if (!obs) return null;
    const fourMode = obs.fourMode === 'chaos' ? 'chaos' : 'allies';
    if (!this.belief) this.belief = new Belief4(this.seat, obs.sw || this.sw || {}, fourMode);
    else {
      this.belief.sw = obs.sw || this.belief.sw;
      this.belief.fourMode = fourMode;
    }
    if (this.eventsSinceFn) {
      try {
        const r = this.eventsSinceFn(0);
        const events = Array.isArray(r) ? r : (r && r.events);
        if (Array.isArray(events)) this.belief.ingestEvents(events);
      } catch (e) { /* 情报流失败不阻塞 */ }
    }
    this.belief.update(obs);
    if (obs.phase && obs.phase !== 'play') return null;
    if (obs.eliminated && obs.eliminated[this.seat]) return null;

    const searchOpts = Object.assign({}, this.opts);
    // 保守合法性过滤：敌方大本营内未移动过的棋子可能是军旗，若不能确定该方已无存活地雷，
    // 任何攻击该格的走法都可能被裁判以「扛旗前须挖光地雷」拒绝 → 根候选直接剔除。
    const swNow = obs.sw || this.sw || R4.DEFAULT_SW;
    if (swNow.flagNeedMinesCleared !== false) {
      const risky = new Set();
      const flagCells = obs.flagCells || {};
      for (let ts = 0; ts < 4; ts++) {
        if (ts === this.seat || R4.isAllies(this.seat, ts, fourMode)) continue;
        const hqs = G4.HQ_CELLS[ts];
        for (let q = 0; q < hqs.length; q++) {
          const hqIdx = hqs[q];
          const hqId = G4.idx4ToCellId(hqIdx);
          let riskyCell = false;
          if (flagCells[ts] === hqId) riskyCell = true;
          for (const p of obs.pieces) {
            if (p.side !== ts || !p.alive || p.cell !== hqId) continue;
            if (p.kind === 'junqi' || !p.hasMoved) riskyCell = true;
          }
          if (riskyCell && !this.belief.sureNoMinesAlive(ts)) risky.add(hqIdx);
        }
      }
      if (risky.size) searchOpts.riskyTo = risky;
    }
    if (this.blacklist.length) {
      const forb = new Set();
      for (const b of this.blacklist) {
        const fi = G4.cellIdToIdx4(b.from), ti = G4.cellIdToIdx4(b.to);
        if (fi >= 0 && ti >= 0) forb.add((fi << 8) | ti);
      }
      if (forb.size) searchOpts.forbiddenMvs = forb;
    }
    let res = null;
    try { res = S4.chooseMove4(this.belief, this.rng, searchOpts); } catch (e) { res = null; }
    if (!res) {
      try {
        res = S4.chooseMove4(this.belief, this.rng, Object.assign({}, searchOpts, {
          budgetMs: Math.min(160, searchOpts.budgetMs), worlds: 2, depth: 1, rootK: 6, qdepth: 1
        }));
        if (res && res.info) res.info.fallback = 'shallow';
      } catch (e) { res = null; }
    }
    if (!res) {
      // 最后兜底：按公开观察构造保守布局（未知按排长处理）生成合法走法
      try {
        const cells = this._fallbackCells(obs);
        const moves = [];
        R4.genMoves(cells, this.seat, obs.sw || this.sw || R4.DEFAULT_SW, fourMode, moves);
        const allowed = S4.removeForbiddenMoves4(moves, searchOpts);
        const pool = allowed.length ? allowed : moves;
        if (pool.length) {
          const mv = pool[(this.rng() * pool.length) | 0];
          res = { fromIdx: mv >> 8, toIdx: mv & 255, mv: mv, info: { fallback: 'legalMove' } };
        }
      } catch (e) { res = null; }
    }
    if (!res) return null;
    const out = {
      from: G4.idx4ToCellId(res.fromIdx),
      to: G4.idx4ToCellId(res.toIdx),
      thinkMs: Date.now() - t0,
      info: res.info || null
    };
    this.lastInfo = res.info || null;
    this.lastMove = { from: out.from, to: out.to };
    return out;
  }

  _fallbackCells(obs) {
    const cells = new Uint8Array(G4.N);
    for (const p of obs.pieces) {
      if (!p.alive) continue;
      const idx = G4.cellIdToIdx4(p.cell);
      if (idx < 0) continue;
      let kind = p.kind;
      if (!kind && p.side === this.seat) continue; // 不会发生
      if (!kind) kind = 'paizhang';
      const code = NAME_KIND[kind] || 8;
      cells[idx] = p.side * 12 + code;
    }
    return cells;
  }

  rejectLast(from, to, moveNo) {
    this.blacklist.push({ from: from, to: to, moveNo: moveNo | 0 });
    if (this.blacklist.length > 64) this.blacklist.shift();
  }

  clearRejections() { this.blacklist = []; }
}

module.exports = { FourAgent };

};
/* ---- ai/flip.js ---- */
_mods["ai/flip.js"] = function (exports, require, module) {
/* ============================================================
 * 星火引擎 —— 传统二人翻棋下法（翻 / 走 / 攻；暗子不可攻击）
 * 规则口径与烽火 1.2.2 翻棋引擎完全一致：
 *   50 枚棋子随机铺满 50 个非行营兵站、首次翻子定色（首家执色 0）、
 *   每回合翻一枚暗子 或 移动/攻击一枚已翻开的己方棋子；
 *   暗子不可被攻击；对方存活地雷未清光前不可将军旗作为目标；
 *   行营安全岛；工兵/继承职能挖雷扛旗；炸弹撞子同尽（撞旗同尽扛旗）；无动作判负。
 * 决策：公开信息（已翻子 / 暗子位置 / 剩余配额）采样一致世界 +
 *       确定化 alpha-beta 搜索（翻子按世界平均期望）+ 残局全明精确深搜。
 * 对外：chooseFlipAction(game, opts) → 宿主 Rules.flipApply 可接受的动作
 * ============================================================ */
'use strict';
const G = require('../core/geometry.js');

const NAME_KIND = G.NAME_KIND;
const KIND_COUNT = G.KIND_COUNT;
const MATE = 100000;

const V = [0, 100, 88, 76, 64, 54, 46, 38, 30, 26, 60, 18, 0]; // 1..12 翻棋子力（军旗 0）
/* 公开盘面编码：0=空格，HIDDEN=未翻开棋子（位置公开、兵种未知），s*12+k=已翻开棋子 */
const HIDDEN = 255;
const FLIP_SW = {
  flagNeedMinesCleared: true, onlyGongbingCarryFlag: false, bombCanKillFlag: true,
  hqCapturable: true, gongbingRailTurn: true, gongbingSurviveMine: true, stuckLose: true
};
const EV = {
  wDigGB: 2.0, wDigOther: 1.2, wDigClose: 6, wDigReach: 12,
  wFlag: 900, wFlagNear: 300, wFlagMid: 95, wFlagReach: 16, wFlagFarGB: 1.8, wFlagFarOther: 1.1,
  wPushReach: 12, wPush: 0.8, wOff: 1.0, wCamp: 5
};

function sideOf(code) { return code > 12 ? 1 : 0; }
function kindOf(code) { return code > 12 ? code - 12 : code; }

/* ---------- 从宿主 game 提取公开信息（绝不读暗子真值） ---------- */
function analyze(game) {
  const board = game.board;
  const N = board.N;
  const occ = new Int8Array(N).fill(-1);
  const pcs = [];
  const pubCells = new Uint8Array(N);
  const rev = new Uint8Array(N);
  const idAt = new Array(N).fill(null);
  const revealedCnt = [];
  for (let s = 0; s < 2; s++) revealedCnt.push(new Int16Array(13));
  const deadMines = [0, 0];
  for (const p of game.pieces) {
    const k = NAME_KIND[p.kind] || 0;
    if (!p.alive) {
      if (p.revealed && k) {
        revealedCnt[p.side][k]++;
        if (k === 11) deadMines[p.side]++;
      }
      continue;
    }
    const idx = board.idx[p.cell];
    if (idx === undefined || idx < 0) continue;
    occ[idx] = pcs.length;
    idAt[idx] = p.id;
    pcs.push({ id: p.id, side: p.side, k: k, idx: idx, revealed: !!p.revealed });
    if (p.revealed) {
      rev[idx] = 1;
      pubCells[idx] = p.side * 12 + k;
      revealedCnt[p.side][k]++;
    } else {
      pubCells[idx] = HIDDEN;
    }
  }
  const darkCells = [];
  for (let i = 0; i < N; i++) if (occ[i] >= 0 && !rev[i]) darkCells.push(i);
  const rem = [];
  for (let s = 0; s < 2; s++) {
    rem.push(new Int16Array(13));
    for (let k = 1; k <= 12; k++) {
      let v = KIND_COUNT[k] - revealedCnt[s][k];
      if (v < 0) v = 0;
      rem[s][k] = v;
    }
  }
  return {
    board: board, N: N, occ: occ, pcs: pcs, pubCells: pubCells, rev: rev, idAt: idAt,
    darkCells: darkCells, rem: rem, deadMines: deadMines, turn: game.turn,
    sw: game.sw || FLIP_SW, colorAssigned: !!game.colorAssigned
  };
}

const _flipRayCache = new WeakMap();
function flipRays(board) {
  let r = _flipRayCache.get(board);
  if (r) return r;
  const N = board.N, RAIL = board.railAdj, T = board.turns;
  const rays = [];
  for (let i = 0; i < N; i++) rays.push([]);
  function straightNext(prev, cur) {
    const t = T[cur], nb = RAIL[cur];
    if (!t) {
      if (nb.length === 2) { const o = nb[0] === prev ? nb[1] : nb[0]; return o !== undefined && o !== prev ? [o] : []; }
      return [];
    }
    const res = [];
    for (let i = 0; i < nb.length; i++) {
      const nx = nb[i];
      if (nx === prev) continue;
      const cls = t.get(prev + ',' + nx);
      if ((cls === undefined ? 'rt' : cls) === 'str') res.push(nx);
    }
    return res;
  }
  function walk(prev, cur, path, out) {
    const nx = straightNext(prev, cur);
    if (!nx.length) { out.push(path.slice()); return; }
    for (let i = 0; i < nx.length; i++) { path.push(nx[i]); walk(cur, nx[i], path, out); path.pop(); }
  }
  for (let i = 0; i < N; i++) for (const nb of RAIL[i]) walk(i, nb, [nb], rays[i]);
  _flipRayCache.set(board, rays);
  return rays;
}

function flipEngineerMask(cells, side) {
  const base = side * 12;
  let maxK = 0, hasGB = false;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c <= base || c > base + 12) continue;
    const k = c - base;
    if (k === 9) { hasGB = true; break; }
    if (k < 9 && k > maxK) maxK = k;
  }
  if (hasGB) return 1 << 8;
  return maxK ? ((1 << 8) | (1 << (maxK - 1))) : (1 << 8);
}
function resolveBattle(ak, dk, sw, eng) {
  const r = { atkDies: false, defDies: false, flag: false, result: '' };
  if (ak === 10) {
    if (dk === 12) {
      if (sw.bombCanKillFlag) { r.atkDies = true; r.defDies = true; r.flag = true; r.result = 'flag'; }
      else { r.atkDies = true; r.result = 'bombSelfOnFlag'; }
    } else { r.atkDies = true; r.defDies = true; r.result = 'mutual'; }
    return r;
  }
  if (dk === 10) { r.atkDies = true; r.defDies = true; r.result = 'mutual'; return r; }
  if (dk === 11) {
    if (ak === 9 || eng) {
      r.defDies = true; r.result = 'digMine';
      if (!sw.gongbingSurviveMine) { r.atkDies = true; r.result = 'mutual'; }
    } else { r.atkDies = true; r.result = 'hitMine'; }
    return r;
  }
  if (dk === 12) {
    if (ak === 9 || eng || !sw.onlyGongbingCarryFlag) { r.defDies = true; r.flag = true; r.result = 'flag'; }
    else { r.atkDies = true; r.result = 'flagDeny'; }
    return r;
  }
  const ar = G.KIND_RANK[ak], dr = G.KIND_RANK[dk];
  if (ar > dr) { r.defDies = true; r.result = 'win'; }
  else if (ar < dr) { r.atkDies = true; r.result = 'lose'; }
  else { r.atkDies = true; r.defDies = true; r.result = 'mutual'; }
  return r;
}

/* ---------- 动作生成（公开信息；dm=双方已阵亡的已翻地雷数，用于军旗锁） ----------
 * flip 动作编码 0x10000|cell；move/attack 编码 (from<<8)|to */
function genActions(an, rev, cells, side, dm, sw) {
  const N = an.N, adj = an.board.adj, RAIL = an.board.railAdj, types = an.board.cells;
  const flips = [], moves = [];
  for (let i = 0; i < N; i++) if (cells[i] !== 0 && !rev[i]) flips.push(0x10000 | i);
  const hqCap = sw.hqCapturable !== false;
  const gbTurn = sw.gongbingRailTurn !== false;
  const minesCleared = sw.flagNeedMinesCleared === false;
  const flagOK = minesCleared || dm[1 - side] >= 3;
  const rays = flipRays(an.board);
  for (let i = 0; i < N; i++) {
    if (rev[i] === 0) continue;
    const c = cells[i];
    if (!c) continue;
    const s = sideOf(c);
    if (s !== side) continue;
    const k = kindOf(c);
    if (k === 11 || k === 12) continue;
    if (types[i].type === 'hq') continue; // 入大本营冻结
    // 单步
    const ad = adj[i];
    for (let q = 0; q < ad.length; q++) {
      const j = ad[q].to;
      const tj = cells[j];
      if (tj === 0) { moves.push((i << 8) | j); continue; }
      if (rev[j] === 0) continue;            // 暗子不可攻击
      if (sideOf(tj) === side) continue;
      const cell = types[j];
      if (cell.type === 'camp') continue;    // 行营安全岛
      if (!hqCap && cell.type === 'hq') continue;
      if (kindOf(tj) === 12 && !flagOK) continue;
      moves.push((i << 8) | j);
    }
    // 铁路多步
    if (k === 9 && gbTurn) {
      const seen = new Uint8Array(N);
      const q = [i]; let qh = 0; seen[i] = 1;
      while (qh < q.length) {
        const cur = q[qh++];
        const nb = RAIL[cur];
        for (let t = 0; t < nb.length; t++) {
          const j = nb[t];
          if (seen[j]) continue;
          const tj = cells[j];
          if (tj === 0) { seen[j] = 1; moves.push((i << 8) | j); q.push(j); continue; }
          if (rev[j] === 0 || sideOf(tj) === side) continue;
          const cell = types[j];
          if (cell.type === 'camp') continue;
          if (!hqCap && cell.type === 'hq') continue;
          if (kindOf(tj) === 12 && !flagOK) continue;
          seen[j] = 1;
          moves.push((i << 8) | j); // 占格终止
        }
      }
    } else {
      const rs = rays[i];
      for (let r = 0; r < rs.length; r++) {
        const ray = rs[r];
        for (let q = 0; q < ray.length; q++) {
          const j = ray[q];
          const tj = cells[j];
          if (tj === 0) { moves.push((i << 8) | j); continue; }
          if (rev[j] === 1 && sideOf(tj) !== side) {
            const cell = types[j];
            if (cell.type !== 'camp' && (hqCap || cell.type !== 'hq') &&
              !(kindOf(tj) === 12 && !flagOK)) moves.push((i << 8) | j);
          }
          break; // 射线遇占格终止
        }
      }
    }
  }
  return { flips: flips, moves: moves };
}

/* 执行动作（原地修改 cells/rev；dm 同步维护已亡地雷数） */
function applyAction(cells, rev, act, sw, side, dm) {
  if (act & 0x10000) {
    const cell = act & 255;
    rev[cell] = 1;
    return { flip: cell, win: false };
  }
  const from = act >> 8, to = act & 255;
  const ac = cells[from], dc = cells[to];
  rev[from] = 0;
  rev[to] = 1;
  if (dc === 0) {
    cells[from] = 0; cells[to] = ac;
    return { from: from, to: to, ac: ac, dc: 0, win: false };
  }
  const dk = kindOf(dc), ak = kindOf(ac);
  const eng = !!(flipEngineerMask(cells, side) & (1 << (ak - 1)));
  const r = resolveBattle(ak, dk, sw, eng);
  const u = { from: from, to: to, ac: ac, dc: dc, win: false, mine: -1 };
  if (r.defDies && dk === 11) { u.mine = sideOf(dc); if (dm) dm[u.mine]++; }
  if (r.flag) {
    u.win = true;
    cells[from] = 0; cells[to] = r.atkDies ? 0 : ac;
    return u;
  }
  if (r.atkDies && r.defDies) { cells[from] = 0; cells[to] = 0; }
  else if (r.atkDies) { cells[from] = 0; }
  else if (r.defDies) { cells[from] = 0; cells[to] = ac; }
  else { cells[from] = 0; cells[to] = ac; }
  return u;
}
function undoAction(cells, rev, u, dm) {
  if (u.flip !== undefined) { rev[u.flip] = 0; return; }
  if (u.mine >= 0 && dm) dm[u.mine]--;
  rev[u.from] = 1;
  rev[u.to] = u.dc !== 0 ? 1 : 0;
  cells[u.from] = u.ac; cells[u.to] = u.dc;
}

/* ---------- 评估（全信息世界，side 视角） ---------- */
const _flagPos = [-1, -1];
const _mineL = [[], []], _engL = [[], []], _engGB = [[], []], _movL = [[], []], _regPot = [[], []];
for (let s = 0; s < 2; s++) {
  _regPot[s] = [];
  for (let k = 0; k < 9; k++) _regPot[s].push([]);
}
const _isCamp = new Uint8Array(60);
function initFlipGeom(board) {
  const N = board.N;
  for (let i = 0; i < N; i++) _isCamp[i] = board.cells[i].type === 'camp' ? 1 : 0;
}
function attackPotFlip(a, b, ctx) {
  const fb = _flagPos[b];
  if (fb < 0) return 0;
  const D = ctx.D, N = ctx.N;
  let sc = 0;
  const mines = _mineL[b];
  if (mines.length > 0) {
    const ep = _engL[a], eg = _engGB[a];
    for (let q = 0; q < ep.length; q++) {
      const p = ep[q], isGB = eg[q];
      let dm = 32000;
      for (let m = 0; m < mines.length; m++) { const d = D[p * N + mines[m]]; if (d < dm) dm = d; }
      if (dm <= EV.wDigReach) {
        sc += (EV.wDigReach - dm) * (isGB ? EV.wDigGB : EV.wDigOther);
        if (dm <= 1) sc += EV.wDigClose;
      }
    }
  } else {
    const ep = _engL[a], eg = _engGB[a];
    for (let q = 0; q < ep.length; q++) {
      const df = D[ep[q] * N + fb], isGB = eg[q];
      if (df <= 1) sc += EV.wFlag * (isGB ? 1 : 0.72);
      else if (df === 2) sc += EV.wFlagNear * (isGB ? 1 : 0.65);
      else if (df === 3) sc += EV.wFlagMid * (isGB ? 1 : 0.65);
      else if (df <= EV.wFlagReach) sc += (EV.wFlagReach - df) * (isGB ? EV.wFlagFarGB : EV.wFlagFarOther);
    }
    const ml = _movL[a];
    for (let q = 0; q < ml.length; q++) {
      const df = D[ml[q] * N + fb];
      if (df <= EV.wPushReach) sc += (EV.wPushReach - df) * EV.wPush;
    }
  }
  return sc;
}
function evalFlip(cells, side, ctx) {
  for (let s = 0; s < 2; s++) {
    _flagPos[s] = -1; _mineL[s].length = 0; _engL[s].length = 0; _engGB[s].length = 0; _movL[s].length = 0;
    for (let k = 0; k < 9; k++) _regPot[s][k].length = 0;
    _evalMat[s] = 0; _evalCamp[s] = 0; _evalGB[s] = 0;
  }
  const N = ctx.N;
  for (let i = 0; i < N; i++) {
    const c = cells[i];
    if (!c) continue;
    const s = sideOf(c), k = kindOf(c);
    _evalMat[s] += V[k];
    if (k === 12) { _flagPos[s] = i; continue; }
    if (k === 11) { _mineL[s].push(i); continue; }
    if (k === 9) _evalGB[s]++;
    else if (k < 9) _regPot[s][k - 1].push(i);
    if (_isCamp[i]) _evalCamp[s]++;
    _movL[s].push(i);
  }
  for (let s = 0; s < 2; s++) {
    if (_evalGB[s] > 0) {
      const ml = _movL[s];
      for (let q = 0; q < ml.length; q++) {
        const i = ml[q];
        if (kindOf(cells[i]) === 9) { _engL[s].push(i); _engGB[s].push(true); }
      }
    } else {
      for (let k = 8; k >= 1; k--) {
        const arr = _regPot[s][k - 1];
        if (arr.length) {
          for (let q = 0; q < arr.length; q++) { _engL[s].push(arr[q]); _engGB[s].push(false); }
          break;
        }
      }
    }
  }
  const e = 1 - side;
  const baseS = _evalMat[side] + _evalCamp[side] * EV.wCamp;
  const baseE = _evalMat[e] + _evalCamp[e] * EV.wCamp;
  const offS = attackPotFlip(side, e, ctx), offE = attackPotFlip(e, side, ctx);
  return baseS - baseE + EV.wOff * (offS - offE);
}
const _evalMat = [0, 0], _evalCamp = [0, 0], _evalGB = [0, 0];

/* ---------- 搜索 ---------- */
/* 吃子/走位排序分（根节点与内部节点共用同一口径） */
function moveScoreFlip(cells, mv, engMask, ctx) {
  const from = mv >> 8, to = mv & 255;
  const dc = cells[to];
  if (dc === 0) return 40 + (ctx.cellType[to] === 'camp' ? 26 : 0) + ctx.cellPos[to] * 0.5;
  const dk = kindOf(dc), ak = kindOf(cells[from]);
  const akV = V[ak], dkV = V[dk];
  if (dk === 12) return 1e6;
  if (ak === 10) return dk === 11 ? 2700 : 3600 + dkV * 8 - akV * 2;
  if (dk === 10) return 900 - akV * 4;
  if (dk === 11) return (ak === 9 || (engMask & (1 << (ak - 1)))) ? 7500 : -3000 - akV * 4;
  const ar = G.KIND_RANK[ak], dr = G.KIND_RANK[dk];
  if (ar > dr) return 3000 + dkV * 10 - akV;
  if (ar < dr) return -1500 - akV * 6;
  return 500 + dkV * 6 - akV * 6;
}

function searchFlip(cells, rev, side, depth, alpha, beta, ply, ctx) {
  ctx.nodes++;
  if ((ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) ctx.aborted = true;
  if (ctx.aborted) return 0;
  if (depth <= 0) return evalFlip(cells, side, ctx);
  const acts = genActions(ctx.an, rev, cells, side, ctx.dm, ctx.sw);
  const moves = acts.moves, flips = acts.flips;
  if (!moves.length && !flips.length) return -(MATE - ply);
  // 合并排序项
  const ord = ctx.ordBuf;
  ord.length = 0;
  const engMask = moves.length ? flipEngineerMask(cells, side) : 0;
  for (let i = 0; i < moves.length; i++) {
    const mv = moves[i];
    ord.push({ a: mv, s: moveScoreFlip(cells, mv, engMask, ctx) });
  }
  for (let i = 0; i < flips.length; i++) {
    const a = flips[i], cell = a & 255;
    const c = cells[cell];
    let s = ctx.pubFlipPos[cell];
    if (c) s += (sideOf(c) === side ? 1 : 0.4) * V[kindOf(c)] * 0.10;
    ord.push({ a: a, s: s });
  }
  const n = ord.length;
  if (n <= 90) {
    for (let i = 1; i < n; i++) {
      const it = ord[i]; let j = i - 1;
      while (j >= 0 && ord[j].s < it.s) { ord[j + 1] = ord[j]; j--; }
      ord[j + 1] = it;
    }
  } else {
    ord.sort((x, y) => y.s - x.s);
  }
  let best = -Infinity;
  for (let i = 0; i < n; i++) {
    const a = ord[i].a;
    const u = applyAction(cells, rev, a, ctx.sw, side, ctx.dm);
    let val;
    if (u.win) val = MATE - ply;
    else val = -searchFlip(cells, rev, 1 - side, depth - 1, -beta, -alpha, ply + 1, ctx);
    undoAction(cells, rev, u, ctx.dm);
    if (ctx.aborted) return 0;
    if (val > best) best = val;
    if (val > alpha) alpha = val;
    if (alpha >= beta) break;
  }
  return best;
}

/* 单世界根动作值：每个根动作全窗口独立搜索 */
function evalRootWorld(worldCells, rev0, side, actions, depth, ctx) {
  const n = actions.length;
  const out = new Float64Array(n);
  const cells = worldCells.slice();
  const rev = rev0.slice();
  for (let i = 0; i < n; i++) {
    const a = actions[i];
    const u = applyAction(cells, rev, a, ctx.sw, side, ctx.dm);
    let val;
    if (u.win) val = MATE;
    else val = -searchFlip(cells, rev, 1 - side, depth - 1, -Infinity, Infinity, 1, ctx);
    undoAction(cells, rev, u, ctx.dm);
    if (ctx.aborted) return null;
    out[i] = val;
  }
  return out;
}

/* 残局（全明）根 alpha-beta：单世界，返回最佳动作 */
function rootBestExact(cells0, rev0, side, actions, depth, ctx) {
  const cells = cells0.slice(), rev = rev0.slice();
  const sw = ctx.sw;
  const moves = [], flips = [];
  for (let i = 0; i < actions.length; i++) { if (actions[i] & 0x10000) flips.push(actions[i]); else moves.push(actions[i]); }
  const scored = [];
  const engMask = moves.length ? flipEngineerMask(cells, side) : 0;
  for (let i = 0; i < moves.length; i++) {
    const mv = moves[i];
    scored.push({ a: mv, s: moveScoreFlip(cells, mv, engMask, ctx) });
  }
  for (let i = 0; i < flips.length; i++) scored.push({ a: flips[i], s: ctx.pubFlipPos[flips[i] & 255] });
  scored.sort((x, y) => y.s - x.s);
  let alpha = -Infinity, bestA = scored.length ? scored[0].a : 0;
  for (let i = 0; i < scored.length; i++) {
    const a = scored[i].a;
    const u = applyAction(cells, rev, a, sw, side, ctx.dm);
    let val;
    if (u.win) val = MATE;
    else val = -searchFlip(cells, rev, 1 - side, depth - 1, -Infinity, -alpha, 1, ctx);
    undoAction(cells, rev, u, ctx.dm);
    if (ctx.aborted) return null;
    if (val > alpha) { alpha = val; bestA = a; }
  }
  return { a: bestA, val: alpha };
}

/* ---------- 世界采样（未翻子池随机铺入暗子格） ---------- */
function sampleWorlds(an, rng, K) {
  const out = [];
  const pool = [];
  for (let s = 0; s < 2; s++) for (let k = 1; k <= 12; k++) for (let t = 0; t < an.rem[s][k]; t++) pool.push(s * 12 + k);
  const dc = an.darkCells;
  for (let w = 0; w < K; w++) {
    for (let i = pool.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const x = pool[i]; pool[i] = pool[j]; pool[j] = x; }
    const cells = an.pubCells.slice();
    for (let i = 0; i < dc.length; i++) cells[dc[i]] = pool[i];
    out.push(cells);
  }
  return out;
}

/* ---------- 首翻（定色前）位置启发 ---------- */
function chooseFirstFlip(game, an) {
  const board = an.board, cells = board.cells;
  let bestCell = -1, bestScore = -1e9;
  for (let i = 0; i < an.N; i++) {
    if (an.occ[i] < 0) continue;
    const c = cells[i];
    const rowMid = c.owner === 0 ? c.row : (c.owner === 1 ? 12 - c.row : c.row);
    let s = 10;
    if (rowMid >= 4 && rowMid <= 8) s += 18;
    if (rowMid <= 3 || rowMid >= 10) s -= 15;
    let nearCamp = false, nearRail = false;
    for (const e of board.adj[i]) {
      if (cells[e.to].type === 'camp') nearCamp = true;
      if (e.kind === 'rail') nearRail = true;
    }
    if (nearCamp) s += 20;
    if (nearRail) s += 12;
    s += (i % 7) * 0.01;
    if (s > bestScore) { bestScore = s; bestCell = i; }
  }
  if (bestCell < 0) return null;
  return { type: 'flip', pieceId: an.idAt[bestCell], cell: board.cellIds[bestCell] };
}

function actToHost(an, a) {
  const board = an.board;
  if (a & 0x10000) {
    const cell = a & 255;
    return { type: 'flip', pieceId: an.idAt[cell], cell: board.cellIds[cell] };
  }
  const from = a >> 8, to = a & 255;
  const isAtk = an.rev[to] ? an.pubCells[to] !== 0 : false;
  return {
    type: isAtk ? 'attack' : 'move',
    pieceId: an.idAt[from],
    from: board.cellIds[from],
    to: board.cellIds[to],
    capture: isAtk
  };
}

/* ---------- 主决策 ---------- */
function chooseFlipAction(game, opts) {
  opts = opts || {};
  if (!game || game.phase === 'over' || game.result) return null;
  const rng = opts.rng || Math.random;
  const t0 = Date.now();
  const budget = opts.budgetMs || 180;
  const deadline = t0 + Math.max(40, budget - 10);
  const an = analyze(game);
  initFlipGeom(an.board);
  const board = an.board, N = an.N;
  if (!an.colorAssigned) return chooseFirstFlip(game, an);
  const side = an.turn;
  const sw = Object.assign({}, FLIP_SW, an.sw || {});
  const pubFlipPos = new Float32Array(N), cellPos = new Float32Array(N);
  const cellType = new Array(N);
  for (let i = 0; i < N; i++) {
    const c = board.cells[i];
    cellType[i] = c.type;
    const rowMid = c.owner === 0 ? c.row : (c.owner === 1 ? 12 - c.row : c.row);
    let s = 0;
    if (rowMid >= 4 && rowMid <= 8) s += 14;
    if (rowMid <= 3 || rowMid >= 10) s -= 10;
    let nearCamp = false, nearRail = false;
    for (const e of board.adj[i]) {
      if (board.cells[e.to].type === 'camp') nearCamp = true;
      if (e.kind === 'rail') nearRail = true;
    }
    if (nearCamp) s += 16;
    if (nearRail) s += 10;
    pubFlipPos[i] = s; cellPos[i] = s;
  }
  const dm = [an.deadMines[0], an.deadMines[1]];
  const acts = genActions(an, an.rev, an.pubCells, side, dm, sw);
  const actions = acts.moves.concat(acts.flips);
  if (!actions.length) return null;

  const ctx = {
    an: an, sw: sw, N: N, D: G.DIST, deadline: deadline, nodes: 0, aborted: false,
    dm: dm, pubFlipPos: pubFlipPos, cellType: cellType, cellPos: cellPos,
    ordBuf: []
  };
  const darkN = an.darkCells.length;

  /* ---- 残局（无暗子）：全明精确迭代加深 ---- */
  if (darkN === 0) {
    let best = null;
    const maxD = opts.maxDepth || 10;
    for (const d of [2, 4, 6, 8, 10, 12]) {
      if (d > maxD) break;
      if (Date.now() > deadline - 15 && best) break;
      ctx.aborted = false;
      let r = null;
      try { r = rootBestExact(an.pubCells, an.rev, side, actions, d, ctx); } catch (e) { r = null; }
      if (r) best = r;
      if (ctx.aborted || Date.now() > deadline - 10) break;
    }
    return actToHost(an, best ? best.a : actions[0]);
  }

  /* ---- 含暗子：多世界确定化搜索 ---- */
  const W = Math.max(1, opts.worlds || (darkN > 34 ? 6 : darkN > 18 ? 5 : 4));
  const worlds = sampleWorlds(an, rng, W);
  const revealedN = 50 - darkN;
  const baseDepth = opts.depth || (revealedN < 12 ? 2 : revealedN < 28 ? 3 : 4);
  const ROOT_CAP = opts.rootCap || (revealedN < 12 ? 12 : 14);

  let cur = actions;
  if (actions.length > ROOT_CAP) {
    const wPre = worlds.slice(0, Math.min(W, 2));
    const scored = [];
    for (let i = 0; i < actions.length; i++) {
      const a = actions[i];
      let sum = 0, cnt = 0;
      for (const w of wPre) {
        const cells = w.slice(), rv = an.rev.slice(), dmc = [dm[0], dm[1]];
        const u = applyAction(cells, rv, a, sw, side, dmc);
        let v;
        if (u.win) v = MATE;
        else v = -evalFlip(cells, 1 - side, ctx);
        undoAction(cells, rv, u, dmc);
        sum += v; cnt++;
      }
      scored.push({ a: a, s: sum / Math.max(1, cnt) });
    }
    scored.sort((x, y) => y.s - x.s);
    cur = scored.slice(0, ROOT_CAP).map(x => x.a);
  }

  let bestAct = cur[0], bestScore = -Infinity, bestDepth = 0;
  const triedIdx = [];
  for (let depth = 2; depth <= baseDepth; depth++) {
    if (Date.now() > deadline - 12 && bestDepth > 0) break;
    const nC = cur.length;
    const sum = new Float64Array(nC);
    let cnt = 0;
    for (let wi = 0; wi < worlds.length; wi++) {
      if (wi > 0 && Date.now() > deadline - 4) break;
      ctx.aborted = false;
      let vals = null;
      try { vals = evalRootWorld(worlds[wi], an.rev, side, cur, depth, ctx); } catch (e) { vals = null; }
      if (!vals) break;
      cnt++;
      for (let j = 0; j < nC; j++) sum[j] += vals[j];
      if (Date.now() > deadline) break;
    }
    if (cnt === 0) break;
    let bi = 0, bs = -Infinity;
    for (let j = 0; j < nC; j++) { const sc = sum[j] / cnt; if (sc > bs) { bs = sc; bi = j; } }
    bestAct = cur[bi]; bestScore = bs; bestDepth = depth;
    triedIdx.push(cnt);
    if (cnt < Math.ceil(worlds.length * 0.5)) break;
    // 缩小候选用于更深一层
    if (depth < baseDepth && nC > 4) {
      const order = [];
      for (let j = 0; j < nC; j++) order.push(j);
      order.sort((x, y) => (sum[y] - sum[x]) || (x - y));
      const keep = depth + 1 >= baseDepth - 1 ? 3 : 4;
      cur = order.slice(0, Math.min(keep, nC)).map(j => cur[j]);
    }
    if (Date.now() > deadline - 8) break;
  }
  return actToHost(an, bestAct);
}

module.exports = {
  chooseFlipAction, chooseFirstFlip, genActions, applyAction, undoAction, evalFlip, analyze,
  resolveBattle, FLIP_SW
};

};
try {
  var _xh = { version: "2.0.0" };
  _xh["DarkAgent"] = _req("", "ai/agent.js")["DarkAgent"];
  _xh["FourAgent"] = _req("", "ai/agent4.js")["FourAgent"];
  _xh["chooseFlipAction"] = _req("", "ai/flip.js")["chooseFlipAction"];
  var _flip = _req("", "ai/flip.js");
  _xh["chooseFirstFlip"] = _flip["chooseFirstFlip"];
  _xh["analyze"] = _flip["analyze"];
  _xh["genActions"] = _flip["genActions"];
  _xh["applyAction"] = _flip["applyAction"];
  _xh["undoAction"] = _flip["undoAction"];
  _xh["evalFlip"] = _flip["evalFlip"];
  _xh["resolveBattle"] = _flip["resolveBattle"];
  _xh["FLIP_SW"] = _flip["FLIP_SW"];
  global.JQ = global.JQ || {};
  global.JQ.Xinghuo = _xh;
} catch (e) { console.error("[xinghuo] bundle init failed:", e); }
})(typeof window !== 'undefined' ? window : globalThis);


/* ===== engine/liaoyuan/liaoyuan-bundle.js ===== */
/* 燎原引擎浏览器 bundle（同步 choose） */
(function (global) {
var process = { env: {} };
/* ============================================================
 * 燎原军棋引擎 · 决策大脑 v2 —— 通用军棋引擎（单一 negamax 框架）
 *
 * 设计原则：
 *  1. 规则边界：走法/结算/布阵/胜负全部委托烽火 Rules/Game；本文件只选步。
 *  2. 信息边界：只读 Game.observe(seat) 投影，暗子靠确定化，绝不触真值。
 *  3. 视角统一：evaluate / negamax / quiesce 一律返回"当前行棋方"视角分，
 *     父节点取负 —— 全流程一个框架，无 rootSide 特判。
 *  4. 轮转统一：nextSide() 一处处理两人与四国（跳过已出局方）。
 *  5. 可逆执行：applyMove / unapplyMove 完整互逆（含 noCapture、hasMoved）。
 *  6. 反僵持：noCapture 随模拟走子推进，评估内放大前压，避免空转判和。
 *
 * 统一入口：choose(game, seat, opts) -> {from,to} 或 flip action
 * ============================================================ */
'use strict';

let C = null, Rules = null;
function init(core) { C = core.C; Rules = core.Rules; }

/* ---------- 成长层：神经网络评估修正 ----------
 * learner 由 liaoyuan-train.cjs 注入。未注入时 forward 不参与，行为与基线完全一致。
 * 特征向量在 evaluate 内与基线评估共用一次遍历计算，额外开销很小。 */
let learner = null, nnScale = 60, learnerForward = null;
const LEARN_OFF = process.env.ME_LEARN === '0'; // 底线5：可一键关闭成长层
function setLearner(net, scale, forwardFn) {
  learner = LEARN_OFF ? null : (net || null);
  if (scale != null) nnScale = scale;
  if (forwardFn) learnerForward = forwardFn;
}
function getLearner() { return learner; }
function forward(x) { return learnerForward ? learnerForward(learner, x) : 0; }

const MATE = 100000;
/* 搜索策略开关：仅用于离线 A/B 调试，默认全开 */
const CFG = {
  keepTT: process.env.ME_KEEP_TT !== '0',
  pvs: process.env.ME_PVS !== '0',
  draw: process.env.ME_DRAW !== '0',
  cohesion: process.env.ME_COHESION === '1',
  flagDefense: process.env.ME_FLAGDEF === '1',
  fullThreat: process.env.ME_FULLTHREAT === '1'
};

/* Zobrist 哈希：每个 (格, 方, 兵种) 一个 32 位随机键，局面 = 异或。
 * 用于置换表，避免每节点拼接 60 格字符串的高开销。 */
let ZOB = null;
function initZobrist() {
  if (ZOB) return;
  const seed = mulberry32(0x5A0B17);
  const u32 = () => Math.floor(seed() * 4294967296) >>> 0;
  ZOB = { cell: [], turn: u32() };
  for (let i = 0; i < 129; i++) {
    const row = {};
    for (let s = 0; s < 4; s++) {
      row[s] = {};
      C.PIECE_ORDER.forEach(k => { row[s][k] = u32(); });
    }
    ZOB.cell[i] = row;
  }
}
function hashOf(st, side) {
  let h = 0;
  for (let i = 0; i < st.occ.length; i++) {
    const p = st.occ[i];
    if (p) h = (h ^ ZOB.cell[i][p.side][p.kind]) >>> 0;
  }
  if (side === 1) h = (h ^ ZOB.turn) >>> 0;
  return h;
}

function mulberry32(a) {
  a = a >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- 观察视图 -> 可搜索状态 ---------- */
function fallbackKindFor(id, memory) {
  const rb = memory && memory[id];
  if (rb) {
    let best = null, bestRank = 1e9;
    C.PIECE_ORDER.forEach(k => {
      const m = C.PIECE_MAP[k];
      if (!m || m.rank < 0) return;
      if (m.rank < (rb.minRank || 0)) return;
      if (m.rank > (rb.maxRank == null ? 99 : rb.maxRank)) return;
      if (m.rank < bestRank) { best = k; bestRank = m.rank; }
    });
    if (best) return best;
  }
  return 'paizhang';
}
function makeSynth(obs, board, assign, memory) {
  const occ = new Array(board.N).fill(null);
  const pieces = [], pieceById = {};
  const publicFlagCells = obs.flagCells || {};
  obs.pieces.forEach(x => {
    if (!x.alive) return;
    let kind = x.kind || (assign && assign[x.side] && assign[x.side].assign[x.id]);
    if (!kind) {
      if (publicFlagCells[x.side] === x.cell) kind = 'junqi';
      else kind = fallbackKindFor(x.id, memory);
    }
    const p = { id: x.id, side: x.side, kind: kind, cell: x.cell, alive: true, hasMoved: !!x.hasMoved };
    pieces.push(p); pieceById[p.id] = p;
    occ[board.idx[x.cell]] = p;
  });
  return {
    board, occ, pieces, pieceById, sw: obs.sw,
    mineCounts: obs.mineCounts || null, flagCells: obs.flagCells || {},
    is4p: !!obs.is4p, fourMode: obs.fourMode || null,
    noCapture: obs.noCapture || 0
  };
}

function isAlly(st, a, b) {
  return a === b || !!(st.is4p && st.fourMode !== 'chaos' && (a + 2) % 4 === b);
}

/* 下一行棋方：两人取反；四国按 0->3->2->1 跳过出局方 */
function nextSide(st, side) {
  if (!st.is4p) return 1 - side;
  const order = [0, 3, 2, 1], k = order.indexOf(side);
  for (let i = 1; i <= 4; i++) {
    const ns = order[(k + i) % 4];
    if (st.pieces.some(p => p.alive && p.side === ns)) return ns;
  }
  return side;
}

/* ---------- 走法 ---------- */
function genMoves(st, side) {
  const out = [];
  for (const p of st.pieces) {
    if (!p.alive || p.side !== side || p.kind === 'dilei' || p.kind === 'junqi') continue;
    if (st.board.cells[st.board.idx[p.cell]].type === C.CELL.HQ) continue;
    let ms;
    try { ms = Rules.legalTargets(st, p.id); } catch (_) { continue; }
    for (const m of ms) out.push(m);
  }
  return out;
}

/* 可逆执行：outcome ∈ move|win|lose|mutual|flag */
function applyMove(st, mv) {
  const fi = st.board.idx[mv.from], ti = st.board.idx[mv.to];
  const p = st.occ[fi];
  if (!p) return null;
  const def = st.occ[ti] || null;
  const atk = def && !isAlly(st, p.side, def.side) ? def : null;
  let outcome = 'move', battle = null;
  if (atk) {
    battle = Rules.resolveBattle(p.kind, atk.kind, st.board.cells[ti].type, st.sw, Rules.hasEngineerRole(st, p));
    outcome = battle.flagCaptured ? 'flag' : battle.attackerDies && battle.defenderDies ? 'mutual'
      : battle.attackerDies ? 'lose' : 'win';
  }
  const undo = {
    p, from: mv.from, to: mv.to, def: atk, outcome, eliminated: null,
    oldNoCapture: st.noCapture, oldHasMoved: p.hasMoved
  };
  if (outcome === 'win' || outcome === 'flag') {
    st.occ[fi] = null; st.occ[ti] = p; p.cell = mv.to; p.hasMoved = true;
    if (atk) { atk.alive = false; atk.cell = null; }
    if (outcome === 'flag') {
      // 扛旗即该方覆没：其余棋子全部出局（四国尤其关键）
      const dead = [];
      for (const q of st.pieces) {
        if (!q.alive || q.side !== atk.side || q === atk) continue;
        dead.push({ p: q, cell: q.cell });
        q.alive = false; q.cell = null;
        st.occ[st.board.idx[dead[dead.length - 1].cell]] = null;
      }
      undo.eliminated = dead;
    }
  } else if (outcome === 'mutual') {
    st.occ[fi] = null; st.occ[ti] = null; p.alive = false; p.cell = null;
    if (atk) { atk.alive = false; atk.cell = null; }
  } else if (outcome === 'lose') {
    st.occ[fi] = null; p.alive = false; p.cell = null;
  } else {
    st.occ[fi] = null; st.occ[ti] = p; p.cell = mv.to; p.hasMoved = true;
  }
  st.noCapture = outcome === 'move' ? (st.noCapture || 0) + 1 : 0;
  return { outcome, undo, battle };
}

function unapplyMove(st, u) {
  const p = u.p;
  p.cell = u.from; p.alive = true; p.hasMoved = u.oldHasMoved;
  st.occ[st.board.idx[u.from]] = p;
  if (u.def) { u.def.alive = true; u.def.cell = u.to; st.occ[st.board.idx[u.to]] = u.def; }
  else st.occ[st.board.idx[u.to]] = null;
  if (u.eliminated) for (const d of u.eliminated) { d.p.alive = true; d.p.cell = d.cell; st.occ[st.board.idx[d.cell]] = d.p; }
  st.noCapture = u.oldNoCapture;
}

/* 扛旗收益：两人局直接胜；四国灭一家是大优，只剩一家才是全局胜 */
function flagScore(st, side, ply) {
  if (!st.is4p) return MATE - ply;
  const alive = new Set();
  for (const p of st.pieces) if (p.alive) alive.add(p.side);
  return alive.size <= 1 ? MATE - ply : 2500 - ply;
}

/* ---------- 距离场（BFS，铁路同权，一次每根） ---------- */
function buildDist(board) {
  const d = Object.create(null);
  board.cellIds.forEach(id => {
    const arr = new Int16Array(board.N).fill(9999);
    const si = board.idx[id]; arr[si] = 0;
    const q = [si];
    for (let h = 0; h < q.length; h++) {
      const cur = q[h];
      for (const e of board.adj[cur]) {
        if (arr[cur] + 1 < arr[e.to]) { arr[e.to] = arr[cur] + 1; q.push(e.to); }
      }
    }
    d[id] = arr;
  });
  return d;
}

/* 评估权重（集中管理，避免散落的魔法数） */
const W = {
  advance: 1.1, advanceCarrier: 3.0,
  mineDuty: 3.2, bombToMine: 2.2,
  mineGuard: 0.8, campSafe: 7, hqFreeze: 16,
  threat: 0.10, opportunity: 0.055,
  mobility: 1.1, mobilePiece: 3.5,
  cohesion: 1.2, flagDefense: 0.8,
  mineCleared: 55, stall: 0.018
};

/* 两跳邻域缓存：威胁判断只看近邻，避免每节点 O(n²) 遍历 */
const NEAR2 = new WeakMap();
function nearCells(board, ci) {
  let table = NEAR2.get(board);
  if (!table) {
    table = [];
    for (let i = 0; i < board.N; i++) {
      const set = new Set();
      for (const e of board.adj[i]) {
        set.add(e.to);
        for (const e2 of board.adj[e.to]) set.add(e2.to);
      }
      table.push(Array.from(set));
    }
    NEAR2.set(board, table);
  }
  return table[ci];
}

/* 工兵职能：原生工兵在则工兵；否则最小常规子继承 */
function engRoleOf(st, side) {
  if (st.pieces.some(p => p.alive && p.side === side && p.kind === 'gongbing')) return 'gongbing';
  return Rules.engineerInheritorKind ? Rules.engineerInheritorKind(st, side) : null;
}

/* 能否吃掉目标（用于威胁/机会评估，不替代规则裁判） */
function canKill(st, atk, def, engRole, mineNeed, foeMines) {
  const cell = st.board.cells[st.board.idx[def.cell]];
  if (cell.type === C.CELL.CAMP) return false;
  if (atk.kind === 'zhadan') return def.kind !== 'junqi' || !!st.sw.bombCanKillFlag;
  if (def.kind === 'zhadan') return true;
  if (def.kind === 'dilei') return atk.kind === 'gongbing' || engRole[atk.side] === atk.kind;
  if (def.kind === 'junqi') {
    if (mineNeed && foeMines > 0) return false;
    return atk.kind === 'gongbing' || engRole[atk.side] === atk.kind || !st.sw.onlyGongbingCarryFlag;
  }
  const a = C.PIECE_MAP[atk.kind], d = C.PIECE_MAP[def.kind];
  return !!(a && d && a.rank > d.rank);
}

/* ---------- 评估：严格反对称（negamax 的前提）----------
 * evaluate(st,A) === -evaluate(st,B)。
 * 先算参考阵营视角分，再与对手阵营视角分相减。
 * 评估围绕三条胜利路径：排雷→扛旗、吃光机动子致对方 stuck、避免无吃子和棋。 */
function evaluate(st, side, dist, outFeatures) {
  const nSide = st.is4p ? 4 : 2;
  const board = st.board, idx = board.idx, S = C.EVAL_SCORE;
  const mineNeed = !!st.sw.flagNeedMinesCleared;
  const chaos = st.is4p && st.fourMode === 'chaos';
  const advanceW = chaos ? 0.25 : Number(process.env.ME_ADVANCE || 1);
  const threatW = chaos ? 0.28 : Number(process.env.ME_THREAT || W.threat);
  const campW = chaos ? 22 : W.campSafe;
  const cohesionW = chaos ? 1.2 : (CFG.cohesion ? W.cohesion : 0);
  const flagDefenseW = chaos ? 0.8 : (CFG.flagDefense ? W.flagDefense : 0);
  const stall = 1 + Math.min(st.noCapture || 0, 80) * W.stall;

  const engRole = new Array(nSide).fill(null);
  for (let s = 0; s < nSide; s++) engRole[s] = engRoleOf(st, s);

  const flags = Array.from({ length: nSide }, () => []);
  const mines = Array.from({ length: nSide }, () => []);
  const hqs = Array.from({ length: nSide }, () => []);
  for (const p of st.pieces) {
    if (!p.alive) continue;
    if (p.kind === 'junqi') flags[p.side].push(p.cell);
    else if (p.kind === 'dilei') mines[p.side].push(p.cell);
  }
  board.cells.forEach(c => { if (c.type === C.CELL.HQ && c.owner >= 0 && c.owner < nSide) hqs[c.owner].push(c.id); });

  function campScore(ref, featOut) {
    const friendSides = [], foeSides = [];
    for (let t = 0; t < nSide; t++) (isAlly(st, ref, t) ? friendSides : foeSides).push(t);
    let foeMines = 0;
    for (const t of foeSides) foeMines += mines[t].length;
    const goalsOf = t => (flags[t].length ? flags[t] : hqs[t]);
    let myMobile = 0, foeMobile = 0;
    const matBySide = new Array(nSide).fill(0);
    for (const p of st.pieces) {
      if (!p.alive) continue;
      matBySide[p.side] += S[p.kind] || 0;
      if (p.kind === 'dilei' || p.kind === 'junqi') continue;
      if (board.cells[idx[p.cell]].type === C.CELL.HQ) continue;
      if (isAlly(st, ref, p.side)) myMobile++; else foeMobile++;
    }
    let weakest = -1, weakestMat = Infinity;
    for (const t of foeSides) if (matBySide[t] < weakestMat) { weakestMat = matBySide[t]; weakest = t; }
    let s = 0;
    // 成长特征：与基线共用一次遍历，按 ref 视角累积，符号与基线一致 → 反对称
    const feat = featOut || (learner ? new Float64Array(12) : null);
    const add = (i, w) => { if (feat) feat[i] += w; };
    for (const p of st.pieces) {
      if (!p.alive) continue;
      const friend = isAlly(st, ref, p.side);
      const sign = friend ? 1 : -1;
      const ci = idx[p.cell], cell = board.cells[ci];
      let v = S[p.kind] || 0;
      add(0, sign * (S[p.kind] || 0) / 250);           // 材料
      if (p.kind === 'dilei') {
        let dg = 9999;
        for (const g of goalsOf(p.side)) dg = Math.min(dg, dist[g][ci]);
        if (dg < 9999) v += (6 - Math.min(dg, 6)) * W.mineGuard;
        add(4, sign * (dg < 9999 ? (6 - Math.min(dg, 6)) / 6 : 0)); // 雷守卫
        s += sign * v;
        continue;
      }
      if (p.kind === 'junqi') { s += sign * v; continue; }
      const carrier = engRole[p.side] === p.kind;
      let dg = 9999;
      for (const t of foeSides) for (const g of goalsOf(t)) dg = Math.min(dg, dist[g][ci]);
      if (dg < 9999) {
        const adv = carrier && (!mineNeed || foeMines === 0) ? W.advanceCarrier : W.advance;
        v += Math.max(0, 18 - Math.min(dg, 18)) * adv * advanceW * stall;
        add(1, sign * (Math.max(0, 18 - Math.min(dg, 18)) / 18)); // 前压
      }
      if (mineNeed && foeMines > 0 && (carrier || p.kind === 'zhadan')) {
        let dm = 9999;
        for (const t of foeSides) for (const m of mines[t]) dm = Math.min(dm, dist[m][ci]);
        if (dm < 9999) {
          v += Math.max(0, 12 - Math.min(dm, 12)) * (carrier ? W.mineDuty : W.bombToMine);
          add(5, sign * (Math.max(0, 12 - Math.min(dm, 12)) / 12)); // 趋雷/挖雷
        }
      }
      const threatLoop = CFG.fullThreat
        ? st.pieces.filter(q => q.alive && !isAlly(st, p.side, q.side))
        : nearCells(board, ci).map(ni => st.occ[ni]).filter(q => q && !isAlly(st, p.side, q.side));
      for (const q of threatLoop) {
        const d = dist[q.cell][ci];
        if (d > 2) continue;
        const w = 1 / (d + 1);
        const focus = chaos && p.side === weakest;
        const thScale = chaos ? (focus ? 0.5 : 1) : 1;
        const opScale = chaos ? (focus ? 1.8 : 1) : 1;
        if (canKill(st, q, p, engRole, mineNeed, foeMines)) {
          v -= threatW * thScale * (S[p.kind] || 0) * w;
          add(2, sign * -(S[p.kind] || 0) / 250 * w); // 受威胁
        }
        if (canKill(st, p, q, engRole, mineNeed, foeMines)) {
          v += W.opportunity * opScale * (S[q.kind] || 0) * w;
          add(3, sign * (S[q.kind] || 0) / 250 * w); // 吃子机会
        }
      }
      add(6, sign * (cell.type === C.CELL.CAMP && (S[p.kind] || 0) >= 32 ? 1 : 0) / 5); // 行营高子
      if (cell.type === C.CELL.CAMP && (S[p.kind] || 0) >= 32) v += campW;
      if (cell.type === C.CELL.HQ) v -= W.hqFreeze;
      let open = 0;
      for (const e of board.adj[ci]) if (!st.occ[e.to] || !isAlly(st, p.side, st.occ[e.to].side)) open++;
      v += Math.min(4, open) * W.mobility;
      add(7, sign * Math.min(4, open) / 4);            // 机动
      let friendsNear = 0;
      for (const ni of nearCells(board, ci)) {
        const f = st.occ[ni];
        if (f && isAlly(st, p.side, f.side)) friendsNear++;
      }
      v += Math.min(3, friendsNear) * cohesionW;
      add(8, sign * Math.min(3, friendsNear) / 3);     // 协同
      s += sign * v;
    }
    // 旗区防守：敌子逼近我方军旗的威胁
    for (const f of flags[ref]) {
      const fi = idx[f];
      for (const ni of nearCells(board, fi)) {
        const q = st.occ[ni];
        if (!q || isAlly(st, ref, q.side)) continue;
        const d = dist[f][ni];
        if (d <= 3) s -= flagDefenseW * (S[q.kind] || 0) * (4 - d) / 4;
      }
    }
    add(9, (3 - Math.min(3, foeMines)) / 3);           // 清雷进度
    add(10, (myMobile - foeMobile) / 12);              // 可动子数差
    add(11, Math.min(st.noCapture || 0, 80) / 80);     // 僵持回合（双方共同，用于学习破局）
    s += (3 - Math.min(3, foeMines)) * W.mineCleared;
    s += (myMobile - foeMobile) * W.mobilePiece;
    if (myMobile === 0) s -= 400;
    if (foeMobile === 0) s += 400;
    if (feat) {
      for (let i = 0; i < feat.length; i++) feat[i] = Math.tanh(feat[i]);
      if (featOut) featOut.set(feat);
      if (learner) s += nnScale * forward(feat);
    }
    return s;
  }
  const mine = campScore(side, outFeatures);
  let foeSum = 0, foeCount = 0;
  for (let s = 0; s < nSide; s++) if (!isAlly(st, side, s)) { foeSum += campScore(s, null); foeCount++; }
  if (!foeCount) return mine;
  return (mine - foeSum / foeCount) / 2;
}

/* 采集局面特征：仅从公开视图构造，供自我对弈生成训练样本。
 * 明棋视角（完全信息）学习评估， Dark 模式下确定化世界同样适用。 */
function featuresOf(game, seat) {
  const obs = game.observe(seat);
  const board = game.board;
  const st = makeSynth(obs, board, null);
  const dist = buildDist(board);
  const feat = new Float64Array(12);
  evaluate(st, seat, dist, feat);
  return feat;
}

/* ---------- 走法排序：置换表最佳 + MVV-LVA + 历史/Killer ---------- */
function orderMoves(st, moves, ttBest, history, lastMove, killer) {
  const S = C.EVAL_SCORE;
  for (const m of moves) {
    let s = 0;
    if (ttBest && m.from === ttBest.from && m.to === ttBest.to) s += 1e7;
    if (killer && m.from === killer.from && m.to === killer.to) s += 5e5;
    const tp = st.occ[st.board.idx[m.to]];
    if (tp) {
      const ap = st.occ[st.board.idx[m.from]];
      s += 1e4 + (S[tp.kind] || 0) * 10 - (S[ap && ap.kind] || 0);
    }
    s += history[m.from + '>' + m.to] || 0;
    if (lastMove && m.from === lastMove.to && m.to === lastMove.from) s -= 800;
    if (m.suicide) s -= 5e4;
    m._ord = s;
  }
  moves.sort((a, b) => b._ord - a._ord);
  return moves;
}

function keyOf(st, side) { return hashOf(st, side); }

function recordCut(ctx, m, depth, ply) {
  const hk = m.from + '>' + m.to;
  ctx.history[hk] = (ctx.history[hk] || 0) + depth * depth;
  if (!ctx.killers[ply]) ctx.killers[ply] = [];
  const k = ctx.killers[ply];
  if (k[0] !== m.from + '>' + m.to) { k[1] = k[0]; k[0] = m.from + '>' + m.to; }
}

function killerAt(ctx, ply) {
  const k = ctx.killers[ply];
  if (!k || !k[0]) return null;
  const [from, to] = k[0].split('>');
  return { from, to };
}

/* ---------- 静态搜索：仅吃子，含扛旗终局 ---------- */
function quiesce(st, side, alpha, beta, ctx, ply) {
  if (ctx.nodes++ > ctx.nodeCap || Date.now() > ctx.deadline) { ctx.aborted = true; return evaluate(st, side, ctx.dist); }
  if (CFG.draw && ctx.drawLimit > 0 && st.noCapture >= ctx.drawLimit) return 0;
  const stand = evaluate(st, side, ctx.dist);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  if (ply > ctx.qdepth) return stand;
  const caps = genMoves(st, side).filter(m => st.occ[st.board.idx[m.to]]);
  orderMoves(st, caps, null, ctx.history, null, killerAt(ctx, ply));
  for (const m of caps) {
    const r = applyMove(st, m);
    if (!r) continue;
    const v = r.outcome === 'flag' ? flagScore(st, side, ply)
      : -quiesce(st, nextSide(st, side), -beta, -alpha, ctx, ply + 1);
    unapplyMove(st, r.undo);
    if (ctx.aborted) return stand;
    if (v > alpha) alpha = v;
    if (alpha >= beta) return beta;
  }
  return alpha;
}

/* ---------- 主搜索：negamax + PVS + 迭代加深 + 置换表 ---------- */
function negamax(st, side, depth, alpha, beta, ctx, ply) {
  if (ctx.nodes++ > ctx.nodeCap || Date.now() > ctx.deadline) { ctx.aborted = true; return evaluate(st, side, ctx.dist); }
  if (CFG.draw && ctx.drawLimit > 0 && st.noCapture >= ctx.drawLimit) return 0;
  if (depth <= 0) return quiesce(st, side, alpha, beta, ctx, ply);

  const key = keyOf(st, side);
  const tt = ctx.tt.get(key);
  if (tt && ply > 0 && tt.depth >= depth) {
    if (tt.flag === 'exact') return tt.v;
    if (tt.flag === 'lower' && tt.v >= beta) return tt.v;
    if (tt.flag === 'upper' && tt.v <= alpha) return tt.v;
  }
  const moves = orderMoves(st, genMoves(st, side), tt && tt.best, ctx.history, null, killerAt(ctx, ply));
  if (!moves.length) return -MATE + ply;
  if (ctx.beam > 0 && depth > 1 && moves.length > ctx.beam) moves.length = ctx.beam;

  const a0 = alpha;
  let best = -Infinity, bestMove = null;
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    const r = applyMove(st, m);
    if (!r) continue;
    let v;
    if (r.outcome === 'flag') v = flagScore(st, side, ply);
    else if (i === 0 || !CFG.pvs) v = -negamax(st, nextSide(st, side), depth - 1, -beta, -alpha, ctx, ply + 1);
    else {
      v = -negamax(st, nextSide(st, side), depth - 1, -alpha - 1, -alpha, ctx, ply + 1);
      if (v > alpha && v < beta) v = -negamax(st, nextSide(st, side), depth - 1, -beta, -alpha, ctx, ply + 1);
    }
    unapplyMove(st, r.undo);
    if (ctx.aborted) return evaluate(st, side, ctx.dist);
    if (v > best) { best = v; bestMove = m; }
    if (v > alpha) alpha = v;
    if (alpha >= beta) { recordCut(ctx, m, depth, ply); break; }
  }
  if (!ctx.aborted && Number.isFinite(best)) {
    ctx.tt.set(key, {
      v: best, depth, best: bestMove,
      flag: best <= a0 ? 'upper' : best >= beta ? 'lower' : 'exact'
    });
  }
  return best;
}

function searchRoot(st, side, opts) {
  initZobrist();
  const dist = buildDist(st.board);
  const budget = opts.budgetMs || 500;
  const ctx = {
    dist, tt: new Map(), history: {}, killers: [], nodes: 0, aborted: false,
    nodeCap: opts.nodeCap || 3_000_000, qdepth: opts.qdepth == null ? 2 : opts.qdepth,
    beam: Number(process.env.ME_BEAM || 0),
    drawLimit: st.sw && st.sw.drawNoCaptureMoves ? st.sw.drawNoCaptureMoves : 0,
    deadline: Date.now() + budget
  };
  let moves = genMoves(st, side);
  if (!moves.length) return null;
  const safe = moves.filter(m => !m.suicide);
  if (safe.length) moves = safe;
  let best = moves[0], bestScore = -Infinity, done = 0;
  const maxDepth = opts.depth || 6;

  for (let d = 1; d <= maxDepth; d++) {
    ctx.aborted = false;
    if (!CFG.keepTT) ctx.tt = new Map();
    let lb = null, ls = -Infinity, alpha = -Infinity;
    const ordered = orderMoves(st, moves.slice(), best, ctx.history, opts.lastMove, killerAt(ctx, 0));
    for (let i = 0; i < ordered.length; i++) {
      const m = ordered[i];
      const r = applyMove(st, m);
      if (!r) continue;
      let v;
      if (r.outcome === 'flag') v = flagScore(st, side, 1);
      else if (i === 0 || !CFG.pvs) v = -negamax(st, nextSide(st, side), d - 1, -Infinity, -alpha, ctx, 1);
      else {
        v = -negamax(st, nextSide(st, side), d - 1, -alpha - 1, -alpha, ctx, 1);
        if (v > alpha) v = -negamax(st, nextSide(st, side), d - 1, -Infinity, -alpha, ctx, 1);
      }
      unapplyMove(st, r.undo);
      if (ctx.aborted) break;
      if (v > ls) { ls = v; lb = m; }
      if (v > alpha) alpha = v;
    }
    if (!ctx.aborted && lb) { best = lb; bestScore = ls; done = d; }
    moves = orderMoves(st, moves, best, ctx.history, opts.lastMove, killerAt(ctx, 0));
    if (Date.now() > ctx.deadline || ctx.aborted) break;
  }
  return { move: best, score: bestScore, depth: done, nodes: ctx.nodes };
}

/* ---------- 暗棋：确定化 + 期望回收 ---------- */
function determinize(obs, board, rng, memory) {
  const assigns = {};
  const sides = obs.is4p ? [0, 1, 2, 3] : [0, 1];
  const sw = obs.sw || {};
  for (const s of sides) {
    if (s === obs.seat) continue;
    const avail = {}, dead = {};
    obs.pieces.forEach(p => {
      if (p.side !== s) return;
      if (p.alive) { if (p.kind) avail[p.kind] = (avail[p.kind] || 0) + 1; }
      else if (p.kind) dead[p.kind] = (dead[p.kind] || 0) + 1;
      else if (p.inf && p.inf.exactKind) dead[p.inf.exactKind] = (dead[p.inf.exactKind] || 0) + 1;
    });
    const pool = {};
    C.PIECE_ORDER.forEach(k => {
      const left = (C.PIECE_MAP[k].count || 0) - (avail[k] || 0) - (dead[k] || 0);
      if (left > 0) pool[k] = left;
    });
    const unknown = obs.pieces.filter(p => p.side === s && p.alive && !p.kind);
    const publicFlagCell = (obs.flagCells && obs.flagCells[s]) ? obs.flagCells[s] : null;
    const publicFlagAlive = !!(publicFlagCell && obs.pieces.some(p => p.side === s && p.alive && p.cell === publicFlagCell));
    const knownKindAliveFlag = obs.pieces.some(p => p.side === s && p.alive && p.kind === 'junqi');
    const knownKindDeadFlag = obs.pieces.some(p => p.side === s && !p.alive && p.kind === 'junqi');
    const flagSettled = knownKindAliveFlag || knownKindDeadFlag || (publicFlagCell && !publicFlagAlive);
    const needFlag = !flagSettled;
    function sample() {
      const bag = [];
      C.PIECE_ORDER.forEach(k => { for (let i = 0; i < (pool[k] || 0); i++) bag.push(k); });
      if (!needFlag) { const ji = bag.indexOf('junqi'); if (ji >= 0) bag.splice(ji, 1); }
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = bag[i]; bag[i] = bag[j]; bag[j] = t; }
      const assign = {};
      // 公开军旗格优先占位
      if (publicFlagCell && publicFlagAlive && !knownKindAliveFlag) {
        const pf = unknown.find(p => p.cell === publicFlagCell);
        const ji = bag.indexOf('junqi');
        if (!pf || ji < 0) return null;
        bag.splice(ji, 1); assign[pf.id] = 'junqi';
      }
      for (const p of unknown) {
        if (assign[p.id]) continue;
        const cell = board.cells[board.idx[p.cell]];
        const allowedIdx = [];
        for (let b = 0; b < bag.length; b++) {
          const k = bag[b];
          if (p.hasMoved && (k === 'dilei' || k === 'junqi')) continue;
          if (k === 'junqi' && cell.type !== C.CELL.HQ) continue;
          if (k === 'dilei' && cell.row < (sw.mineMinRow || 5)) continue;
          if (k === 'zhadan' && !p.hasMoved && cell.row === (sw.bombBannedRow || 1)) continue;
          if (cell.type === C.CELL.CAMP && (k === 'dilei' || k === 'junqi')) continue;
          const inf = p.inf || {};
          const infRank = C.PIECE_MAP[k] ? C.PIECE_MAP[k].rank : -99;
          if (inf.exactKind && k !== inf.exactKind) continue;
          if (inf.allowedKinds && inf.allowedKinds.length && inf.allowedKinds.indexOf(k) < 0) continue;
          if (inf.ordinary && infRank < 0) continue;
          if (inf.notMine && k === 'dilei') continue;
          if (inf.notBomb && k === 'zhadan') continue;
          if (inf.notFlag && k === 'junqi') continue;
          if (inf.rankGt && (infRank < 0 || infRank <= inf.rankGt)) continue;
          if (memory && memory[p.id]) {
            const rb = memory[p.id], rank = C.PIECE_MAP[k] ? C.PIECE_MAP[k].rank : -99;
            if (rb.mustBeSpecial && rank >= 0) continue;
            if (rank < 0) { if ((rb.minRank || 0) >= 32) continue; }
            else if (rank < rb.minRank || rank > rb.maxRank) continue;
          }
          allowedIdx.push(b);
        }
        if (!allowedIdx.length) return null;
        const ai = allowedIdx[Math.floor(rng() * allowedIdx.length)];
        assign[p.id] = bag[ai]; bag.splice(ai, 1);
      }
      return assign;
    }
    for (let t = 0; t < 60; t++) {
      const a = sample();
      if (!a) continue;
      const hasFlag = Object.values(a).indexOf('junqi') >= 0;
      if (hasFlag === needFlag) { assigns[s] = { side: s, assign: a }; break; }
    }
  }
  return assigns;
}

/* 战斗立即收益（绝对量，不依赖视角） */
function battleValue(st, m) {
  const S = C.EVAL_SCORE, tp = st.occ[st.board.idx[m.to]], ap = st.occ[st.board.idx[m.from]];
  if (!tp) return 0;
  if (m.suicide) return -1000;
  if (isAlly(st, ap.side, tp.side)) return -Infinity;
  if (tp.kind === 'junqi') return MATE;
  if (ap.kind === 'zhadan' || tp.kind === 'zhadan') return (S[tp.kind] || 0) - (S[ap.kind] || 0);
  if (tp.kind === 'dilei') return Rules.hasEngineerRole(st, ap) ? (S.dilei || 26) : -(S[ap.kind] || 0);
  const a = C.PIECE_MAP[ap.kind].rank, d = C.PIECE_MAP[tp.kind].rank;
  return a > d ? (S[tp.kind] || 0) : a === d ? (S[tp.kind] || 0) - (S[ap.kind] || 0) : -(S[ap.kind] || 0);
}

function chooseDark(obs, board, opts) {
  const rng = opts.rng || Math.random, side = obs.seat;
  const worldsN = opts.worlds || 12, budget = opts.budgetMs || 700;
  const deadline = Date.now() + budget, memory = opts.memory || {};
  const pub = makeSynth(obs, board, null, memory);
  let cand = genMoves(pub, side).filter(m => !m.suicide);
  if (!cand.length) cand = genMoves(pub, side);
  if (!cand.length) return null;
  // 严格暗棋防拒步：敌方大本营暗子可能是军旗，雷未清时强攻会被规则拒绝。
  // 根候选直接剔除这些格，避免引擎反复选到非法棋而只能随机兜底。
  if (!obs.sw || obs.sw.flagNeedMinesCleared !== false) {
    const obsAt = {};
    for (const p of obs.pieces) if (p.alive) obsAt[p.cell] = p;
    const risky = {};
    for (const cell of board.cells) {
      if (cell.type !== C.CELL.HQ || cell.owner < 0) continue;
      const ts = cell.owner;
      if (ts === side || isAlly(pub, side, ts)) continue;
      const mi = obs.mineCounts && obs.mineCounts[ts] != null ? Number(obs.mineCounts[ts]) : 1;
      if (mi <= 0) continue;
      const op = obsAt[cell.id];
      if (!op) continue;
      if (!op.kind || op.kind === 'junqi' || (obs.flagCells && obs.flagCells[ts] === cell.id)) risky[cell.id] = 1;
    }
    const safe = cand.filter(m => !risky[m.to]);
    if (safe.length) cand = safe;
  }
  const key = m => m.from + '>' + m.to;
  const acc = new Map();
  cand.forEach(m => acc.set(key(m), { move: m, total: 0, n: 0, imm: battleValue(pub, m) }));

  let w = 0;
  while (w < worldsN && Date.now() < deadline) {
    const st = makeSynth(obs, board, determinize(obs, board, rng, memory), memory);
    const res = searchRoot(st, side, { budgetMs: Math.max(40, (budget - (Date.now() - (deadline - budget))) / Math.max(1, worldsN - w)), depth: opts.depth || 3, qdepth: 1, nodeCap: 100000 });
    if (res && res.move) { const a = acc.get(key(res.move)); if (a) { a.total += res.score; a.n++; } }
    cand.slice().sort((x, y) => battleValue(st, y) - battleValue(st, x)).slice(0, 3).forEach(m => {
      const a = acc.get(key(m)); if (a) { a.total += battleValue(st, m) * 0.4; a.n += 0.4; }
    });
    w++;
  }
  let best = null, bestVal = -Infinity;
  for (const a of acc.values()) {
    const immW = Number(process.env.ME_IMM || 0.25);
    const v = (a.n ? a.total / a.n : a.imm) + a.imm * immW;
    if (v > bestVal) { bestVal = v; best = a.move; }
  }
  return best ? { move: best, worlds: w, score: bestVal } : { move: cand[0], worlds: w };
}

/* ---------- 翻棋引擎 ----------
 * 暗子不可攻击，只能翻。采样与公开信息一致的隐藏棋子归属，
 * 形成确定化世界后比较各动作的期望局面分，绝不读取暗子真值。
 */
function sampleFlipWorlds(game, n, rng) {
  const remain = { 0: {}, 1: {} };
  for (const s of [0, 1]) for (const k of C.PIECE_ORDER) remain[s][k] = C.PIECE_MAP[k].count;
  for (const p of game.pieces) {
    if (p.revealed && p.alive && remain[p.side] && remain[p.side][p.kind] != null) remain[p.side][p.kind]--;
  }
  const hidden = game.pieces.filter(p => p.alive && !p.revealed);
  const worlds = [];
  for (let w = 0; w < n; w++) {
    const bag = [];
    for (const s of [0, 1]) for (const k of C.PIECE_ORDER) {
      for (let i = 0; i < remain[s][k]; i++) bag.push({ side: s, kind: k });
    }
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1)); const t = bag[i]; bag[i] = bag[j]; bag[j] = t;
    }
    const assign = {};
    hidden.forEach((p, i) => { assign[p.id] = bag[i]; });
    worlds.push(assign);
  }
  return worlds;
}

function makeFlipSynth(game, assign) {
  const board = game.board, occ = new Array(board.N).fill(null);
  const pieces = [], pieceById = {};
  for (const p of game.pieces) {
    if (!p.alive) continue;
    const a = p.revealed ? { side: p.side, kind: p.kind } : assign[p.id];
    if (!a) continue;
    const q = { id: p.id, side: a.side, kind: a.kind, cell: p.cell, alive: true, hasMoved: !!p.hasMoved };
    pieces.push(q); pieceById[q.id] = q; occ[board.idx[q.cell]] = q;
  }
  return {
    board, occ, pieces, pieceById, sw: game.sw, is4p: false, fourMode: null,
    flagCells: {}, mineCounts: null, noCapture: game.noCapture || 0
  };
}

function flipActionKey(m) {
  return (m.type || '') + '|' + (m.cell || '') + '|' + (m.pieceId || '') + '|' + (m.from || '') + '|' + (m.to || '');
}

/* 翻棋决策：确定化期望 + 翻子位置价值 + 循环惩罚 */
function chooseFlip(game, side, opts) {
  const moves = Rules.flipMoves(game);
  if (!moves.length) return null;
  opts = opts || {};
  const board = game.board, rng = opts.rng || Math.random;
  const dist = buildDist(board);
  const worlds = sampleFlipWorlds(game, opts.worlds || 8, rng);
  const acc = new Map();
  for (const m of moves) acc.set(flipActionKey(m), { move: m, total: 0 });
  const foeSide = 1 - side;

  for (const assign of worlds) {
    const st = makeFlipSynth(game, assign);
    for (const m of moves) {
      const a = acc.get(flipActionKey(m));
      let v = 0;
      if (m.type === 'flip') {
        v = -evaluate(st, foeSide, dist);
        const ci = board.idx[m.cell], cell = board.cells[ci];
        if (cell.type !== C.CELL.CAMP) v += 4;
        if (cell.row <= 3) v += 3;
        if (board.railAdj[ci].length > 1) v += 4;
      } else {
        const r = applyMove(st, { from: m.from, to: m.to });
        if (r) {
          v = r.outcome === 'flag' ? 10000 : -evaluate(st, foeSide, dist);
          unapplyMove(st, r.undo);
        } else v = -1e6;
      }
      a.total += v;
    }
  }
  let best = null, bestVal = -Infinity;
  for (const a of acc.values()) {
    const v = a.total / worlds.length - Rules.flipLoopPenalty(game, a.move);
    if (v > bestVal) { bestVal = v; best = a.move; }
  }
  return best || moves[0];
}

/* ---------- 统一入口 ---------- */
function choose(game, seat, opts) {
  opts = opts || {};
  if (opts.mode === 'flip') return chooseFlip(game, seat, opts);
  const obs = game.observe(seat);
  const dark = obs.sw && obs.sw.revealLevel < C.REVEAL.ALL;
  if (dark) return chooseDark(obs, game.board, opts);
  const st = makeSynth(obs, game.board, null);
  return searchRoot(st, seat, opts);
}


global.JQ = global.JQ || {};
global.JQ.Liaoyuan = { init: init, choose: choose, setLearner: setLearner, getLearner: getLearner };
(function _meTryInit() {
  if (global.JQ && global.JQ.C && global.JQ.Rules) { init({ C: global.JQ.C, Rules: global.JQ.Rules }); }
  else if (typeof setTimeout === 'function') setTimeout(_meTryInit, 50);
})();
})(typeof window !== 'undefined' ? window : globalThis);

