/* v5.2.9：工兵无收益撞子拦截 + 未暴露工兵铁路拐弯暴露代价 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), SRC = path.join(ROOT, 'src');
const ctx = { console }; vm.createContext(ctx);
ctx.__FH_LAYOUTS__ = JSON.parse(fs.readFileSync(path.join(SRC, 'layouts.json'), 'utf8'));
for (const f of ['fenghuo_bundle.js', 'setups.js', 'game_bridge.js']) vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
const JQ = ctx.JQ, C = JQ.C;
const pool = JQ.AISetups.templatePool(), humanSetup = JQ.AISetups.gridToSetup(pool[0].grid, 0);
let seed = 500; let pass = 0, fail = 0;
function ok(c, n, x) { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x)); } }
function newGame() { const r = JSON.parse(ctx.__gameCommand(JSON.stringify({ cmd: 'new', setup: humanSetup, seed: seed++ }))); if (!r.ok) throw new Error(r.error); return ctx.__GAME.g; }
function clearCell(g, cellId) {
  const i = g.board.idx[cellId]; const p = g.occ[i];
  if (p) { p.cell = null; g.occ[i] = null; }
}
function place(g, piece, cellId) {
  if (piece.cell && g.board.idx[piece.cell] != null && g.occ[g.board.idx[piece.cell]] === piece) g.occ[g.board.idx[piece.cell]] = null;
  clearCell(g, cellId);
  piece.cell = cellId; g.occ[g.board.idx[cellId]] = piece;
}
function setupAtkDef(g) {
  const atk = g.pieces.find(p => p.side === 1 && p.kind === 'gongbing' && p.alive);
  const def = g.pieces.find(p => p.side === 2 && p.alive && !p.hasMoved && g.board.cells[g.board.idx[p.cell]].owner === 2 && g.board.cells[g.board.idx[p.cell]].row === 1 && p.kind !== 'zhadan' && p.kind !== 'dilei' && p.kind !== 'junqi');
  if (!atk || !def) throw new Error('setup pieces missing');
  return { atk, def };
}

/* 1. 目标兵种公开约束判断 */
{
  const g = newGame(); const { atk, def } = setupAtkDef(g);
  const it = ctx.__gameBuildIntel(g, 1);
  ok(!ctx.__gameTargetCanBeKind(g, it, def, 'dilei') && !ctx.__gameTargetCanBeKind(g, it, def, 'zhadan') && !ctx.__gameTargetCanBeKind(g, it, def, 'junqi'), 'row1_unmoved_target_no_special');
  ok(ctx.__gameTargetCanBeKind(g, it, def, 'gongbing') || ctx.__gameTargetCanBeKind(g, it, def, 'paizhang'), 'row1_target_allows_ordinary');
  const row5 = g.pieces.find(p => p.side === 2 && p.alive && !p.hasMoved && g.board.cells[g.board.idx[p.cell]].owner === 2 && g.board.cells[g.board.idx[p.cell]].row === 5);
  ok(ctx.__gameTargetCanBeKind(g, it, row5, 'dilei'), 'row5_unmoved_can_be_mine');
  def.hasMoved = true;
  const itMoved1 = ctx.__gameBuildIntel(g, 1);
  ok(ctx.__gameTargetCanBeKind(g, itMoved1, def, 'zhadan') && !ctx.__gameTargetCanBeKind(g, itMoved1, def, 'dilei'), 'moved_target_can_be_bomb_not_mine');
}

/* 2. 白送工兵判定（对应第18/30步：第一排未动普通子） */
{
  const g = newGame(); const { atk, def } = setupAtkDef(g);
  place(g, atk, 's0r1c1'); // 清出起点，目标保留在其第一排原位
  const it = ctx.__gameBuildIntel(g, 1);
  const m = { from: atk.cell, to: def.cell };
  ok(ctx.__gameWastefulEngineerAttack(g, 1, it, m) === true, 'row1_ordinary_engineer_attack_is_wasteful');
  ok(ctx.__gameUnsafeAiMove(g, 1, it, m) === 'wasteful_engineer', 'unsafe_reason_wasteful');
  // 目标若已移动：可能是炸弹，允许换炸
  def.hasMoved = true;
  const itMoved = ctx.__gameBuildIntel(g, 1);
  ok(ctx.__gameWastefulEngineerAttack(g, 1, itMoved, m) === false, 'moved_target_may_be_bomb_not_wasteful');
  // 目标在最后两排未动：可能地雷，允许排雷
  def.hasMoved = false; def.cell = 's2r5c1'; clearCell(g, 's2r5c1'); g.occ[g.board.idx['s2r5c1']] = def;
  const itRow5 = ctx.__gameBuildIntel(g, 1);
  ok(ctx.__gameWastefulEngineerAttack(g, 1, itRow5, { from: atk.cell, to: def.cell }) === false, 'row5_target_may_be_mine_not_wasteful');
}

/* 3. 未暴露工兵的铁路拐弯风险 */
{
  const g = newGame(); const { atk, def } = setupAtkDef(g);
  place(g, atk, 's0r1c1'); clearCell(g, 's0r2c5');
  ok(ctx.__gameMoveNeedsRailTurn(g.board, 's0r1c1', 's0r2c5') === true, 'test_pair_is_rail_turn');
  const it = ctx.__gameBuildIntel(g, 1);
  const mTurn = { from: 's0r1c1', to: 's0r2c5' };
  ok(ctx.__gameEngineerExposureRisk(g, 1, it, mTurn) === true, 'unexposed_engineer_bare_turn_is_risky');
  // 目标可能排雷/换炸/扛旗 -> 有收益
  place(g, atk, 's0r1c1'); clearCell(g, 's2r1c1'); place(g, def, 's2r1c1'); def.hasMoved = false;
  // 用 s0r1c1 到 s2r1c1 的合法直线? 只要 __gameMoveNeedsRailTurn 为 true 才能测；改选终点为目标所在但先确认不是直连
  // 用 x-NE -> x-SW 这个明确拐弯路线，把 def 放到 x-SW（移动过则可能炸弹）
  place(g, atk, 'x-NE'); place(g, def, 'x-SW'); def.hasMoved = true;
  ok(ctx.__gameMoveNeedsRailTurn(g.board, 'x-NE', 'x-SW') === true, 'center_pair_is_rail_turn');
  const itBomb = ctx.__gameBuildIntel(g, 1);
  ok(ctx.__gameEngineerExposureRisk(g, 1, itBomb, { from: 'x-NE', to: 'x-SW' }) === false, 'turn_attack_may_be_bomb_has_benefit');
  // 空行营收益
  place(g, atk, 's0r1c1'); clearCell(g, 's0r2c2');
  const mCamp = { from: 's0r1c1', to: 's0r2c2' };
  const itCamp = ctx.__gameBuildIntel(g, 1);
  ok(ctx.__gameEngineerExposureRisk(g, 1, itCamp, mCamp) === false, 'turn_into_empty_camp_has_benefit');
  // 抢铁路枢纽收益：x-NE -> x-SW 空位（deg4）
  place(g, atk, 'x-NE'); clearCell(g, 'x-SW');
  const itHub = ctx.__gameBuildIntel(g, 1);
  ok(ctx.__gameEngineerExposureRisk(g, 1, itHub, mTurnCenter = { from: 'x-NE', to: 'x-SW' }) === false, 'turn_to_rail_hub_has_benefit');
  // 已经公开为工兵后不再重复计暴露：往历史补一条该子铁路拐弯记录
  place(g, atk, 's0r1c1');
  g.history.push({ type: 'move', seat: 1, from: 's0r1c1', to: 's0r2c5', pieceId: atk.id, moveNo: g.moveNo + 1, battle: null });
  const itExposed = ctx.__gameBuildIntel(g, 1);
  ok(!!itExposed.railEngineer[atk.id], 'history_marks_rail_engineer');
  ok(ctx.__gameEngineerExposureRisk(g, 1, itExposed, { from: 's0r1c1', to: 's0r2c5' }) === false, 'already_exposed_engineer_no_extra_risk');
}

/* 4. 已被披露为普通子的目标：工兵攻击同样属于白送 */
{
  const g = newGame();
  const atk = g.pieces.find(p => p.side === 1 && p.kind === 'gongbing' && p.alive);
  const def = g.pieces.find(p => p.side === 2 && p.alive && !p.hasMoved && g.board.cells[g.board.idx[p.cell]].owner === 2 && g.board.cells[g.board.idx[p.cell]].row === 1);
  // 模拟工兵攻击后阵亡披露：def 候选为 排长..司令
  def.inf = { allowedKinds: ['paizhang','lianzhang','yingzhang','tuanzhang','lvzhang','shizhang','junzhang','siling'], ordinary: true, notMine: true, notBomb: true, notFlag: true };
  place(g, atk, 's0r1c1');
  const it = ctx.__gameBuildIntel(g, 1);
  ok(ctx.__gameWastefulEngineerAttack(g, 1, it, { from: atk.cell, to: def.cell }) === true, 'disclosed_ordinary_target_is_wasteful');
}

/* 5. 选步入口集成：引擎给出被拦截候选时，桥接层会改用安全合法步 */
{
  function drop(gg, id) { const i = gg.board.idx[id]; if (gg.occ[i]) { gg.occ[i].cell = null; gg.occ[i].alive = false; gg.occ[i] = null; } }
  // 5.1 白送工兵
  {
    const g = newGame(); const { atk, def } = setupAtkDef(g);
    g.occ[g.board.idx[atk.cell]] = null; drop(g, 'x-NE'); atk.cell = 'x-NE'; g.occ[g.board.idx['x-NE']] = atk; g.turnSeat = 1;
    const r = JSON.parse(ctx.__gameFinishAi({ engine: 'fenghuo', seat: 1, candidates: [{ label: '烽火', move: { from: 'x-NE', to: def.cell } }], asyncErr: null }));
    const tr = ctx.__GAME.aiTrace[ctx.__GAME.aiTrace.length - 1];
    ok(r.ok && tr && !(tr.from === 'x-NE' && tr.to === def.cell) && tr.label.indexOf('补步') >= 0, 'finish_rejects_wasteful_engineer_candidate', tr);
  }
  // 5.2 未暴露工兵无收益铁路拐弯
  {
    const g = newGame(); const atk = g.pieces.find(p => p.side === 1 && p.kind === 'gongbing' && p.alive);
    g.occ[g.board.idx[atk.cell]] = null;
    ['s0r1c1','s0r1c2','s0r1c3','s0r1c4','s0r1c5','s0r2c5'].forEach(id => drop(g, id));
    atk.cell = 's0r1c1'; g.occ[g.board.idx['s0r1c1']] = atk; g.turnSeat = 1;
    const lm = g.movesForTurn(); const has = lm.find(m => m.from === 's0r1c1' && m.to === 's0r2c5');
    ok(!!has, 'integration_turn_candidate_is_legal');
    const r = JSON.parse(ctx.__gameFinishAi({ engine: 'fenghuo', seat: 1, candidates: [{ label: '烽火', move: { from: 's0r1c1', to: 's0r2c5' } }], asyncErr: null }));
    const tr = ctx.__GAME.aiTrace[ctx.__GAME.aiTrace.length - 1];
    ok(r.ok && tr && !(tr.from === 's0r1c1' && tr.to === 's0r2c5') && tr.label.indexOf('补步') >= 0, 'finish_rejects_bare_exposure_turn_candidate', tr);
  }
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
