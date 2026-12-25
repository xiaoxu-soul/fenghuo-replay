// 用 CDP 驱动无头 Edge 对单文件页面做交互截图测试
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const html = process.argv[2] || 'C:\\Users\\xiaox\\Desktop\\军旗\\复盘软件\\dist\\四国军棋复盘.html';
const outDir = process.argv[3] || path.join(os.tmpdir(), 'jq_ui');
fs.mkdirSync(outDir, { recursive: true });
const port = 9300 + Math.floor(Math.random() * 400);
const ud = path.join(os.tmpdir(), 'edge_cdp_jq_' + Date.now());
const url = 'file:///' + html.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/');
const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${ud}`, `--remote-debugging-port=${port}`, '--window-size=1600,980', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, mid = 0; const pending = new Map();
async function connect() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await r.json();
      const pg = list.find(x => x.type === 'page');
      if (pg) {
        ws = new WebSocket(pg.webSocketDebuggerUrl);
        await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
        ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); clearTimeout(p.tm); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } };
        ws.onclose = ev => { console.error('WS CLOSED', ev.code, ev.reason); for (const [, p] of pending) { p.rej(new Error('ws closed')); } pending.clear(); };
        ws.onerror = ev => console.error('WS ERROR');
        return;
      }
      if (!pg) console.log('no page target yet', list.map(x => x.type + ':' + x.url).join(' | '));
    } catch (e) { }
    await sleep(250);
  }
  throw new Error('cannot connect edge');
}
function send(method, params = {}) { return new Promise((res, rej) => { const id = ++mid; const tm = setTimeout(() => { pending.delete(id); rej(new Error('CDP timeout: ' + method)); }, 15000); pending.set(id, { res, rej, tm }); ws.send(JSON.stringify({ id, method, params })); }); }
async function evalJS(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('JS ERR: ' + JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails));
  return r.result.value;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  const f = path.join(outDir, name + '.png');
  fs.writeFileSync(f, Buffer.from(r.data, 'base64'));
  console.log('shot', f);
}
try {
  await connect();
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url });
  await sleep(1500);
  console.log('title:', await evalJS('document.title'));
  console.log('rec:', await evalJS('document.getElementById("recNow").textContent + "/" + document.getElementById("recTotal").textContent'));
  console.log('sub:', await evalJS('document.getElementById("subTitle").textContent'));
  await shot('01_initial_jgs');

  // 测试非法/合法操作序列
  await evalJS(`document.getElementById('btnNext').click(); document.getElementById('btnNext').click(); document.getElementById('btnNext').click();`);
  await sleep(600);
  console.log('after 3 next:', await evalJS('document.getElementById("recNow").textContent'), await evalJS('document.getElementById("rawBox").innerText'));
  await shot('02_jgs_step3');

  // 点明牌：橙方卡片
  await evalJS(`document.querySelector('.pcard[data-seat="0"] .pname').click();`);
  await sleep(350);
  // 连续推进到第 80 步（用 range 跳）
  await evalJS(`(()=>{const r=document.getElementById('rangeStep'); r.value=90; r.dispatchEvent(new Event('input'));})()`);
  await sleep(350);
  await evalJS(`document.querySelector('.pcard[data-seat="1"] .pname').click(); document.querySelector('.pcard[data-seat="2"] .pname').click();`);
  await sleep(350);
  console.log('at 90:', await evalJS('document.getElementById("statusLine").innerText'));
  await shot('03_jgs_step90_revealed');

  // 旋转
  await evalJS(`document.getElementById('rotateBtn').click();`);
  await sleep(350);
  console.log('rot bottom:', await evalJS('document.getElementById("bottomNow").textContent'));
  await shot('04_jgs_rotated');

  // 末步
  await evalJS(`document.getElementById('btnLast').click();`);
  await sleep(350);
  console.log('end:', await evalJS('document.getElementById("statusLine").innerText'), '|', await evalJS('document.getElementById("endBox").innerText'));
  await shot('05_jgs_end');

  // 标注输入
  await evalJS(`(()=>{const t=document.getElementById('annInput'); t.focus(); t.value='这一步绿方阵亡，注意司令位置'; t.dispatchEvent(new Event('input')); t.dispatchEvent(new Event('change')); t.blur();})()`);
  await sleep(200);
  console.log('ann badge:', await evalJS('document.getElementById("annBadge").style.display'));
  await evalJS(`document.getElementById('btnUndoAnn').click();`);
  await sleep(150);
  console.log('after undo ann value:', JSON.stringify(await evalJS('document.getElementById("annInput").value')));
  await evalJS(`document.getElementById('btnRedoAnn').click();`);
  await sleep(150);
  console.log('after redo ann value:', JSON.stringify(await evalJS('document.getElementById("annInput").value')));
  await shot('06_jgs_end_annotated');

  // 载入联众示例
  await evalJS(`document.getElementById('btnSampleJQH').click();`);
  await sleep(700);
  console.log('jqh sub:', await evalJS('document.getElementById("subTitle").textContent'));
  console.log('jqh rec:', await evalJS('document.getElementById("recNow").textContent + "/" + document.getElementById("recTotal").textContent'));
  await shot('07_jqh_initial');
  await evalJS(`(()=>{const r=document.getElementById('rangeStep'); r.value=60; r.dispatchEvent(new Event('input'));})()`);
  await sleep(300);
  await evalJS(`document.querySelectorAll('.pcard').forEach(c=>c.querySelector('.pname').click());`);
  await sleep(350);
  console.log('jqh at 60:', await evalJS('document.getElementById("statusLine").innerText'));
  await shot('08_jqh_step60_revealed');
  await evalJS(`document.getElementById('btnLast').click();`);
  await sleep(350);
  console.log('jqh end:', await evalJS('document.getElementById("statusLine").innerText'), '|', await evalJS('document.getElementById("endBox").innerText'));
  await shot('09_jqh_end');

  // 多文件下拉（两个示例 → 应有 2 项）
  console.log('games:', await evalJS('document.getElementById("selGame").options.length'), await evalJS('document.getElementById("selGame").style.display'));

  // 通过真实 file input 载入两个外部文件（不同玩法目录）
  const f1 = 'C:\\Users\\xiaox\\Desktop\\军旗\\高手对局实例\\3_未标注玩法\\QQjgs\\' + fs.readdirSync('C:\\Users\\xiaox\\Desktop\\军旗\\高手对局实例\\3_未标注玩法\\QQjgs').find(x => x.endsWith('.jgs'));
  const f2dir = 'C:\\Users\\xiaox\\Desktop\\军旗\\高手对局实例\\2_四暗（标准暗棋）\\联众jqh';
  const f2 = path.join(f2dir, fs.readdirSync(f2dir).find(x => x.endsWith('.jqh')));
  await send('DOM.enable');
  let doc = await send('DOM.getDocument');
  let q = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#fileInput' });
  await send('DOM.setFileInputFiles', { nodeId: q.nodeId, files: [f1, f2] });
  await sleep(1200);
  console.log('after file input games:', await evalJS('document.getElementById("selGame").options.length'));
  console.log('loaded sub:', await evalJS('document.getElementById("subTitle").textContent'));
  console.log('loaded rec:', await evalJS('document.getElementById("recNow").textContent + "/" + document.getElementById("recTotal").textContent'));
  await shot('10_loaded_external_jqh');

  // 播放测试
  await evalJS(`document.getElementById('btnFirst').click(); document.getElementById('selSpeed').value='200'; document.getElementById('selSpeed').dispatchEvent(new Event('change')); document.getElementById('btnPlay').click();`);
  await sleep(1300);
  console.log('after play recNow:', await evalJS('document.getElementById("recNow").textContent'), 'btn:', await evalJS('document.getElementById("btnPlay").textContent'));
  await evalJS(`document.getElementById('btnPlay').click();`);
} catch (e) {
  console.error('FAILED', e);
  process.exitCode = 1;
} finally {
  try { ws && ws.close(); } catch (e) { }
  proc.kill();
}