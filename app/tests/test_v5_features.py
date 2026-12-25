#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, os, subprocess, time, urllib.request, urllib.parse, base64, websocket, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(ROOT, 'dist', '四国军棋复盘.html')
PORT = 9342
prof = os.path.abspath(os.path.join(ROOT, '..', '.chromeprof_v5'))
shutil.rmtree(prof, ignore_errors=True)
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
        if 'exceptionDetails' in r:
            raise RuntimeError(json.dumps(r['exceptionDetails'],ensure_ascii=False)[:1000])
        return r.get('result',{}).get('value')
    def wf(e,t=25):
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
    def click(x,y):
        send('Input.dispatchMouseEvent',{'type':'mousePressed','x':x,'y':y,'button':'left','clickCount':1})
        send('Input.dispatchMouseEvent',{'type':'mouseReleased','x':x,'y':y,'button':'left','clickCount':1})
    def board_xy(r,c):
        rect=ev('(function(){var r=document.getElementById("boardInner").getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height};})()')
        from math import isclose
        if r >= 11:
            ux=260+(c-6)*33.75; uy=417+(r-11)*33.8
        elif r <= 5:
            ux=260+(c-6)*33.75; uy=44+r*33.8
        elif c <= 5:
            ux=56+c*33.8; uy=247+(r-6)*34
        else:
            ux=430+(c-11)*33.8; uy=247+(r-6)*34
        return rect['l']+ux*rect['w']/675, rect['t']+uy*rect['h']/624
    send('Page.enable'); send('Runtime.enable'); send('DOM.enable')
    send('Emulation.setDeviceMetricsOverride',{'width':1200,'height':730,'deviceScaleFactor':1,'mobile':False})
    send('Page.navigate',{'url':'file://'+urllib.parse.quote(HTML)})
    wf('document.readyState==="complete" && !!document.getElementById("fileInput")'); time.sleep(1.3)
    print('== boot ==', ev('document.getElementById("statusLine").textContent'))
    time.sleep(1.0)
    print('hint count', ev('document.getElementById("hintCount").textContent'))

    # 1. keymarks & list
    ev('document.getElementById("btnNext").click()'); time.sleep(.2)
    ev('document.querySelector(".km-btn.good").click()'); time.sleep(.2)
    ev('document.querySelector(".km-btn.key").click()'); time.sleep(.2)
    print('keymarks count/active:', ev('document.getElementById("kmCount").textContent'), ev('Array.from(document.querySelectorAll(".km-btn.active")).map(b=>b.textContent)'))
    ev('document.getElementById("btnKeysList").click()'); time.sleep(.3)
    print('keys list:', ev('Array.from(document.querySelectorAll("#keysList .list-row")).map(r=>r.querySelector(".badge").textContent+"|"+r.querySelector(".list-row-title").textContent)'))
    shot('v5_keys.png')
    # jump to step 1 via click first row? currently already step 1; close
    ev('document.querySelector("#keysModal [data-close]").click()'); time.sleep(.1)

    # 2. hints modal
    ev('document.getElementById("btnHints").click()'); time.sleep(.3)
    print('hints types:', ev('(function(){var m={};document.querySelectorAll("#hintsList .badge").forEach(function(b){m[b.textContent]=(m[b.textContent]||0)+1;});return m;})()'))
    shot('v5_hints.png')
    ev('document.querySelector("#hintsModal [data-close]").click()'); time.sleep(.1)

    # 3. variation: from step 1? go step 0, start var, move 师长 (13,7)->(12,7)
    ev('document.getElementById("btnFirst").click()'); time.sleep(.2)
    ev('document.getElementById("btnVar").click()'); time.sleep(.3)
    print('var modal open:', ev('!document.getElementById("varModal").classList.contains("hidden")'), ev('document.getElementById("varBaseInfo").textContent'))
    ev('document.getElementById("varNewBtn").click()'); time.sleep(.4)
    print('var bar visible:', ev('!document.getElementById("varBar").classList.contains("hidden")'), ev('document.getElementById("varTurn").textContent'))
    x1,y1=board_xy(13,7); x2,y2=board_xy(12,7)
    click(x1,y1); time.sleep(.25)
    print('legal circles after select:', ev('document.getElementById("varLayer").querySelectorAll("circle").length'))
    click(x2,y2); time.sleep(.4)
    print('after var move:', ev('document.getElementById("varMoveCount").textContent'), ev('document.getElementById("statusLine").textContent'))
    ev('document.getElementById("varSave").click()'); time.sleep(.3)
    shot('v5_variation.png')
    ev('document.getElementById("varCancel").click()'); time.sleep(.2)
    ev('document.getElementById("btnVar").click()'); time.sleep(.3)
    print('var cards:', ev('document.querySelectorAll("#varsList .var-card").length'), ev('document.getElementById("varsList").textContent.slice(0,160)'))
    shot('v5_var_compare.png')
    ev('document.querySelector("#varModal [data-close]").click()'); time.sleep(.1)

    # 4. import samples into library via bridge
    def b64(path): return base64.b64encode(open(path,'rb').read()).decode()
    jqh=b64(os.path.join(ROOT,'samples_local','jqh_sample.jqh'))
    jgs=b64(os.path.join(ROOT,'samples_local','jgs_sample.jgs'))
    ev('''(function(){window.__nativeImportStart({total:2}); window.__nativeBatch([{name:"乱起的名字A.jqh",b64:"%s"},{name:"QQ残局_01.jgs",b64:"%s"}]); window.__nativeImportDone({total:2});})()'''%(jqh,jgs))
    time.sleep(2.0)
    wf('document.getElementById("libBadge").style.display!=="none"')
    print('library badge:', ev('document.getElementById("libBadge").textContent'))
    ev('document.getElementById("btnLibrary").click()'); time.sleep(.5)
    print('lib rows:', ev('document.querySelectorAll("#libSpacer .lib-row").length'), ev('document.getElementById("libFoot").textContent'))
    print('row titles:', ev('Array.from(document.querySelectorAll("#libSpacer .lib-row-title")).map(e=>e.textContent)'))
    # favorite first row + tag it
    ev('document.querySelector("#libSpacer .lib-row [data-act=fav]").click()'); time.sleep(.25)
    ev('document.querySelector("#libSpacer .lib-row [data-act=tag]").click()'); time.sleep(.3)
    print('tag modal open:', ev('!document.getElementById("tagModal").classList.contains("hidden")'), ev('document.getElementById("tagGameName").textContent'))
    ev('document.getElementById("tagInput").value="快攻, 残局"; document.getElementById("tagSave").click()'); time.sleep(.5)
    print('row tags:', ev('Array.from(document.querySelectorAll("#libSpacer .lib-row-tags .lib-tag")).map(e=>e.textContent)'))
    shot('v5_library_filters.png')
    # filter tag
    ev('document.getElementById("libFTag").value="快攻"; document.getElementById("libFTag").dispatchEvent(new Event("input"));'); time.sleep(.35)
    print('after tag filter rows:', ev('document.querySelectorAll("#libSpacer .lib-row").length'), ev('document.getElementById("libFoot").textContent'))
    ev('document.getElementById("libFFav").click()'); time.sleep(.25)
    print('fav filter rows:', ev('document.querySelectorAll("#libSpacer .lib-row").length'))
    ev('document.getElementById("libFReset").click()'); time.sleep(.3)
    print('reset rows:', ev('document.querySelectorAll("#libSpacer .lib-row").length'))
    # 5. stats
    ev('document.getElementById("libStats").click()'); time.sleep(1.6)
    print('stats open:', ev('!document.getElementById("statsModal").classList.contains("hidden")'))
    print('stats summary:', ev('Array.from(document.querySelectorAll("#statsSummary .stat-chip")).map(e=>e.textContent.replace(/\\s+/g," "))'))
    print('stats players rows:', ev('document.querySelectorAll("#statsPlayers tbody tr").length'), ev('Array.from(document.querySelectorAll("#statsPlayers tbody tr")).slice(0,3).map(e=>e.textContent.replace(/\\s+/g," "))'))
    print('stats forms:', ev('Array.from(document.querySelectorAll("#statsForms .form-row")).slice(0,3).map(e=>e.textContent.replace(/\\s+/g," "))'))
    shot('v5_stats.png')
    ev('document.querySelector("#statsModal [data-close]").click()'); time.sleep(.1)
    shot('v5_library_desktop.png')
    # close library and screenshot replay desktop
    ev('document.getElementById("libClose").click()'); time.sleep(.3)
    shot('v5_replay_desktop.png')

    # 6. compact layout 800x380
    send('Emulation.setDeviceMetricsOverride',{'width':800,'height':380,'deviceScaleFactor':2,'mobile':True})
    send('Page.reload'); time.sleep(1.6)
    wf('document.readyState==="complete" && !!document.getElementById("fileInput")'); time.sleep(.8)
    print('compact?', ev('document.documentElement.classList.contains("compact")'))
    ev('document.getElementById("btnLibrary").click()'); time.sleep(.5)
    print('compact lib rows:', ev('document.querySelectorAll("#libSpacer .lib-row").length'), 'filters overflow', ev('(function(){var f=document.getElementById("libFilters");return {sw:f.scrollWidth,cw:f.clientWidth};})()'))
    shot('v5_library_compact.png')
    ev('document.getElementById("libStats").click()'); time.sleep(1.2)
    print('compact stats open:', ev('!document.getElementById("statsModal").classList.contains("hidden")'))
    shot('v5_stats_compact.png')
    ev('document.querySelector("#statsModal [data-close]").click()'); time.sleep(.1)
    ev('document.getElementById("libClose").click()'); time.sleep(.3)
    time.sleep(.8)
    ev('document.getElementById("btnHints").click()'); time.sleep(.4)
    shot('v5_hints_compact.png')
    ev('document.querySelector("#hintsModal [data-close]").click()'); time.sleep(.1)
    # topbar/library card overflow checks
    print('compact topbar overflow:', ev('(function(){var t=document.getElementById("topbar");return {sw:t.scrollWidth,cw:t.clientWidth};})()'))
    print('exceptions:', [e for e in events if e.get('method')=='Runtime.exceptionThrown'][:4])
    ws.close()
finally:
    proc.terminate()
    try: proc.wait(timeout=5)
    except Exception: proc.kill()
