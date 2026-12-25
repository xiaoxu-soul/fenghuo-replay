#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, os, subprocess, time, urllib.request, urllib.parse, base64, websocket, shutil, glob, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(ROOT)
HTML = os.path.join(ROOT, 'app', 'dist', '烽火复盘.html')
SAMPLE_JGS = os.path.join(ROOT, 'app', 'samples_local', 'jgs_sample.jgs')
SAMPLE_JQH = os.path.join(ROOT, 'app', 'samples_local', 'jqh_sample.jqh')
PORT = 9354
prof = os.path.abspath(os.path.join(ROOT, '.chromeprof_v34'))
shutil.rmtree(prof, ignore_errors=True)
proc = subprocess.Popen(['chromium','--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=%d'%PORT,'--user-data-dir='+prof,'--remote-allow-origins=*','--allow-file-access-from-files','--window-size=1200,730','about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def main():
    ts=None
    for _ in range(120):
        try:
            ts=json.loads(urllib.request.urlopen('http://127.0.0.1:%d/json'%PORT,timeout=3).read().decode())
            if ts: break
        except Exception: time.sleep(.2)
    pg=[t for t in ts if t.get('type')=='page'][0]
    ws=websocket.create_connection(pg['webSocketDebuggerUrl'],timeout=40); seq=0; events=[]
    def send(m,p=None):
        nonlocal seq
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
            raise RuntimeError(json.dumps(r['exceptionDetails'],ensure_ascii=False)[:1800])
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
        open(os.path.join(ROOT,'app','shots',name),'wb').write(base64.b64decode(r['data']))
    def rect(sel):
        return ev('(function(){var e=document.querySelector(%s); if(!e)return null; var r=e.getBoundingClientRect(); return {l:r.left,t:r.top,w:r.width,h:r.height,r:r.right,b:r.bottom,cx:r.left+r.width/2,cy:r.top+r.height/2};})()'%json.dumps(sel))
    def click_sel(sel):
        r=rect(sel)
        if not r: raise RuntimeError('no el '+sel)
        send('Input.dispatchMouseEvent',{'type':'mousePressed','x':r['cx'],'y':r['cy'],'button':'left','clickCount':1})
        send('Input.dispatchMouseEvent',{'type':'mouseReleased','x':r['cx'],'y':r['cy'],'button':'left','clickCount':1})
    def set_files(paths):
        doc=send('DOM.getDocument')
        node=send('DOM.querySelector',{'nodeId':doc['root']['nodeId'],'selector':'#fileInput'})
        send('DOM.setFileInputFiles',{'files':paths,'nodeId':node['nodeId']})
    send('Page.enable'); send('Runtime.enable'); send('DOM.enable')
    send('Page.addScriptToEvaluateOnNewDocument',{'source':'window.__errs=[];window.addEventListener("error",function(e){window.__errs.push(String(e.message||e.error));});window.addEventListener("unhandledrejection",function(e){window.__errs.push("rej:"+String(e.reason));});'})
    send('Emulation.setDeviceMetricsOverride',{'width':1200,'height':730,'deviceScaleFactor':1,'mobile':False})
    send('Page.navigate',{'url':'file://'+urllib.parse.quote(HTML)})
    wf('document.readyState==="complete" && !!document.getElementById("histList")'); time.sleep(1.0)
    print('== boot empty ==')
    print('errors:',ev('window.__errs'))
    print('library open:',ev('!document.getElementById("library").classList.contains("hidden")'), 'title:', ev('document.getElementById("libTitle").textContent'), 'logo:', ev('document.querySelector("#library .lib-logo").getAttribute("src").slice(0,30)'))
    print('library rect:', rect('#library .lib-window'), 'stage:', rect('#stage'))
    print('empty hint:',ev('document.getElementById("subTitle").textContent'))
    shot('v34_01_empty_library.png')
    # desktop empty state: close library
    ev('document.getElementById("libClose").click()'); time.sleep(.3)
    print('empty state hist:',ev('document.getElementById("histList").textContent.trim()'), 'nav disabled:',ev('Array.from(document.querySelectorAll(".nav-grid .nav-btn")).map(b=>[b.textContent,b.className,b.disabled])'))
    shot('v34_02_empty_board.png')
    # import both samples
    set_files([SAMPLE_JGS, SAMPLE_JQH]); time.sleep(2.8)
    print('== after import ==')
    print('errors:',ev('window.__errs'))
    print('status:',ev('document.getElementById("statusLine").textContent'), 'sub:',ev('document.getElementById("subTitle").textContent'))
    print('badge:',ev('document.getElementById("libBadge").textContent'), 'lib open?',ev('!document.getElementById("library").classList.contains("hidden")'))
    print('nav:',ev('Array.from(document.querySelectorAll(".nav-grid .nav-btn")).map(b=>[b.textContent,b.className,b.disabled,getComputedStyle(b).backgroundImage.slice(0,40)])'))
    print('rotate row:',ev('Array.from(document.querySelectorAll(".rotate-row .rotate-btn")).map(b=>{var r=b.getBoundingClientRect();return {t:b.textContent,x:r.left,y:r.top,w:r.width,h:r.height}})'))
    # if library open, pick first game row
    if ev('!document.getElementById("library").classList.contains("hidden")'):
        shot('v34_03_library_list.png')
        print('lib rows:',ev('document.querySelectorAll("#libList .lib-row").length'), 'lib window:', rect('#library .lib-window'))
        ev('document.querySelector("#libList .lib-row").click()'); time.sleep(.8)
    print('after pick game:',ev('document.getElementById("subTitle").textContent'), 'errors:',ev('window.__errs'))
    shot('v34_04_desktop_main.png')
    # svg geometry stats
    print('svg:',ev('''(function(){
      var svg=document.getElementById('boardSvg');
      var lines=[].slice.call(svg.querySelectorAll('line')).map(l=>({x1:+l.getAttribute('x1'),y1:+l.getAttribute('y1'),x2:+l.getAttribute('x2'),y2:+l.getAttribute('y2'),stroke:l.parentNode.getAttribute('stroke'),sw:l.parentNode.getAttribute('stroke-width')}));
      var rects=[].slice.call(svg.querySelectorAll('rect')).map(r=>({x:+r.getAttribute('x'),y:+r.getAttribute('y'),w:+r.getAttribute('width'),h:+r.getAttribute('height'),fill:r.getAttribute('fill')}));
      var thick=lines.filter(l=>l.sw==='3'), thin=lines.filter(l=>l.sw==='1.25');
      var circles=[].slice.call(svg.querySelectorAll('circle')).map(c=>({cx:+c.getAttribute('cx'),cy:+c.getAttribute('cy'),r:+c.getAttribute('r')}));
      var camps=circles.filter(c=>c.r===7.4).length, stations=circles.filter(c=>c.r<=2.7).length;
      var hq=svg.querySelectorAll('g[stroke="#9a6a20"] rect').length/2;
      return {thin:thin.length,thick:thick.length,paths:svg.querySelectorAll('path').length,camps:camps,stations:stations,hq:hq,rects:rects.length};
    })()'''))
    print('hist:',ev('(function(){var l=document.getElementById("histList");return {count:document.getElementById("histCount").textContent,items:l.querySelectorAll(".hist-item").length,scrollH:l.scrollHeight,clientH:l.clientHeight,active:l.querySelector(".hist-item.active")?l.querySelector(".hist-item.active").dataset.step:null}})()'))
    # click step 10 in history
    ev('document.querySelector("#histList .hist-item[data-step=\\"10\\"]").click()'); time.sleep(.35)
    print('after hist step10:',ev('document.getElementById("recNow").textContent'), 'active:',ev('document.querySelector("#histList .hist-item.active").dataset.step'), 'status:',ev('document.getElementById("statusLine").textContent'))
    # click btnVar to start variation at step10 directly
    ev('document.getElementById("btnVar").click()'); time.sleep(.35)
    print('var bar:',ev('!document.getElementById("varBar").classList.contains("hidden")'), 'engine opts:',ev('Array.from(document.querySelectorAll("#varEngine option")).map(o=>[o.value,o.disabled,o.textContent])'), 'turn:',ev('document.getElementById("varTurn").textContent'))
    print('var buttons:',ev('Array.from(document.querySelectorAll("#varBar button")).map(b=>b.textContent.trim())'))
    shot('v34_05_variation.png')
    # 自动推演：轮到我方时先提示；走一手后 AI 自动替其余三家各走一手并回到我方
    ev('document.getElementById("varEngine").value="fenghuo"')
    ev('document.getElementById("varAuto").click()'); time.sleep(.4)
    print('auto blocked at human turn:',ev('document.getElementById("varMoveCount").textContent'),ev('(document.querySelector(".toast")||{}).textContent||""'))
    ev('document.getElementById("varEngineMove").click()')
    wf('!document.getElementById("varEngineMove").disabled'); print('after manual/engine one move:',ev('document.getElementById("varMoveCount").textContent'),ev('document.getElementById("varTurn").textContent'))
    t0=time.time(); ev('document.getElementById("varAuto").click()')
    ok=False
    for _ in range(200):
        time.sleep(.2)
        if ev('document.getElementById("varAuto").textContent.trim()==="自动推演" && parseInt(document.getElementById("varMoveCount").textContent,10)>=4 && !document.getElementById("varAuto").disabled'):
            ok=True; break
    print('auto play ok=',ok,'time=%.1fs'%(time.time()-t0),'moves=',ev('document.getElementById("varMoveCount").textContent'),'turn=',ev('document.getElementById("varTurn").textContent'),'toast=',ev('(document.querySelector(".toast")||{}).textContent||""'),'errors=',ev('window.__errs'))
    shot('v34_11_auto_three.png')
    ev('document.getElementById("varUndo").click()'); time.sleep(.35)
    print('after undo one:',ev('document.getElementById("varMoveCount").textContent'),'turn=',ev('document.getElementById("varTurn").textContent'),'undoDisabled=',ev('document.getElementById("varUndo").disabled'))
    # test engines sequentially
    for eng in ['fenghuo','xinghuo','liaoyuan','council']:
        ev('(function(){var s=document.getElementById("varEngine"); s.value=%s; s.dispatchEvent(new Event("change"));})()'%json.dumps(eng))
        cnt0=ev('parseInt(document.getElementById("varMoveCount").textContent,10)')
        t0=time.time(); ev('document.getElementById("varEngineMove").click()')
        # wait until move count increments or button enabled
        ok=False
        for _ in range(150):
            time.sleep(.2)
            cnt=ev('parseInt(document.getElementById("varMoveCount").textContent,10)')
            disabled=ev('document.getElementById("varEngineMove").disabled')
            if not disabled and cnt>cnt0: ok=True; break
        print('engine',eng,'ok=',ok,'time=%.1fs'%(time.time()-t0),'moves=',ev('document.getElementById("varMoveCount").textContent'),'toast=',ev('(document.querySelector(".toast")||{}).textContent||""'),'errors=',ev('window.__errs'))
        if eng=='council': shot('v34_06_council_move.png')
    # exit variation
    ev('document.getElementById("varCancel").click()'); time.sleep(.3)
    print('exit var:',ev('document.getElementById("varBar").classList.contains("hidden")'))
    # panel collapse positions desktop: 收起后侧栏贴窗口外缘，棋盘放大并重新居中
    def geom():
        return ev('(function(){var l=document.getElementById("leftCollapse").getBoundingClientRect(),r=document.getElementById("rightCollapse").getBoundingClientRect(),lp=document.getElementById("leftPanel").getBoundingClientRect(),rp=document.getElementById("rightPanel").getBoundingClientRect(),b=document.getElementById("board").getBoundingClientRect();return {lc:[Math.round(l.left+l.width/2),Math.round(l.top+l.height/2)],rc:[Math.round(r.left+r.width/2),Math.round(r.top+r.height/2)],lp:[lp.left,lp.right,lp.width],rp:[rp.left,rp.right,rp.width],b:[b.left,b.top,b.width,b.height],lbtn:document.getElementById("leftCollapse").textContent,rbtn:document.getElementById("rightCollapse").textContent}})()')
    p0=geom()
    ev('document.getElementById("leftCollapse").click()'); time.sleep(.3)
    ev('document.getElementById("rightCollapse").click()'); time.sleep(.3)
    p1=geom()
    print('panel expanded:',p0); print('panel collapsed:',p1)
    print('desktop outward:',p1['lp'][0]<=10.5 and p1['rp'][1]>=1189.5 and p1['b'][2]>p0['b'][2]+10 and abs((p1['lc'][0]+p1['rc'][0])-1200)<2 and p1['lc'][1]==p1['rc'][1], 'board grow %.0f->%.0f'%(p0['b'][2],p1['b'][2]))
    shot('v34_07_collapsed.png')
    ev('document.getElementById("leftCollapse").click()'); time.sleep(.25)
    ev('document.getElementById("rightCollapse").click()'); time.sleep(.25)
    # compact viewport
    send('Emulation.setDeviceMetricsOverride',{'width':764,'height':466,'deviceScaleFactor':1,'mobile':False}); time.sleep(.8)
    ev('window.dispatchEvent(new Event("resize"))'); time.sleep(.5)
    print('== compact ==','compact?',ev('document.documentElement.classList.contains("compact")'),'errors:',ev('window.__errs'))
    shot('v34_08_compact_main.png')
    cp0=geom()
    ev('document.getElementById("leftCollapse").click()'); time.sleep(.2)
    ev('document.getElementById("rightCollapse").click()'); time.sleep(.3)
    cp1=geom()
    print('compact expanded:',cp0); print('compact collapsed:',cp1)
    print('compact outward:',cp1['lp'][0]<=0.5 and cp1['rp'][1]>=763.5 and cp1['b'][2]>cp0['b'][2]+10 and abs((cp1['lc'][0]+cp1['rc'][0])-764)<2 and abs(cp1['b'][0]-(764-cp1['b'][2]-cp1['b'][0]))<1.5, 'board grow %.0f->%.0f'%(cp0['b'][2],cp1['b'][2]))
    shot('v34_09_compact_collapsed.png')
    ev('document.getElementById("leftCollapse").click()'); time.sleep(.2); ev('document.getElementById("rightCollapse").click()'); time.sleep(.2)
    ev('document.getElementById("btnSwitchGame").click()'); time.sleep(.5)
    shot('v34_10_compact_library.png')
    print('compact lib rect:',rect('#library .lib-window'),'stage:',rect('#stage'))
    print('FINAL errors:',ev('window.__errs'))
    ws.close()
try:
    main()
finally:
    proc.terminate()
