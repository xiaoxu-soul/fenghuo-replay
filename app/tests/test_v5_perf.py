#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, os, subprocess, time, urllib.request, urllib.parse, glob, base64
import websocket
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(ROOT, 'dist', '四国军棋复盘.html')
PORT = 9345
proc = subprocess.Popen(['chromium','--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=%d'%PORT,'--user-data-dir='+os.path.join(ROOT,'..','.chromeprof_v5perf'),'--remote-allow-origins=*','--allow-file-access-from-files','--window-size=1200,730','about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def hj(p):
    return json.loads(urllib.request.urlopen('http://127.0.0.1:%d%s'%(PORT,p),timeout=3).read().decode())
try:
    for _ in range(80):
        try:
            ts=hj('/json')
            if ts: break
        except Exception: time.sleep(.2)
    pg=[t for t in ts if t.get('type')=='page'][0]
    ws=websocket.create_connection(pg['webSocketDebuggerUrl'],timeout=60)
    seq=0
    def send(m,p=None):
        global seq
        seq+=1; mid=seq
        ws.send(json.dumps({'id':mid,'method':m,'params':p or {}}))
        while True:
            d=json.loads(ws.recv())
            if d.get('id')==mid:
                if 'error' in d: raise RuntimeError('%s %s'%(m,d['error']))
                return d.get('result',{})
    def ev(e):
        r=send('Runtime.evaluate',{'expression':e,'returnByValue':True,'awaitPromise':True})
        if 'exceptionDetails' in r: raise RuntimeError(json.dumps(r['exceptionDetails'],ensure_ascii=False)[:500])
        return r.get('result',{}).get('value')
    def wf(e,t=180):
        t0=time.time()
        while time.time()-t0<t:
            try:
                if ev(e): return True
            except Exception: pass
            time.sleep(.25)
        raise TimeoutError(e)
    send('Page.enable'); send('Runtime.enable'); send('DOM.enable')
    send('Emulation.setDeviceMetricsOverride',{'width':1200,'height':730,'deviceScaleFactor':1,'mobile':False})
    send('Page.navigate',{'url':'file://'+urllib.parse.quote(HTML)})
    wf('document.readyState==="complete"'); wf('document.readyState==="complete" && !!document.getElementById("fileInput")')
    time.sleep(1.0)
    ev('''window.__hb={max:0,last:performance.now(),n:0}; window.__hbi=setInterval(function(){var t=performance.now();var g=t-__hb.last;if(g>__hb.max)__hb.max=g;__hb.last=t;__hb.n++;},30);''')
    files=sorted(glob.glob(os.path.abspath(os.path.join(ROOT,'..','testdata3000a','*.jqh'))))
    print('files',len(files))
    obj=send('Runtime.evaluate',{'expression':'document.getElementById("fileInput")'})['result']['objectId']
    t0=time.time()
    send('DOM.setFileInputFiles',{'files':files,'objectId':obj})
    print('setFileInputFiles returned after %.2fs'%(time.time()-t0))
    wf('document.getElementById("libProgText") && document.getElementById("libProgText").textContent.indexOf("导入完成")>=0',240)
    t1=time.time()
    print('import total %.2fs'%(t1-t0))
    print('prog:',ev('document.getElementById("libProgText").textContent'))
    print('badge:',ev('document.getElementById("libBadge").textContent'))
    print('rows in DOM:',ev('document.querySelectorAll("#libList .lib-row").length'))
    print('foot:',ev('document.getElementById("libFoot").textContent'))
    print('max main-thread heartbeat gap ms:',ev('Math.round(__hb.max)'), 'ticks', ev('__hb.n'))
    print('heap MB:',ev('performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576) : -1'))
    # new v3.2: stats over 3000
    ev('window.__hb.max=0; window.__hb.last=performance.now();')
    ev('document.getElementById("btnLibrary").click()'); time.sleep(.6)
    t5=time.time(); ev('document.getElementById("libStats").click()')
    wf('document.getElementById("statsModal") && !document.getElementById("statsModal").classList.contains("hidden") && document.querySelectorAll("#statsPlayers tbody tr").length>0',30)
    print('stats open %.2fs'%(time.time()-t5),'player rows',ev('document.querySelectorAll("#statsPlayers tbody tr").length'),'forms rows',ev('document.querySelectorAll("#statsForms .form-row").length'),'summary',ev('Array.from(document.querySelectorAll("#statsSummary .stat-chip")).map(e=>e.textContent.replace(/\\s+/g," "))'))
    print('stats heartbeat max gap ms:',ev('Math.round(__hb.max)'))
    ev('document.querySelector("#statsModal [data-close]").click()'); time.sleep(.2)
    ev('window.__hb.max=0; window.__hb.last=performance.now();')
    t6=time.time(); ev('document.querySelector("#libSpacer .lib-row").click()')
    wf('document.getElementById("library").classList.contains("hidden")',10)
    print('open game %.2fs'%(time.time()-t6))
    wf('document.getElementById("hintCount") && document.getElementById("hintCount").textContent !== "…"',15)
    print('hint ready %.2fs'%(time.time()-t6),'hints',ev('document.getElementById("hintCount").textContent'),'heartbeat max gap ms:',ev('Math.round(__hb.max)'),'status',ev('document.getElementById("statusLine").textContent'))
    # scroll bottom
    t2=time.time()
    ev('''(function(){var l=document.getElementById("libList"); l.scrollTop=l.scrollHeight; l.dispatchEvent(new Event("scroll"));})()''')
    time.sleep(.3)
    print('after scroll bottom rows DOM:',ev('document.querySelectorAll("#libList .lib-row").length'),'first/last y:',ev('Array.from(document.querySelectorAll("#libList .lib-row")).map(r=>r.style.top).slice(0,2).join(",")'))
    print('last row title:',ev('document.querySelector("#libList .lib-row:last-child .lib-row-title").textContent'))
    # search
    ev('''(function(){var i=document.getElementById("libSearch"); i.value="gon987"; i.dispatchEvent(new Event("input"));})()''')
    time.sleep(.35)
    print('search foot:',ev('document.getElementById("libFoot").textContent'),'dom rows',ev('document.querySelectorAll("#libList .lib-row").length'))
    ev('''(function(){var i=document.getElementById("libSearch"); i.value=""; i.dispatchEvent(new Event("input"));})()''')
    time.sleep(.35)
    # sort title timing
    t3=time.time(); ev('''(function(){var s=document.getElementById("libSort"); s.value="title"; s.dispatchEvent(new Event("change"));})()'''); time.sleep(.3)
    print('sort title done foot:',ev('document.getElementById("libFoot").textContent')[:60])
    # click first row open (should be fast)
    t4=time.time(); ev('document.querySelector("#libList .lib-row").click()')
    wf('document.getElementById("library").classList.contains("hidden")',10)
    print('open game %.2fs'%(time.time()-t4),'sub:',ev('document.getElementById("subTitle").textContent'))
    print('final heartbeat max gap ms:',ev('Math.round(__hb.max)'))
    ws.close()
finally:
    proc.terminate()
    try: proc.wait(timeout=5)
    except Exception: proc.kill()