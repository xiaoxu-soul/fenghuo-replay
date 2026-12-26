#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, os, subprocess, time, urllib.request, base64, shutil, tempfile
import websocket
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(ROOT, 'dist', '烽火复盘.html')
PORT = 9456
prof = tempfile.mkdtemp(prefix='chromeprof_v528_')
proc = subprocess.Popen(['chromium','--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=%d'%PORT,'--user-data-dir='+prof,'--remote-allow-origins=*','--allow-file-access-from-files','--window-size=1200,900','about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    ts=[]
    for _ in range(80):
        try:
            ts=json.loads(urllib.request.urlopen('http://127.0.0.1:%d/json'%PORT,timeout=3).read().decode())
            if ts: break
        except Exception: time.sleep(.2)
    pg=[t for t in ts if t.get('type')=='page'][0]
    ws=websocket.create_connection(pg['webSocketDebuggerUrl'],timeout=30); seq=0
    def send(m,p=None):
        global seq
        seq+=1; mid=seq; ws.send(json.dumps({'id':mid,'method':m,'params':p or {}}))
        while True:
            d=json.loads(ws.recv())
            if d.get('id')==mid:
                if 'error' in d: raise RuntimeError(d['error'])
                return d.get('result',{})
    def ev(e):
        r=send('Runtime.evaluate',{'expression':e,'returnByValue':True,'awaitPromise':True})
        if 'exceptionDetails' in r: raise RuntimeError(json.dumps(r['exceptionDetails'],ensure_ascii=False)[:1000])
        return r.get('result',{}).get('value')
    send('Page.enable'); send('Runtime.enable')
    send('Page.navigate',{'url':'file://'+HTML})
    ok=False
    for _ in range(80):
        time.sleep(.2)
        try:
            if ev('document.readyState==="complete" && typeof __gameCommand === "function"'): ok=True; break
        except Exception: pass
    assert ok, 'page failed to load'
    ver=ev('document.getElementById("aboutVersion").textContent')
    assert ver.strip()=='v5.2.8', ver
    setup=ev('JSON.stringify(JQ.AISetups.gridToSetup(JQ.AISetups.templatePool()[0].grid,0))')
    r=json.loads(ev('__gameCommand(JSON.stringify({cmd:"new",setup:%s,seed:42}))' % setup))
    assert r.get('ok'), r
    view=json.loads(ev('__gameCommand(JSON.stringify({cmd:"view"}))'))
    assert view.get('phase')=='play', view.get('phase')
    assert len([p for p in view.get('pieces',[]) if p.get('alive')])==100, 'alive count'
    rule=ev('document.getElementById("gameRoot") ? document.getElementById("gameRoot").innerText.length : 0')
    print('PASS web_smoke version=%s phase=%s pieces=100 gameRootText=%s' % (ver, view.get('phase'), rule))
finally:
    try: ws.close()
    except Exception: pass
    proc.terminate()
    shutil.rmtree(prof, ignore_errors=True)
