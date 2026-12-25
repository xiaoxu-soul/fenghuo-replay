// v2 UI 交互测试：1200×730 视口、固定舞台、按参考截图布局
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const html = process.argv[2] || 'C:\\Users\\xiaox\\Desktop\\军旗\\复盘软件\\dist\\四国军棋复盘.html';
const outDir = process.argv[3] || path.join(os.tmpdir(), 'jq_ui_v2');
fs.mkdirSync(outDir, { recursive: true });
const port = 9500 + Math.floor(Math.random() * 300);
const ud = path.join(os.tmpdir(), 'edge_cdp_jq_' + Date.now());
const url = 'file:///' + html.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/');
const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${ud}`, `--remote-debugging-port=${port}`, '--window-size=1400,900', 'about:blank'], { stdio: 'ignore' });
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
        ws.onclose = () => { for (const [, p] of pending) p.rej(new Error('ws closed')); pending.clear(); };
        return;
      }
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
const log = (...a) => console.log(...a);
try {
  await connect();
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 730, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(1500);
  log('title:', await evalJS('document.title'));
  log('viewport:', await evalJS('innerWidth+"x"+innerHeight+" scale="+document.getElementById("stage").style.transform'));
  log('rec:', await evalJS('document.getElementById("recNow").textContent + "/" + document.getElementById("recTotal").textContent'));
  log('sub:', await evalJS('document.getElementById("subTitle").textContent'));
  log('cas boxes:', await evalJS('[...document.querySelectorAll(".cas-box")].map(b=>{const r=b.getBoundingClientRect();return b.className+"@"+Math.round(r.left)+","+Math.round(r.top)+" "+Math.round(r.width)+"x"+Math.round(r.height)}).join(" | ")'));
  log('panels:', await evalJS('["leftPanel","board","rightPanel"].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return id+"@"+Math.round(r.left)+","+Math.round(r.top)+" "+Math.round(r.width)+"x"+Math.round(r.height)}).join(" | ")'));
  log('piece sample:', await evalJS('(()=>{const els=[...document.querySelectorAll(".piece")].filter(e=>!e.classList.contains("dead"));return els.length+" pieces; "+els.slice(0,3).map(e=>{const r=e.getBoundingClientRect();return e.dataset.id+"@"+Math.round(r.left)+","+Math.round(r.top)+" "+Math.round(r.width)+"x"+Math.round(r.height)}).join(" | ")} )()'));
  log('overlaps:', await evalJS('(()=>{const els=[...document.querySelectorAll(".piece")].filter(e=>!e.classList.contains("dead"));let n=0;for(let i=0;i<els.length;i++)for(let j=i+1;j<els.length;j++){const a=els[i].getBoundingClientRect(),b=els[j].getBoundingClientRect();if(a.left<b.right-0.5&&b.left<a.right-0.5&&a.top<b.bottom-0.5&&b.top<a.bottom-0.5)n++;}return n})()'));
  await shot('01_initial_jgs');

  // 下一步×3
  await evalJS(`document.getElementById('btnNext').click(); document.getElementById('btnNext').click(); document.getElementById('btnNext').click();`);
  await sleep(650);
  log('after 3 next:', await evalJS('document.getElementById("recNow").textContent'), '|', await evalJS('document.getElementById("rawBox").innerText'));
  log('phase:', await evalJS('document.getElementById("phasePill").textContent'));
  await shot('02_jgs_step3');

  // 跳到 90，双击紫/绿卡明牌
  await evalJS(`(()=>{const r=document.getElementById('rangeStep'); r.value=90; r.dispatchEvent(new Event('input'));})()`);
  await sleep(250);
  await evalJS(`['1','2'].forEach(s=>document.querySelector('.pcard[data-seat="'+s+'"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})));`);
  await sleep(300);
  log('at 90:', await evalJS('document.getElementById("statusLine").innerText'));
  log('revealed cards:', await evalJS('[...document.querySelectorAll(".pcard")].map(c=>c.dataset.seat+":"+c.querySelector(".pmeta").textContent).join(" | ")'));
  await shot('03_jgs_step90_revealed');

  // 旋转
  await evalJS(`document.getElementById('rotateBtn').click();`);
  await sleep(350);
  log('rot bottom:', await evalJS('document.getElementById("bottomNow").textContent'));
  log('rot cards:', await evalJS('[...document.querySelectorAll(".pcard")].map(c=>c.querySelector(".pname").textContent).join(" | ")'));
  log('rot cas:', await evalJS('[...document.querySelectorAll(".cas-box")].map(b=>b.querySelector(".cas-title").textContent+"@"+b.style.left+","+b.style.top).join(" | ")'));
  await shot('04_jgs_rotated');
  await evalJS(`document.getElementById('rotateBtn').click();document.getElementById('rotateBtn').click();document.getElementById('rotateBtn').click();`);
  await sleep(200);

  // 末步
  await evalJS(`document.getElementById('btnLast').click();`);
  await sleep(350);
  log('end:', await evalJS('document.getElementById("statusLine").innerText'), '| pill:', await evalJS('document.getElementById("phasePill").textContent'));
  await shot('05_jgs_end');

  // 右键记号
  await evalJS(`(()=>{const els=[...document.querySelectorAll('.piece')].filter(e=>!e.classList.contains('dead'));els[5].dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));els[9].dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));})()`);
  await sleep(200);
  log('marked count:', await evalJS('document.querySelectorAll(".piece.marked").length'));

  // 人工伤亡（点击伤亡表第一格）
  await evalJS(`(()=>{const t=document.querySelector('.cas-tile'); if(t)t.click();})()`);
  await sleep(250);
  log('manual line:', await evalJS('document.getElementById("manualLine").innerText'));
  log('gray tiles:', await evalJS('document.querySelectorAll(".cas-tile.gray").length'));

  // 备注
  await evalJS(`(()=>{document.getElementById('noteToggle').click();const t=document.getElementById('annInput');t.value='这一步注意司令位置';t.dispatchEvent(new Event('input'));t.dispatchEvent(new Event('change'));t.blur();})()`);
  await sleep(200);
  log('note badge:', await evalJS('document.getElementById("noteBadge").style.display'));
  await shot('06_jgs_end_annotated');
  await evalJS(`document.getElementById('btnUndoAnn').click();`);
  await sleep(120);
  log('after undo note value:', JSON.stringify(await evalJS('document.getElementById("annInput").value')));
  await evalJS(`document.getElementById('btnRedoAnn').click();`);
  await sleep(120);
  log('after redo note value:', JSON.stringify(await evalJS('document.getElementById("annInput").value')));

  // 载入联众示例
  await evalJS(`(()=>{const s=document.getElementById('selSample'); s.value='jqh'; s.dispatchEvent(new Event('change'));})()`);
  await sleep(800);
  log('jqh sub:', await evalJS('document.getElementById("subTitle").textContent'));
  log('jqh rec:', await evalJS('document.getElementById("recNow").textContent + "/" + document.getElementById("recTotal").textContent'));
  await shot('07_jqh_initial');
  await evalJS(`(()=>{const r=document.getElementById('rangeStep'); r.value=60; r.dispatchEvent(new Event('input'));})()`);
  await sleep(300);
  await evalJS(`document.querySelectorAll('.pcard').forEach(c=>c.dispatchEvent(new MouseEvent('dblclick',{bubbles:true})));`);
  await sleep(350);
  log('jqh at 60:', await evalJS('document.getElementById("statusLine").innerText'));
  await shot('08_jqh_step60_revealed');
  await evalJS(`document.getElementById('btnLast').click();`);
  await sleep(350);
  log('jqh end:', await evalJS('document.getElementById("statusLine").innerText'));
  await shot('09_jqh_end');

  // 多文件下拉 & 真实 file input
  log('games:', await evalJS('document.getElementById("selGame").options.length'), await evalJS('document.getElementById("selGame").style.display'));
  const root = 'C:\\Users\\xiaox\\Desktop\\军旗\\高手对局实例';
  const d1 = path.join(root, '3_未标注玩法', 'QQjgs');
  const d2 = path.join(root, '2_四暗（标准暗棋）', '联众jqh');
  const f1 = path.join(d1, fs.readdirSync(d1).find(x => x.endsWith('.jgs')));
  const f2 = path.join(d2, fs.readdirSync(d2).find(x => x.endsWith('.jqh')));
  await send('DOM.enable');
  let doc = await send('DOM.getDocument');
  let q = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#fileInput' });
  await send('DOM.setFileInputFiles', { nodeId: q.nodeId, files: [f1, f2] });
  await sleep(1300);
  log('after file input games:', await evalJS('document.getElementById("selGame").options.length'));
  log('loaded sub:', await evalJS('document.getElementById("subTitle").textContent'));
  log('loaded rec:', await evalJS('document.getElementById("recNow").textContent + "/" + document.getElementById("recTotal").textContent'));
  await shot('10_loaded_external_jqh');

  // 播放
  await evalJS(`document.getElementById('btnFirst').click(); document.getElementById('selSpeed').value='130'; document.getElementById('selSpeed').dispatchEvent(new Event('change')); document.getElementById('btnPlay').click();`);
  await sleep(1000);
  log('after play recNow:', await evalJS('document.getElementById("recNow").textContent'), 'btn:', await evalJS('document.getElementById("btnPlay").textContent'));
  await evalJS(`document.getElementById('btnPlay').click();`);
} catch (e) {
  console.error('FAILED', e);
  process.exitCode = 1;
} finally {
  try { ws && ws.close(); } catch (e) { }
  proc.kill();
}