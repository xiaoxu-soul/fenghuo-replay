#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, os, subprocess, time, urllib.request, urllib.parse, base64
import websocket
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(ROOT, 'dist', '四国军棋复盘.html')
PORT = 9337
prof = os.path.abspath(os.path.join(ROOT, '..', '.chromeprof_v4'))
proc = subprocess.Popen(['chromium','--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=%d'%PORT,'--user-data-dir='+prof,'--remote-allow-origins=*','--allow-file-access-from-files','--window-size=1200,730','about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(80):
        try:
            ts=json.loads(urllib.request.urlopen('http://127.0.0.1:%d/json'%PORT,timeout=3).read().decode())
            if ts: break
        except Exception: time.sleep(.2)
    pg=[t for t in ts if t.get('type')=='page'][0]
    ws=websocket.create_connection(pg['webSocketDebuggerUrl'],timeout=30); seq=0; events=[]
    def send(m,p=None):
        global seq
        seq+=1; mid=seq; ws.send(json.dumps({'id':mid,'method':m,'params':p or {}}))
        while True:
            d=json.loads(ws.recv())
            if d.get('id')==mid:
                if 'error' in d: raise RuntimeError(d['error'])
                return d.get('result',{})
            events.append(d)
    def ev(e):
        r=send('Runtime.evaluate',{'expression':e,'returnByValue':True,'awaitPromise':True})
        if 'exceptionDetails' in r: raise RuntimeError(json.dumps(r['exceptionDetails'],ensure_ascii=False)[:800])
        return r.get('result',{}).get('value')
    def wf(e,t=30):
        t0=time.time()
        while time.time()-t0<t:
            try:
                if ev(e): return True
            except Exception: pass
            time.sleep(.15)
        raise TimeoutError(e)
    def shot(name):
        r=send('Page.captureScreenshot',{'format':'png'})
        open(os.path.join(ROOT,'shots',name),'wb').write(base64.b64decode(r['data']))
    send('Page.enable'); send('Runtime.enable'); send('DOM.enable')
    send('Emulation.setDeviceMetricsOverride',{'width':1200,'height':730,'deviceScaleFactor':1,'mobile':False})
    send('Page.navigate',{'url':'file://'+urllib.parse.quote(HTML)})
    wf('document.readyState==="complete" && !!document.getElementById("fileInput")'); time.sleep(1.0)
    print('desktop compact?', ev('document.documentElement.classList.contains("compact")'))
    print('initial labels:', ev('Array.from(document.querySelectorAll("#piecesLayer .piece")).filter(e=>e.textContent.trim()).length'))
    print('reveal btn:', ev('document.getElementById("btnRevealAll").textContent.trim()'), ev('document.getElementById("btnRevealAll").classList.contains("active")'))
    # toggle reveal all
    ev('document.getElementById("btnRevealAll").click()'); time.sleep(2.35)
    print('after reveal:', ev('document.getElementById("btnRevealAll").textContent.trim()'), ev('document.getElementById("btnRevealAll").classList.contains("active")'), 'labels:', ev('Array.from(document.querySelectorAll("#piecesLayer .piece")).filter(e=>e.textContent.trim()).length'))
    print('sample labels:', ev('Array.from(document.querySelectorAll("#piecesLayer .piece")).filter(e=>e.textContent.trim()).slice(0,6).map(e=>e.textContent)'))
    # step one to show move arrow
    ev('document.getElementById("btnNext").click()'); time.sleep(.7)
    print('status:', ev('document.getElementById("statusLine").textContent'))
    print('raw:', ev('document.getElementById("rawBox").textContent'))
    print('moveLayer children:', ev('document.getElementById("moveLayer").children.length'))
    shot('v4_desktop_reveal_step.png')
    # rules modal
    ev('document.getElementById("rulesToggle").click()'); time.sleep(.25)
    print('rules open:', ev('!document.getElementById("rulesModal").classList.contains("hidden")'))
    shot('v4_desktop_rules.png')
    ev('document.getElementById("rulesClose").click()'); time.sleep(.2)
    print('rules closed:', ev('document.getElementById("rulesModal").classList.contains("hidden")'))
    # toggle reveal off restore
    ev('document.getElementById("btnRevealAll").click()'); time.sleep(.25)
    print('restored labels:', ev('Array.from(document.querySelectorAll("#piecesLayer .piece")).filter(e=>e.textContent.trim()).length'), 'btn:', ev('document.getElementById("btnRevealAll").textContent.trim()'))
    # compact
    send('Emulation.setDeviceMetricsOverride',{'width':800,'height':380,'deviceScaleFactor':2,'mobile':True})
    send('Page.reload'); time.sleep(1.5)
    wf('document.readyState==="complete" && !!document.getElementById("fileInput")'); time.sleep(.8)
    print('compact?', ev('document.documentElement.classList.contains("compact")'))
    ev('document.getElementById("btnRevealAll").click()'); time.sleep(2.35)
    ev('document.getElementById("btnNext").click()'); time.sleep(.7)
    print('compact reveal labels:', ev('Array.from(document.querySelectorAll("#piecesLayer .piece")).filter(e=>e.textContent.trim()).length'), 'sample:', ev('Array.from(document.querySelectorAll("#piecesLayer .piece")).filter(e=>e.textContent.trim()).slice(0,6).map(e=>e.textContent)'))
    print('compact moveLayer:', ev('document.getElementById("moveLayer").children.length'))
    shot('v4_compact_reveal_step.png')
    ev('document.getElementById("rulesToggle").click()'); time.sleep(.25)
    shot('v4_compact_rules.png')
    ev('document.getElementById("rulesClose").click()'); time.sleep(.15)
    # topbar overflow check
    print('topbar overflow:', ev('(function(){var t=document.getElementById("topbar"); return {sw:t.scrollWidth,cw:t.clientWidth,actions:document.querySelector(".top-actions").getBoundingClientRect().toJSON()};})()'))
    print('exceptions:', [e for e in events if e.get('method')=='Runtime.exceptionThrown'][:3])
    ws.close()
finally:
    proc.terminate()
    try: proc.wait(timeout=5)
    except Exception: proc.kill()
