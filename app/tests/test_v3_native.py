#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, os, subprocess, time, urllib.request, urllib.parse, base64
import websocket
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(ROOT, 'dist', '四国军棋复盘.html')
PORT = 9336
prof = os.path.abspath(os.path.join(ROOT, '..', '.chromeprof_native'))
proc = subprocess.Popen(['chromium','--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=%d'%PORT,'--user-data-dir='+prof,'--remote-allow-origins=*','--allow-file-access-from-files','--window-size=800,380','about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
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
        if 'exceptionDetails' in r: raise RuntimeError(json.dumps(r['exceptionDetails'],ensure_ascii=False)[:600])
        return r.get('result',{}).get('value')
    def wf(e,t=30):
        t0=time.time()
        while time.time()-t0<t:
            try:
                if ev(e): return True
            except Exception: pass
            time.sleep(.15)
        raise TimeoutError(e)
    send('Page.enable'); send('Runtime.enable'); send('DOM.enable')
    send('Emulation.setDeviceMetricsOverride',{'width':800,'height':380,'deviceScaleFactor':2,'mobile':True})
    send('Page.addScriptToEvaluateOnNewDocument',{'source':'window.AndroidBridge={importFolder:function(){window.__folderClicked=true;}};'})
    send('Page.navigate',{'url':'file://'+urllib.parse.quote(HTML)})
    wf('document.readyState==="complete" && !!document.getElementById("fileInput")'); time.sleep(1.0)
    print('compact:', ev('document.documentElement.classList.contains("compact")'))
    print('initial lib hidden:', ev('document.getElementById("library").classList.contains("hidden")'))
    ev('document.getElementById("btnLibrary").click()'); time.sleep(.3)
    print('folder button visible:', ev('getComputedStyle(document.getElementById("libFolder")).display'), 'text:', ev('document.getElementById("libFolder").textContent'))
    ev('document.getElementById("libFolder").click()'); time.sleep(.1)
    print('native importFolder called:', ev('window.__folderClicked === true'))
    b64_jqh = base64.b64encode(open(os.path.join(ROOT,'samples_local','jqh_sample.jqh'),'rb').read()).decode()
    b64_jgs = base64.b64encode(open(os.path.join(ROOT,'samples_local','jgs_sample.jgs'),'rb').read()).decode()
    ev('window.__nativeImportStart && window.__nativeImportStart({total:2})')
    ev('window.__nativeBatch && window.__nativeBatch([{name:%s,b64:%s}])' % (json.dumps('乱七八糟_001.jqh'), json.dumps(b64_jqh)))
    ev('window.__nativeBatch && window.__nativeBatch([{name:%s,b64:%s}])' % (json.dumps('乱起名_jgs_02.jgs'), json.dumps(b64_jgs)))
    ev('window.__nativeImportDone && window.__nativeImportDone({total:2,failed:0})')
    wf('document.getElementById("libProgText").textContent.indexOf("导入完成")>=0',30); time.sleep(3.6)
    print('prog:', ev('document.getElementById("libProgText").textContent'))
    print('badge:', ev('document.getElementById("libBadge").textContent'))
    print('titles:', ev('Array.from(document.querySelectorAll("#libList .lib-row-title")).map(e=>e.textContent)'))
    print('subs:', ev('Array.from(document.querySelectorAll("#libList .lib-row-sub")).map(e=>e.textContent)'))
    r=send('Page.captureScreenshot',{'format':'png'})
    open(os.path.join(ROOT,'shots','v3_compact_library_android.png'),'wb').write(base64.b64decode(r['data']))
    # empty folder callback
    ev('window.__nativeImportStart({total:0}); window.__nativeEmptyImport();')
    print('empty hides progress:', ev('getComputedStyle(document.getElementById("libProgress")).display'))
    # click jgs row
    ev('''(function(){var rows=Array.from(document.querySelectorAll("#libList .lib-row")); var r=rows.find(x=>x.querySelector(".lib-ico").textContent==="Q"); if(r) r.click();})()''')
    wf('document.getElementById("library").classList.contains("hidden")',10); time.sleep(.4)
    print('jgs opened sub:', ev('document.getElementById("subTitle").textContent'), 'pieces:', ev('document.querySelectorAll("#piecesLayer .piece").length'))
    r=send('Page.captureScreenshot',{'format':'png'})
    open(os.path.join(ROOT,'shots','v3_compact_replay_jgs_android.png'),'wb').write(base64.b64decode(r['data']))
    # click btnOpen exists in compact?
    print('btnOpen visible:', ev('getComputedStyle(document.getElementById("btnOpen")).display'), 'library badge:', ev('document.getElementById("libBadge").textContent'))
    print('exceptions:', [e for e in events if e.get('method')=='Runtime.exceptionThrown'][:2])
    ws.close()
finally:
    proc.terminate()
    try: proc.wait(timeout=5)
    except Exception: proc.kill()