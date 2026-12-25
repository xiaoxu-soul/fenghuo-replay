// 全量回放状态自检：每局算到末步，核对无异常、伤亡/在盘棋子数守恒
const fs = require('fs'); const path = require('path');
const E = require('../src/engine.js');
const ROOT = 'C:\\Users\\xiaox\\Desktop\\军旗\\高手对局实例';
const rows1 = fs.readFileSync(path.join(ROOT, '00_联众jqh走子解码.jsonl'), 'utf8').split(/\r?\n/).filter(Boolean).map(l => JSON.parse(l));
const rows2 = fs.readFileSync(path.join(ROOT, '00_QQjgs走子解码.jsonl'), 'utf8').split(/\r?\n/).filter(Boolean).map(l => JSON.parse(l));
let bad = 0, warn = 0, total = 0;
function check(g, tag) {
  total++;
  const st = E.computeState(g, g.moves.length);
  let alive = 0; st.pieces.forEach(p => { if (p.alive && !p.dead) alive++; });
  let cas = 0; st.cas.forEach(c => cas += c.length);
  // 困毙者剩在盘上的棋子不算伤亡，因此 cas + alive ≤ 100；正常情况下相等
  if (st.warnings.length) { warn++; console.log('WARN', tag, g.filename, st.warnings.slice(0, 2)); }
  if (alive + cas > 100 || alive === 0 && cas === 0) { bad++; console.log('COUNT BAD', tag, g.filename, alive, cas); }
}
for (const r of rows1) { const fp = path.join(ROOT, r['文件']); let g; try { g = E.parseJQH(new Uint8Array(fs.readFileSync(fp)), path.basename(fp)); } catch (e) { bad++; continue; } check(g, 'jqh'); }
for (const r of rows2) { const fp = path.join(ROOT, r['文件']); let g; try { g = E.parseJGS(new Uint8Array(fs.readFileSync(fp)), path.basename(fp)); } catch (e) { bad++; continue; } check(g, 'jgs'); }
console.log('total', total, 'warn', warn, 'bad', bad);