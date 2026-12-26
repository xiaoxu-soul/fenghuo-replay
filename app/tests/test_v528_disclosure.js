/* v5.2.8 公开披露规则 + 模板布阵回归测试（Node vm 沙箱，不依赖浏览器） */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
let passed = 0, failed = 0;
function ok(cond, name, extra) {
  if (cond) { passed++; console.log('PASS', name); }
  else { failed++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); }
}
function makeCtx() {
  const ctx = { console };
  vm.createContext(ctx);
  ctx.__FH_LAYOUTS__ = JSON.parse(fs.readFileSync(path.join(SRC, 'layouts.json'), 'utf8'));
  for (const f of ['fenghuo_bundle.js', 'setups.js', 'game_bridge.js']) {
    vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
  }
  return ctx;
}
const ctx = makeCtx();
const JQ = ctx.JQ;
const pool = JQ.AISetups.templatePool();
const humanSetup = JQ.AISetups.gridToSetup(pool[0].grid, 0);
let seedCounter = 100;
function newGame() {
  const r = JSON.parse(ctx.__gameCommand(JSON.stringify({ cmd: 'new', setup: humanSetup, seed: seedCounter++ })));
  if (!r.ok) throw new Error('new game failed: ' + r.error);
  return { g: ctx.__GAME.g, r };
}
function emptyRailPair(g) {
  const occ = new Set(g.pieces.filter(p => p.alive).map(p => p.cell));
  const empties = g.board.cells.filter(c => !occ.has(c.id) && c.type !== 'camp');
  for (const a of empties) for (const b of empties) {
    if (a.id !== b.id && ctx.__gameMoveNeedsRailTurn(g.board, a.id, b.id)) return [a.id, b.id];
  }
  return ['x-NE', 'x-SW'];
}
function addBattle(g, cfg) {
  const atk = g.pieces.find(p => p.side === cfg.atkSide && p.kind === cfg.atkKind && p.alive);
  const def = g.pieces.find(p => p.side === cfg.defSide && p.kind === cfg.defKind && p.alive);
  if (!atk || !def) throw new Error('piece not found ' + JSON.stringify(cfg));
  const occ = new Set(g.pieces.filter(p => p.alive).map(p => p.cell));
  const empties = g.board.cells.filter(c => !occ.has(c.id) && c.type !== 'camp').map(c => c.id);
  let from, to;
  if (cfg.rail) { const p = emptyRailPair(g); from = p[0]; to = p[1]; }
  else { from = empties[0]; to = empties[1]; }
  atk.cell = from; atk.hasMoved = cfg.rail ? true : true;
  def.cell = to; def.hasMoved = true;
  const r = cfg.result;
  if (r === 'lose' || r === 'mutual' || r === 'digMine' || r === 'hitMine' || r === 'flagDeny' || r === 'bombSelfOnFlag') {
    if (r === 'lose' || r === 'mutual' || r === 'hitMine' || r === 'flagDeny' || r === 'bombSelfOnFlag') { atk.alive = false; atk.cell = from; }
    if (r === 'mutual' || r === 'digMine') { def.alive = false; def.cell = to; }
    if (r === 'digMine') { atk.alive = true; atk.cell = to; }
  }
  const ev = {
    type: 'move', seat: cfg.atkSide, pieceId: atk.id, from, to, moveNo: g.moveNo + 1,
    battle: { atkId: atk.id, defId: def.id, atkSide: cfg.atkSide, defSide: cfg.defSide,
      atkKind: cfg.atkKind, defKind: cfg.defKind, cell: to, result: r,
      atkDies: cfg.atkDies, defDies: cfg.defDies },
    flagReveals: (cfg.flagReveals || []).map(x => ({ side: x.side, cell: x.cell }))
  };
  if (ev.flagReveals.length) ev.flagReveal = ev.flagReveals[0];
  g.history.push(ev); g.events.push(ev); g.moveNo++;
  return { atk, def, ev };
}
function beliefFor(obs) {
  const agent = new JQ.Xinghuo.FourAgent({ seat: obs.seat, observe: () => Object.assign({}, obs, { phase: 'over' }), eventsSince: () => [], sw: obs.sw, budgetMs: 1 });
  return agent.think().then(() => agent.belief);
}
function obsOf(g, seat) { return ctx.__gameObserveForAi(g, seat); }
function targetUnknown(belief, seat, id) {
  return (belief.unknownsBySeat[seat] || []).find(u => u.id === id);
}

(async function main() {
  /* 1. 模板布阵：不再调用随机布阵，AI 均使用导入布局模板且互不重复 */
  const origRandom = JQ.Rules.randomSetup;
  JQ.Rules.randomSetup = function () { throw new Error('randomSetup should not be called'); };
  let ng;
  try { ng = newGame(); ok(true, 'template_setup_no_randomSetup'); }
  catch (e) { ok(false, 'template_setup_no_randomSetup', String(e)); }
  JQ.Rules.randomSetup = origRandom;
  ok(pool.length === 50, 'imported_template_pool_50', pool.length);
  if (ng) {
    const g = ng.g;
    const aiSeats = [1, 2, 3];
    const sigs = aiSeats.map(s => Object.keys(g.setups[s] || {}).sort().map(id => id + ':' + g.setups[s][id]).join('|'));
    ok(new Set(sigs).size === 3, 'three_ai_use_distinct_templates');
    const match = aiSeats.every((sd, i) => {
      const sig = sigs[i];
      return pool.some(t => {
        const st = JQ.AISetups.gridToSetup(t.grid, sd);
        return Object.keys(st).sort().map(id => id + ':' + st[id]).join('|') === sig;
      });
    });
    ok(match, 'ai_setup_matches_imported_template');
  }

  /* 2. 开局位置公开约束 + 引擎约束 */
  {
    const { g } = newGame();
    const o = obsOf(g, 0);
    const row1 = o.pieces.filter(p => p.alive && p.side !== 0 && p.hasMoved === false && g.board.cells[g.board.idx[p.cell]].owner === p.side && g.board.cells[g.board.idx[p.cell]].row === 1);
    ok(row1.length === 15, 'row1_15_unknown_enemy_pieces', row1.length);
    ok(row1.every(p => p.inf && p.inf.ordinary && p.inf.notBomb && p.inf.notMine && p.inf.notFlag), 'row1_initial_is_ordinary_only');
    ok(row1.every(p => p.inf.allowedKinds && !p.inf.allowedKinds.includes('zhadan') && !p.inf.allowedKinds.includes('dilei') && !p.inf.allowedKinds.includes('junqi')), 'row1_allowedKinds_no_special');
    const row24 = o.pieces.filter(p => p.alive && p.side !== 0 && !p.hasMoved && g.board.cells[g.board.idx[p.cell]].owner === p.side && g.board.cells[g.board.idx[p.cell]].row >= 2 && g.board.cells[g.board.idx[p.cell]].row <= 4);
    ok(row24.length > 0 && row24.every(p => p.inf && p.inf.notMine && p.inf.notFlag && !p.inf.notBomb), 'row2to4_initial_no_mine_no_flag_but_bomb_possible');
    const row5 = o.pieces.filter(p => p.alive && p.side !== 0 && !p.hasMoved && g.board.cells[g.board.idx[p.cell]].owner === p.side && g.board.cells[g.board.idx[p.cell]].row === 5);
    ok(row5.length > 0 && row5.every(p => p.inf && p.inf.notFlag && !p.inf.notMine), 'row5_initial_may_be_mine_not_flag');
    // 移动后进入第一排仍可炸弹
    const p = g.pieces.find(x => x.side === 2 && x.alive && x.kind === 'zhadan');
    p.hasMoved = true;
    const oMoved = obsOf(g, 0);
    const pm = oMoved.pieces.find(x => x.id === p.id);
    ok(pm.inf && pm.inf.notMine && pm.inf.notFlag && !pm.inf.notBomb, 'moved_piece_can_still_be_bomb');
    // 星火 Belief4 掩码
    const b = await beliefFor(obsOf(g, 0));
    const row24Side2 = row24.find(x => x.side === 2);
    const ru = targetUnknown(b, 2, row24Side2.id);
    ok(ru && !(ru.mask & (1 << 10)) && !(ru.mask & (1 << 11)) && !!(ru.mask & (1 << 9)), 'xinghuo_row2to4_allows_bomb_no_mine_flag', ru && ru.mask);
    // 用未受“已移动炸弹”影响的另一枚第一排敌子验证
    const r1p = row1.find(x => x.side === 2 && x.id !== p.id);
    const r1u = targetUnknown(b, 2, r1p.id);
    ok(r1u && !(r1u.mask & (1 << 9)) && !(r1u.mask & (1 << 10)) && !(r1u.mask & (1 << 11)) && !!(r1u.mask & (1 << 8)), 'xinghuo_row1_no_bomb_mine_flag', r1u && r1u.mask);
  }

  /* 3. 最后两排完整且未移动的地雷概率先验（Fenghuo 确定化采样） */
  {
    const { g } = newGame();
    const o = obsOf(g, 0);
    const view = new JQ.AIView.View(o, g.board);
    let s = 246813579;
    const rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    const p5 = o.pieces.find(p => p.alive && p.side === 1 && !p.hasMoved && p.cell === 's1r5c1');
    const hq = o.pieces.find(p => p.alive && p.side === 1 && !p.hasMoved && p.cell === 's1r6c2');
    let c5 = { n: 0, mine: 0 }, ch = { n: 0, mine: 0 };
    for (let i = 0; i < 800; i++) {
      const ws = view.determinize(rng, { rankBounds: o.__intel.memory });
      const w = ws.find(x => x.side === 1);
      if (!w) continue;
      if (w.assign[p5.id]) { c5.n++; if (w.assign[p5.id] === 'dilei') c5.mine++; }
      if (w.assign[hq.id]) { ch.n++; if (w.assign[hq.id] === 'dilei') ch.mine++; }
    }
    const q5 = c5.n ? c5.mine / c5.n : 0, qh = ch.n ? ch.mine / ch.n : 0;
    ok(c5.n > 400 && q5 > 0.24 && q5 < 0.42, 'back_row_non_hq_mine_prior_about_one_third', { n: c5.n, q: q5 });
    ok(ch.n > 400 && qh > 0.10 && qh < 0.26, 'back_row_hq_mine_prior_about_one_sixth', { n: ch.n, q: qh });
  }

  /* 4. 工兵铁路拐弯三条规则 */
  {
    // 4.1 工兵阵亡、守方存活 -> 普通且 > 工兵
    let { g } = newGame();
    let info = addBattle(g, { atkSide: 1, defSide: 2, atkKind: 'gongbing', defKind: 'shizhang', result: 'lose', atkDies: true, defDies: false, rail: true });
    let it = ctx.__gameBuildIntel(g, 0);
    ok(it.disclosures.some(d => d.type === 'engineer_lost_target_not_mine_bomb' && d.targetId === info.def.id), 'engineer_lost_disclosure');
    ok(it.ordinary[info.def.id] && it.notMine[info.def.id] && it.notBomb[info.def.id] && it.rankGt[info.def.id] === 32, 'engineer_lost_fields');
    ok(it.allowedKinds[info.def.id].length === 8 && !it.allowedKinds[info.def.id].includes('zhadan') && !it.allowedKinds[info.def.id].includes('dilei') && !it.allowedKinds[info.def.id].includes('junqi') && !it.allowedKinds[info.def.id].includes('gongbing'), 'engineer_lost_allowedKinds');
    for (const seat of [0, 1, 2, 3]) {
      const oo = obsOf(g, seat);
      if (seat === 2) continue; // 守方自己知道己方棋子，不走暗子 inf
      const pp = oo.pieces.find(x => x.id === info.def.id);
      ok(pp && pp.inf && pp.inf.ordinary && pp.inf.notBomb && pp.inf.notMine && pp.inf.rankGt === 32, 'engineer_lost_all_seats_inf_' + seat);
    }
    let o = obsOf(g, 0);
    let view = new JQ.AIView.View(o, g.board);
    let target = o.pieces.find(x => x.id === info.def.id);
    let pr = view.priorFor(target);
    ok(pr.dist.length === 8 && pr.dist.every(x => !['zhadan', 'dilei', 'junqi', 'gongbing'].includes(x[0])), 'fenghuo_prior_excludes_special_and_engineer', pr.dist.map(x => x[0]));
    let worlds = view.determinize(() => 0.33, { rankBounds: o.__intel.memory });
    let w1 = worlds.find(x => x.side === 2);
    ok(w1 && ['paizhang', 'lianzhang', 'yingzhang', 'tuanzhang', 'lvzhang', 'shizhang', 'junzhang', 'siling'].includes(w1.assign[info.def.id]), 'fenghuo_determinize_target_ordinary_above_engineer', w1 && w1.assign[info.def.id]);
    let b = await beliefFor(o);
    let u1 = targetUnknown(b, 2, info.def.id);
    ok(u1 && (u1.mask & ((1 << 8) - 1)) === u1.mask && u1.mask !== 0, 'xinghuo_engineer_lost_mask_regular_above_eng', u1 && u1.mask);

    // 4.2 同归于尽 -> 炸弹或同级工兵
    ({ g } = newGame());
    info = addBattle(g, { atkSide: 1, defSide: 2, atkKind: 'gongbing', defKind: 'gongbing', result: 'mutual', atkDies: true, defDies: true, rail: true });
    it = ctx.__gameBuildIntel(g, 0);
    ok(it.disclosures.some(d => d.type === 'engineer_mutual_target_bomb_or_engineer'), 'engineer_mutual_disclosure');
    ok(it.allowedKinds[info.def.id].includes('zhadan') && it.allowedKinds[info.def.id].includes('gongbing') && it.notMine[info.def.id] && !it.notBomb[info.def.id], 'engineer_mutual_fields');
    o = obsOf(g, 0);
    target = o.pieces.find(x => x.id === info.def.id);
    ok(target.inf && target.inf.allowedKinds.includes('zhadan') && target.inf.notMine && !target.inf.notBomb, 'engineer_mutual_obs_inf');

    // 4.3 工兵排雷存活 -> 守方地雷，雷数减少
    ({ g } = newGame());
    info = addBattle(g, { atkSide: 1, defSide: 2, atkKind: 'gongbing', defKind: 'dilei', result: 'digMine', atkDies: false, defDies: true, rail: true });
    it = ctx.__gameBuildIntel(g, 0);
    ok(it.disclosures.some(d => d.type === 'engineer_dig_mine_target_is_mine'), 'engineer_digMine_disclosure');
    ok(it.exactKind[info.def.id] === 'dilei', 'engineer_digMine_exact_kind');
    o = obsOf(g, 0);
    ok(o.mineCounts[2] === 2, 'digMine_mine_counts_decrement', o.mineCounts[2]);
    view = new JQ.AIView.View(o, g.board);
    ok(view.enemyPool(2).avail.dilei === 2, 'fenghuo_pool_mine_decrement', view.enemyPool(2).avail);
    b = await beliefFor(o);
    ok(b.remBySeat[2] && b.remBySeat[2][11] === 2 && b.sureNoMinesAlive(2) === false, 'xinghuo_digMine_mine_rem_decrement', b.remBySeat[2] && b.remBySeat[2][11]);

    // 4.4 三雷全清 -> 无雷、可扛旗
    for (let k = 0; k < 2; k++) addBattle(g, { atkSide: 1, defSide: 2, atkKind: 'gongbing', defKind: 'dilei', result: 'digMine', atkDies: false, defDies: true, rail: true });
    o = obsOf(g, 0);
    ok(o.mineCounts[2] === 0, 'all_mines_cleared_mineCounts_zero', o.mineCounts[2]);
    view = new JQ.AIView.View(o, g.board);
    ok((view.enemyPool(2).avail.dilei || 0) === 0, 'all_mines_cleared_pool_zero');
    b = await beliefFor(o);
    ok(b.sureNoMinesAlive(2) === true && b.remBySeat[2][11] === 0, 'all_mines_cleared_xinghuo_can_carry');
  }

  /* 5. 司令同归于尽 -> 炸弹；双司令 -> 不判炸弹 */
  {
    let { g } = newGame();
    let info = addBattle(g, { atkSide: 1, defSide: 2, atkKind: 'siling', defKind: 'zhadan', result: 'mutual', atkDies: true, defDies: true, flagReveals: [{ side: 1, cell: 's1r6c2' }] });
    let it = ctx.__gameBuildIntel(g, 0);
    ok(it.disclosures.some(d => d.type === 'commander_mutual_target_is_bomb' && d.targetId === info.def.id), 'commander_mutual_bomb_disclosure');
    ok(it.exactKind[info.def.id] === 'zhadan' && it.exactKind[info.atk.id] === 'siling', 'commander_mutual_exact_kinds');
    let o = obsOf(g, 0);
    let view = new JQ.AIView.View(o, g.board);
    ok(view.enemyPool(2).avail.zhadan === 1, 'commander_mutual_remaining_bombs_one', view.enemyPool(2).avail);
    let b = await beliefFor(o);
    ok(b.remBySeat[2][10] === 1, 'xinghuo_commander_mutual_remaining_bombs_one', b.remBySeat[2][10]);
    let target = o.pieces.find(x => x.id === info.def.id);
    ok(target.inf && target.inf.exactKind === 'zhadan', 'commander_mutual_target_inf_bomb');

    ({ g } = newGame());
    info = addBattle(g, { atkSide: 1, defSide: 2, atkKind: 'siling', defKind: 'siling', result: 'mutual', atkDies: true, defDies: true, flagReveals: [{ side: 1, cell: 's1r6c2' }, { side: 2, cell: 's2r6c2' }] });
    it = ctx.__gameBuildIntel(g, 0);
    ok(!it.disclosures.some(d => d.type === 'commander_mutual_target_is_bomb'), 'both_commanders_not_bomb');
    ok(it.exactKind[info.def.id] === 'siling' && it.exactKind[info.atk.id] === 'siling', 'both_commanders_exact_siling');
  }

  /* 6. 撞雷 / 碰旗被拒 / 炸弹撞旗 */
  {
    let { g } = newGame();
    let info = addBattle(g, { atkSide: 1, defSide: 2, atkKind: 'shizhang', defKind: 'dilei', result: 'hitMine', atkDies: true, defDies: false });
    let it = ctx.__gameBuildIntel(g, 0);
    ok(it.disclosures.some(d => d.type === 'hit_mine_target_is_mine'), 'hitMine_disclosure');
    ok(it.exactKind[info.def.id] === 'dilei' && it.ordinary[info.atk.id] && !it.allowedKinds[info.atk.id].includes('gongbing') && !it.allowedKinds[info.atk.id].includes('zhadan'), 'hitMine_exact_and_attacker_not_engineer_bomb');
    let o = obsOf(g, 0);
    ok(o.pieces.find(x => x.id === info.def.id).inf.exactKind === 'dilei', 'hitMine_target_inf_mine');

    ({ g } = newGame());
    info = addBattle(g, { atkSide: 1, defSide: 2, atkKind: 'shizhang', defKind: 'junqi', result: 'flagDeny', atkDies: true, defDies: false });
    it = ctx.__gameBuildIntel(g, 0);
    ok(it.disclosures.some(d => d.type === 'flag_deny_target_is_flag'), 'flagDeny_disclosure');
    ok(it.exactKind[info.def.id] === 'junqi' && it.flagCells[2], 'flagDeny_target_flag_and_cell');
    ok(it.ordinary[info.atk.id] && !it.allowedKinds[info.atk.id].includes('gongbing') && !it.allowedKinds[info.atk.id].includes('zhadan'), 'flagDeny_attacker_not_engineer_bomb');
    o = obsOf(g, 0);
    ok(o.flagCells && o.flagCells[2] && o.pieces.find(x => x.id === info.def.id).inf.exactKind === 'junqi', 'flagDeny_obs_flag_cell_known');

    ({ g } = newGame());
    info = addBattle(g, { atkSide: 1, defSide: 2, atkKind: 'zhadan', defKind: 'junqi', result: 'bombSelfOnFlag', atkDies: true, defDies: false });
    it = ctx.__gameBuildIntel(g, 0);
    ok(it.disclosures.some(d => d.type === 'bomb_self_on_flag'), 'bombSelfOnFlag_disclosure');
    ok(it.exactKind[info.def.id] === 'junqi' && it.exactKind[info.atk.id] === 'zhadan' && it.flagCells[2], 'bombSelfOnFlag_exact_both');
    o = obsOf(g, 0);
    let view = new JQ.AIView.View(o, g.board);
    ok(view.enemyPool(1).avail.zhadan === 1, 'bombSelfOnFlag_attacker_side_bombs_remaining_one', view.enemyPool(1).avail);
  }

  /* 7. 双司令同死时 flagReveals 不被覆盖 + Liaoyuan 不崩溃 */
  {
    const { g } = newGame();
    const s1 = g.pieces.find(p => p.side === 1 && p.kind === 'siling');
    const s2 = g.pieces.find(p => p.side === 2 && p.kind === 'siling');
    s1.alive = false; s2.alive = false;
    g._flagRevealMarked = {};
    const ev = { type: 'move', moveNo: 1, battle: {} };
    g._checkFlagReveal(ev);
    ok(Array.isArray(ev.flagReveals) && ev.flagReveals.length === 2 && new Set(ev.flagReveals.map(x => x.side)).size === 2, 'core_flagReveals_keeps_both_sides', ev.flagReveals);
    // Liaoyuan choose 冒烟测试
    try {
      const o = obsOf(g, 0);
      const mv = JQ.Liaoyuan.choose({ board: g.board, observe: () => o }, 0, { budgetMs: 30, worlds: 2, rng: () => 0.41 });
      ok(mv === null || (mv && mv.move && mv.move.from && mv.move.to), 'liaoyuan_choose_smoke');
    } catch (e) { ok(false, 'liaoyuan_choose_smoke', String(e)); }
  }

  console.log(`\n${passed} PASS, ${failed} FAIL`);
  process.exit(failed ? 1 : 0);
})();
