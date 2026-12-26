/* v5.2.8 多盘完整对局模拟：真实走子 + 模板布阵 + 三引擎 + 披露统计
   用法：node app/tests/test_v528_play_sim.js [盘数=10] [每步预算ms=12] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), SRC = path.join(ROOT, 'src');
const GAMES = parseInt(process.argv[2] || '10', 10);
const BUDGET = parseInt(process.argv[3] || '12', 10);
const ctx = { console }; vm.createContext(ctx);
ctx.__FH_LAYOUTS__ = JSON.parse(fs.readFileSync(path.join(SRC, 'layouts.json'), 'utf8'));
for (const f of ['fenghuo_bundle.js', 'setups.js', 'game_bridge.js']) vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
const JQ = ctx.JQ, pool = JQ.AISetups.templatePool(), humanSetup = JQ.AISetups.gridToSetup(pool[0].grid, 0);

function legalMap(g) { const m = {}; for (const x of g.movesForTurn()) m[x.from + '>' + x.to] = x; return m; }
function checkTemplate(g, seat) {
  const sig = Object.keys(g.setups[seat] || {}).sort().map(id => id + ':' + g.setups[seat][id]).join('|');
  return pool.some(t => { const st = JQ.AISetups.gridToSetup(t.grid, seat); return Object.keys(st).sort().map(id => id + ':' + st[id]).join('|') === sig; });
}
function fenghuoMove(g, seat) {
  const agent = new JQ.AIAgent.AIAgent({
    observe: () => ctx.__gameObserveForAi(g, seat),
    eventsSince: c => ({ events: g.eventsSince(seat, c), cursor: g.events.length }),
    board: g.board, seat, tierKey: 'commander', rng: Math.random
  });
  agent.params.budgetMs = BUDGET; if (agent.params.budgetMs4p !== undefined) agent.params.budgetMs4p = BUDGET;
  const gen = agent.think(); let guard = Date.now() + 5000;
  while (true) { const r = gen.next(); if (r.done) return r.value || null; if (Date.now() > guard) return null; }
}
async function xinghuoMove(g, seat) {
  const agent = new JQ.Xinghuo.FourAgent({
    observe: () => ctx.__gameObserveForAi(g, seat),
    eventsSince: c => g.eventsSince(seat, c),
    seat, rng: Math.random, sw: g.sw,
    budgetMs: BUDGET, worlds: 2, depth: 3, rootK: 6, rootK2: 3, qdepth: 1, risk: 0.12
  });
  return await agent.think();
}
function liaoyuanMove(g, seat) {
  try { if (JQ.Liaoyuan && JQ.Liaoyuan.init) JQ.Liaoyuan.init({ C: JQ.C, Rules: JQ.Rules }); } catch (_) {}
  const obs = ctx.__gameObserveForAi(g, seat);
  const orig = g.observe;
  try {
    g.observe = () => obs;
    return JQ.Liaoyuan.choose(g, seat, { budgetMs: BUDGET, depth: 3, qdepth: 1, worlds: 2,
      memory: obs.__intel && obs.__intel.memory ? obs.__intel.memory : {} });
  } finally { g.observe = orig; }
}

(async function () {
  const disclosureCount = {}; let fail = 0, totalMoves = 0, aiMoves = 0, aiNull = 0, aiIllegal = 0, conflicts = 0;
  let unsafeWithSafeAlt = 0; const unsafePicked = {};
  const engines = ['fenghuo', 'xinghuo', 'liaoyuan'];
  for (let gi = 0; gi < GAMES; gi++) {
    const assigned = {};
    for (let k = 0; k < 3; k++) assigned[k + 1] = engines[(gi + k) % 3];
    const ng = JSON.parse(ctx.__gameCommand(JSON.stringify({ cmd: 'new', setup: humanSetup, seed: 1000 + gi })));
    if (!ng.ok) { console.log('FAIL new game', gi, ng.error); fail++; continue; }
    const g = ctx.__GAME.g;
    for (let s = 1; s <= 3; s++) if (!checkTemplate(g, s)) { console.log('FAIL template seat', gi, s); fail++; }
    let moveCount = 0, fatal = null;
    try {
      while (g.phase === 'play' && moveCount < 320) {
        const seat = g.turnSeat, lm = legalMap(g), keys = Object.keys(lm);
        if (!keys.length) break;
        let f = null, t = null, who = '';
        if (seat === 0) {
          // 人类座位随机合法走子，优先非自杀
          const safe = g.movesForTurn().filter(m => !m.suicide);
          const arr = safe.length ? safe : g.movesForTurn();
          const m = arr[Math.floor(Math.random() * arr.length)];
          f = m.from; t = m.to; who = 'human';
        } else {
          who = assigned[seat]; aiMoves++;
          let mv;
          if (who === 'fenghuo') mv = fenghuoMove(g, seat);
          else if (who === 'xinghuo') mv = await xinghuoMove(g, seat);
          else mv = liaoyuanMove(g, seat);
          const mm = mv && (mv.move || mv);
          if (mm && mm.from && mm.to) { f = mm.from; t = mm.to; }
          if (!f || !lm[f + '>' + t]) {
            if (mv) { aiIllegal++; console.log('  illegal', who, 'seat', seat, 'mv', JSON.stringify(mv).slice(0, 160)); }
            else aiNull++;
            const m = keys.map(k => lm[k]).find(x => !x.suicide) || lm[keys[0]];
            f = m.from; t = m.to;
          }
        }
        // AI 座位统一走桥接层 __gameFinishAi，与真实软件路径一致（含安全过滤与回退）
        if (seat !== 0) {
          const labelMap = { fenghuo: '烽火', xinghuo: '星火', liaoyuan: '燎原' };
          const curObj = { engine: who, seat, candidates: [], asyncErr: null };
          if (who === 'xinghuo') curObj.xingResult = { from: f, to: t };
          else curObj.candidates.push({ label: labelMap[who] || who, move: { from: f, to: t } });
          const r = JSON.parse(ctx.__gameFinishAi(curObj));
          if (!r.ok) throw new Error('bridge ai failed: ' + JSON.stringify(r));
          const tr = ctx.__GAME.aiTrace[ctx.__GAME.aiTrace.length - 1];
          const m2 = lm[tr.from + '>' + tr.to];
          const itBefore = ctx.__gameBuildIntel(g, seat);
          const reason = ctx.__gameUnsafeAiMove(g, seat, itBefore, m2);
          if (reason) {
            unsafePicked[reason] = (unsafePicked[reason] || 0) + 1;
            const hasClean = keys.some(k => !ctx.__gameUnsafeAiMove(g, seat, itBefore, lm[k]));
            if (hasClean) { unsafeWithSafeAlt++; console.log('  UNSAFE_WITH_CLEAN', reason, who, seat, tr.from, tr.to); }
          }
          moveCount++; totalMoves++;
        } else {
          const m = lm[f + '>' + t];
          g.applyMove(f, t); moveCount++; totalMoves++;
        }
        // 统计公开披露与冲突（每方观察都算一次会重复，这里只看 seat0 视角即可）
        const it = ctx.__gameBuildIntel(g, 0);
        (it.disclosures || []).forEach(d => { disclosureCount[d.type] = (disclosureCount[d.type] || 0) + 1; });
        if (it.conflicts && it.conflicts.length) { conflicts += it.conflicts.length; console.log('  conflicts', JSON.stringify(it.conflicts).slice(0, 240)); }
        // 状态不变量：每个棋子有合法格子、无负数配额
        for (const p of g.pieces) if (p.alive && !g.board.idx[p.cell] && g.board.idx[p.cell] !== 0) throw new Error('bad cell ' + p.id + ' ' + p.cell);
      }
    } catch (e) { fatal = e; fail++; }
    console.log(`game ${gi + 1}/${GAMES}: engines(1/2/3)=${assigned[1]}/${assigned[2]}/${assigned[3]} moves=${moveCount} phase=${g.phase} result=${g.result ? (g.result.reason || '') : ''}${fatal ? ' ERROR=' + (fatal.stack || fatal) : ''}`);
  }
  console.log('SUMMARY games=%d totalMoves=%d aiMoves=%d aiNull=%d aiIllegal=%d conflicts=%d unsafeWithSafeAlt=%d fail=%d', GAMES, totalMoves, aiMoves, aiNull, aiIllegal, conflicts, unsafeWithSafeAlt, fail);
  console.log('UNSAFE_PICKED', JSON.stringify(unsafePicked));
  console.log('DISCLOSURES', JSON.stringify(disclosureCount));
  process.exit((fail || unsafeWithSafeAlt) ? 1 : 0);
})();
