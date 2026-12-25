// 校验 engine.js 解码结果与既有 Python 版 JSONL 是否逐条一致
const fs = require('fs');
const path = require('path');
const E = require('../src/engine.js');
const ROOT = 'C:\\Users\\xiaox\\Desktop\\军旗\\高手对局实例';

const UNI2JQH = { 1: 10, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, 10: 12, 11: 11, 12: 9 };
const UNI2QQ = { 1: 5, 2: 6, 3: 7, 4: 8, 5: 9, 6: 10, 7: 11, 8: 12, 9: 13, 10: 4, 11: 3, 12: 2 };
const seat2jqh = s => s === 0 ? 0 : 4 - s;

function loadJSONL(p) { return fs.readFileSync(p, 'utf8').split(/\r?\n/).filter(Boolean).map(l => JSON.parse(l)); }

function compareJQH() {
  const rows = loadJSONL(path.join(ROOT, '00_联众jqh走子解码.jsonl'));
  let bad = 0, partial = 0, totalMoves = 0;
  for (const r of rows) {
    const fp = path.join(ROOT, r['文件']);
    let g;
    try { g = E.parseJQH(new Uint8Array(fs.readFileSync(fp)), path.basename(fp)); }
    catch (e) { console.log('PARSE ERR', r['文件'], e.message); bad++; continue; }
    const exp = r['走子'];
    const got = g.moves;
    if (r['解析'] !== 'ok') partial++;
    if (exp.length !== got.length) { console.log('LEN MISMATCH', r['文件'], exp.length, got.length, g.warnings); bad++; continue; }
    let ok = true;
    for (let i = 0; i < exp.length; i++) {
      const e = exp[i], m = got[i];
      const conv = [m.rec, seat2jqh(m.seat), UNI2JQH[m.type], m.fx, m.fy, m.tx, m.ty, m.code,
        m.def ? seat2jqh(m.def.seat) : -1, m.def ? UNI2JQH[m.def.type] : -1];
      if (JSON.stringify(e) !== JSON.stringify(conv)) { ok = false; console.log('DIFF', r['文件'], i, e, conv); break; }
    }
    if (!ok) bad++; else totalMoves += got.length;
  }
  console.log(`[JQH] rows=${rows.length} bad=${bad} partial=${partial} movesCompared=${totalMoves}`);
  return bad;
}

function compareJGS() {
  const rows = loadJSONL(path.join(ROOT, '00_QQjgs走子解码.jsonl'));
  let bad = 0, totalMoves = 0;
  for (const r of rows) {
    const fp = path.join(ROOT, r['文件']);
    let g;
    try { g = E.parseJGS(new Uint8Array(fs.readFileSync(fp)), path.basename(fp)); }
    catch (e) { console.log('PARSE ERR', r['文件'], e.message); bad++; continue; }
    const exp = r['走子'], got = g.moves;
    if (exp.length !== got.length) { console.log('LEN MISMATCH', r['文件'], exp.length, got.length, g.warnings); bad++; continue; }
    let ok = true;
    for (let i = 0; i < exp.length; i++) {
      const e = exp[i], m = got[i];
      const conv = [m.rec, m.seat, UNI2QQ[m.type], m.fx, m.fy, m.tx, m.ty, m.code,
        m.def ? m.def.seat : -1, m.def ? UNI2QQ[m.def.type] : -1];
      if (JSON.stringify(e) !== JSON.stringify(conv)) { ok = false; console.log('DIFF', r['文件'], i, e, conv); break; }
    }
    // 终局
    const expEnd = r['终局'];
    const w1 = JSON.stringify((expEnd['胜方颜色'] || null));
    const w2 = JSON.stringify((g.end.winners || null));
    if (expEnd['胜方颜色'] && w1 !== w2) { ok = false; console.log('WIN DIFF', r['文件'], expEnd, g.end); }
    if (!ok) bad++; else totalMoves += got.length;
  }
  console.log(`[JGS] rows=${rows.length} bad=${bad} movesCompared=${totalMoves}`);
  return bad;
}

function testState() {
  // 用一局 jqh 和一局 jgs 测试回放状态：步数推进、阵亡统计
  const p1 = path.join(ROOT, '1_双明手\\联众jqh\\20050916_胜_181步_jq200591807190514429.jqh');
  if (fs.existsSync(p1)) {
    const g = E.parseJQH(new Uint8Array(fs.readFileSync(p1)), path.basename(p1));
    const st = E.computeState(g, g.moves.length);
    console.log('state jqh', g.moveTotal, st.step, st.status.join(','), st.cas.map(c => c.length).join(','), st.warnings);
  }
  const rows = loadJSONL(path.join(ROOT, '00_QQjgs走子解码.jsonl'));
  for (const r of rows.slice(0, 3)) {
    const fp = path.join(ROOT, r['文件']);
    const g = E.parseJGS(new Uint8Array(fs.readFileSync(fp)), path.basename(fp));
    const st = E.computeState(g, g.moves.length);
    console.log('state jgs', g.moveTotal, st.step, st.status.join(','), st.cas.map(c => c.length).join(','), st.warnings, E.endText(g));
  }
}
const bad = compareJQH() + compareJGS();
testState();
process.exit(bad ? 1 : 0);