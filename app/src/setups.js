/* ============================================================
 * 烽火军棋 —— AI 布阵库（v1.0.3 照片棋盘适配）
 * AI 开局从强阵模板池随机挑选，并做同类子置换与左右镜像的
 * 小扰动（避免千篇一律）。
 * 模板遵循布阵校验规则（表6）：25 子满编、行营空、旗在大本营、
 * 雷限 r5/r6、炸弹避锋线 r1。
 * 格子矩阵：6 行 × 5 列（r1=锋线，r6=底线），'.' 为行营空格。
 * 行营位（照片棋盘）：r2c2、r2c4、r3c3、r4c2、r4c4（不可摆子）。
 * ============================================================ */
(function (global) {
  'use strict';
  const Load = (typeof require !== 'undefined') ? {
    C: require('../core/const.js'), Rules: require('../core/rules.js')
  } : { C: global.JQ.C, Rules: global.JQ.Rules };
  const C = Load.C, Rules = Load.Rules;

  /* 军衔单字 → kind */
  const K = {
    司: 'siling', 军: 'junzhang', 师: 'shizhang', 旅: 'lvzhang', 团: 'tuanzhang',
    营: 'yingzhang', 连: 'lianzhang', 排: 'paizhang', 工: 'gongbing',
    炸: 'zhadan', 雷: 'dilei', 旗: 'junqi'
  };

  /* ---------- 8 套强阵模板（照片棋盘行营位：r2c2/r2c4、r3c3、r4c2/r4c4） ----------
   * A 稳守右旗：雷压旗上，双翼均衡
   * B 双雷锁旗：旗右雷护，炸弹二线待命
   * C 中路蓄势：雷区满配，中路大子蓄势
   * D 闪电右翼：大子压右，工兵锋线快出
   * E 空城锋线：锋线小子示弱，炸伏二三线
   * F 龟盾满雷：双炸一线，旗区雷墙
   * G 骚扰快攻：司令翼侧二线，锋线双师试探
   * H 保守反夹：前轻后重，雷斜护旗          */
  const TEMPLATES_2P = [
    ['排连排师排',
     '工.营.炸',
     '团军.旅团',
     '旅.工.连',
     '师司营雷雷',
     '工雷炸旗连'],
    ['连排工排师',
     '师.炸.旅',
     '军司.团排',
     '连.营.工',
     '炸团营雷雷',
     '工旗雷旅连'],
    ['排师排军排',
     '工.炸.连',
     '团师.团旅',
     '营.工.连',
     '雷司营雷旅',
     '工雷连旗炸'],
    ['连排工排团',
     '排.军.师',
     '师旅.司炸',
     '连.营.工',
     '旅雷团雷连',
     '工旗炸营雷'],
    ['工排排排工',
     '师.炸.军',
     '司旅.营团',
     '团.连.师',
     '雷雷旅营连',
     '工旗炸雷连'],
    ['排连排连排',
     '炸.师.炸',
     '军旅.司旅',
     '团.工.工',
     '师雷团雷营',
     '工旗连雷营'],
    ['师连工连师',
     '排.炸.排',
     '旅军.团排',
     '司.营.工',
     '雷旅雷团营',
     '工旗炸雷连'],
    ['团排排排团',
     '营.工.营',
     '连司.连工',
     '军.炸.旅',
     '师雷师雷旅',
     '工雷炸旗连']
  ];

  const CAMP = { '2-2': 1, '2-4': 1, '3-3': 1, '4-2': 1, '4-4': 1 };

  /* 模板配额自检（加载即验证） */
  (function assertTemplates() {
    TEMPLATES_2P.forEach(function (tpl, ti) {
      if (tpl.length !== 6) throw new Error('模板' + ti + ' 行数错误');
      const cnt = {};
      tpl.forEach(function (row, ri) {
        if (row.length !== 5) throw new Error('模板' + ti + ' 第' + (ri + 1) + '行长度≠5');
        for (let c = 0; c < 5; c++) {
          const ch = row[c];
          const isCamp = CAMP[(ri + 1) + '-' + (c + 1)];
          if (isCamp && ch !== '.') throw new Error('模板' + ti + ' 行营格摆子 r' + (ri + 1) + 'c' + (c + 1));
          if (isCamp) continue;
          if (ch === '.') throw new Error('模板' + ti + ' 非行营格空缺 r' + (ri + 1) + 'c' + (c + 1));
          const kind = K[ch];
          if (!kind) throw new Error('模板' + ti + ' 非法字符 ' + ch);
          cnt[kind] = (cnt[kind] || 0) + 1;
          if (kind === 'dilei' && ri + 1 < 5) throw new Error('模板' + ti + ' 地雷越线');
          if (kind === 'zhadan' && ri === 0) throw new Error('模板' + ti + ' 炸弹上锋线');
          if (kind === 'junqi' && !(ri === 5 && (c === 1 || c === 3))) throw new Error('模板' + ti + ' 军旗不在大本营');
        }
      });
      C.PIECE_ORDER.forEach(function (k) {
        const want = C.PIECE_MAP[k].count, got = cnt[k] || 0;
        if (want !== got) throw new Error('模板' + ti + ' ' + k + ' 数量 ' + got + '≠' + want);
      });
    });
  })();

  /* 模板 → setup { 's{seat}r{r}c{c}': kind }
   * mirror: 左右镜像（c → 6-c，行营/大本营/限制均对称，仍合法）
   * swapSame: 同军衔（非雷/旗/炸）格间随机置换 */
  function materialize(tpl, seat, mirror, swapSame, rng) {
    rng = rng || Math.random;
    const letters = [];
    for (let r = 1; r <= 6; r++) {
      for (let c = 1; c <= 5; c++) {
        if (CAMP[r + '-' + c]) continue;
        const cc = mirror ? (6 - c) : c;
        const kind = K[tpl[r - 1][cc - 1]];
        if (kind) letters.push({ cell: 's' + seat + 'r' + r + 'c' + cc, kind: kind, rank: C.PIECE_MAP[kind].rank });
      }
    }
    if (swapSame) {
      const byRank = {};
      letters.forEach(function (L) {
        if (L.kind === 'dilei' || L.kind === 'junqi' || L.kind === 'zhadan') return;
        (byRank[L.rank] = byRank[L.rank] || []).push(L);
      });
      Object.keys(byRank).forEach(function (rk) {
        const g = byRank[rk];
        for (let i = g.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          const t = g[i].cell; g[i].cell = g[j].cell; g[j].cell = t;
        }
      });
    }
    const setup = {};
    letters.forEach(function (L) { setup[L.cell] = L.kind; });
    return setup;
  }

  function gridToSetup(grid, seat) {
    const setup = {};
    for (let r = 1; r <= 6; r++) {
      for (let c = 1; c <= 5; c++) {
        const ch = String(grid[r - 1] || '')[c - 1];
        const kind = K[ch];
        if (!kind) continue; // 行营 '.'
        setup['s' + seat + 'r' + r + 'c' + c] = kind;
      }
    }
    return setup;
  }

  /* 模板池：优先使用 import 的布局库（文件/界面布局库同源 __FH_LAYOUTS__）；
     没有导入布局数据时才使用内置模板。绝不再用随机布阵生成棋子位置。 */
  function templatePool() {
    const out = [];
    const raw = global.__FH_LAYOUTS__;
    if (Array.isArray(raw)) {
      raw.forEach(function (it, i) {
        if (!it || !Array.isArray(it.grid) || it.grid.length !== 6) return;
        if (it.grid.some(function (r) { return Array.isArray(r) ? r.length !== 5 : String(r).length !== 5; })) return;
        out.push({
          key: 'import:' + String(it.id || i),
          name: it.name || ('布局' + (i + 1)),
          grid: it.grid.map(function (r) { return Array.isArray(r) ? r.join('') : String(r); })
        });
      });
    }
    if (!out.length) {
      TEMPLATES_2P.forEach(function (tpl, i) {
        out.push({ key: 'builtin:' + i, name: '内置模板' + (i + 1), grid: tpl.slice() });
      });
    }
    return out;
  }

  /* 主入口：AI 布阵（两人/四国阵营通用）
   * 只从 import 的布局模板（或内置模板）中选，不再调用 Rules.randomSetup。
   * opts.avoid: { templateKey: true } 可避免一局中多个 AI 抽到同一模板。 */
  function pickFor(seat, board, sw, rng, opts) {
    rng = rng || Math.random;
    sw = sw || C.defaultSwitches();
    opts = opts || {};
    const all = templatePool();
    if (!all.length) throw new Error('布局模板为空，无法布阵');
    let pool = all.filter(function (t) { return !(opts.avoid && opts.avoid[t.key]); });
    if (!pool.length) pool = all;
    const cells = {};
    board.cells.forEach(function (c) { if (c.owner === seat && c.type !== C.CELL.CAMP) cells[c.id] = c; });
    const start = Math.floor(rng() * pool.length);
    for (let n = 0; n < pool.length; n++) {
      const t = pool[(start + n) % pool.length];
      const setup = gridToSetup(t.grid, seat);
      const errs = Rules.validateSetup(setup, cells, sw);
      if (!errs || !errs.length) {
        if (opts.avoid) opts.avoid[t.key] = true;
        return setup;
      }
    }
    throw new Error('布局库中没有通过布阵校验的模板');
  }

  const NS = { pickFor: pickFor, TEMPLATES: TEMPLATES_2P, materialize: materialize, templatePool: templatePool, gridToSetup: gridToSetup };
  global.JQ = global.JQ || {};
  global.JQ.AISetups = NS;
  if (typeof module !== 'undefined' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : globalThis);
