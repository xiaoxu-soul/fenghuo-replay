#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, os, subprocess, time, urllib.request, urllib.parse, base64, websocket, shutil, glob
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(ROOT, 'dist', '四国军棋复盘.html')
PORT = 9353
prof = os.path.abspath(os.path.join(ROOT, '..', '.chromeprof_v33'))
shutil.rmtree(prof, ignore_errors=True)
proc = subprocess.Popen(['chromium','--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=%d'%PORT,'--user-data-dir='+prof,'--remote-allow-origins=*','--allow-file-access-from-files','--window-size=1200,730','about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    ts=None
    for _ in range(100):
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
            raise RuntimeError(json.dumps(r['exceptionDetails'],ensure_ascii=False)[:1500])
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
    def click_xy(x,y,button='left',clickCount=1):
        send('Input.dispatchMouseEvent',{'type':'mousePressed','x':x,'y':y,'button':button,'clickCount':clickCount})
        send('Input.dispatchMouseEvent',{'type':'mouseReleased','x':x,'y':y,'button':button,'clickCount':clickCount})
    def click_sel(sel):
        r=ev('(function(){var e=document.querySelector(%s); if(!e) return null; var r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2};})()'%json.dumps(sel))
        if not r: raise RuntimeError('no element '+sel)
        click_xy(r['x'],r['y'])
    send('Page.enable'); send('Runtime.enable'); send('DOM.enable')
    send('Page.addScriptToEvaluateOnNewDocument',{'source':'window.__errs=[];window.addEventListener("error",function(e){window.__errs.push(String(e.message||e.error));});window.addEventListener("unhandledrejection",function(e){window.__errs.push("rej:"+String(e.reason));});'})
    send('Emulation.setDeviceMetricsOverride',{'width':1200,'height':730,'deviceScaleFactor':1,'mobile':False})
    send('Page.navigate',{'url':'file://'+urllib.parse.quote(HTML)})
    wf('document.readyState==="complete" && !!document.getElementById("fileInput")'); time.sleep(1.5)
    print('== boot ==', ev('document.getElementById("statusLine").textContent'))
    print('errors boot:', ev('window.__errs'))
    # SVG check
    print('svg:', ev('''(function(){
      var svg=document.getElementById('boardSvg');
      var rects=Array.from(svg.querySelectorAll(':scope > rect')).map(r=>({x:+r.getAttribute('x'),y:+r.getAttribute('y'),w:+r.getAttribute('width'),h:+r.getAttribute('height'),fill:r.getAttribute('fill')}));
      var groups=svg.querySelectorAll('g');
      var lines=[].slice.call(svg.querySelectorAll('line')).map(l=>({x1:+l.getAttribute('x1'),y1:+l.getAttribute('y1'),x2:+l.getAttribute('x2'),y2:+l.getAttribute('y2'),g:l.parentNode.getAttribute('stroke'),sw:l.parentNode.getAttribute('stroke-width')}));
      var thick=lines.filter(l=>l.sw==='3'); var thin=lines.filter(l=>l.sw==='1.15');
      function inBox(l,b){var mx=(l.x1+l.x2)/2,my=(l.y1+l.y2)/2;return mx>=b.x&&mx<=b.x+b.w&&my>=b.y&&my<=b.y+b.h;}
      return {rects:rects.length, thin:thin.length, thick:thick.length,
        thickBySeat:rects.map(b=>thick.filter(l=>inBox(l,b)).length),
        thinBySeat:rects.map(b=>thin.filter(l=>inBox(l,b)).length),
        paths:svg.querySelectorAll('path').length, camps:svg.querySelectorAll('circle').length};
    })()'''))
    # nav order
    print('nav order:', ev('Array.from(document.querySelectorAll(".nav-grid .nav-btn")).map(b=>b.textContent)'))
    print('km buttons:', ev('Array.from(document.querySelectorAll(".km-primary .km-main")).map(b=>b.textContent.trim())'))
    # mark good, open keyTurns
    ev('document.getElementById("btnNext").click()'); time.sleep(.2)
    click_sel('body') if False else None
    ev('document.querySelector("#keyTurnsModal .km-btn.good").click()'); time.sleep(.25)
    ev('document.getElementById("btnKeyTurns").click()'); time.sleep(.4)
    print('kt modal:', ev('!document.getElementById("keyTurnsModal").classList.contains("hidden")'), ev('document.getElementById("keyTurnCount").textContent'), ev('document.querySelectorAll("#ktList .list-row").length'))
    shot('v33_keyturns.png')
    print('kt rows first:', ev('Array.from(document.querySelectorAll("#ktList .list-row")).slice(0,3).map(r=>r.textContent.slice(0,50))'))
    ev('document.querySelector("#keyTurnsModal .rules-close").click()'); time.sleep(.15)
    # rotate & double click card
    ev('document.getElementById("rotateCcwBtn").click()'); time.sleep(.2)
    print('after ccw bottom:', ev('document.getElementById("bottomNow").textContent'))
    ev('document.getElementById("rotateBtn").click()'); time.sleep(.2)
    print('after cw bottom:', ev('document.getElementById("bottomNow").textContent'))
    # double click seat1 card via dispatch dblclick direct in JS? use click_xy twice
    r=ev('(function(){var e=document.querySelector(".pcard[data-seat=\\"1\\"]"); if(!e)return null; var r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2};})()')
    if r:
        send('Input.dispatchMouseEvent',{'type':'mousePressed','x':r['x'],'y':r['y'],'button':'left','clickCount':1})
        send('Input.dispatchMouseEvent',{'type':'mouseReleased','x':r['x'],'y':r['y'],'button':'left','clickCount':1})
        time.sleep(.05)
        send('Input.dispatchMouseEvent',{'type':'mousePressed','x':r['x'],'y':r['y'],'button':'left','clickCount':2})
        send('Input.dispatchMouseEvent',{'type':'mouseReleased','x':r['x'],'y':r['y'],'button':'left','clickCount':2})
        time.sleep(.35)
    print('after dblclick card1 bottom:', ev('document.getElementById("bottomNow").textContent'))
    # switch playlist
    ev('document.getElementById("btnSwitchGame").click()'); time.sleep(.25)
    print('playlist:', ev('!document.getElementById("playlistModal").classList.contains("hidden")'), ev('document.querySelectorAll("#playList .pl-row").length'))
    shot('v33_playlist.png')
    ev('document.querySelector("#playlistModal .rules-close").click()'); time.sleep(.15)
    # collapse
    ev('document.getElementById("leftCollapse").click()'); time.sleep(.2)
    ev('document.getElementById("rightCollapse").click()'); time.sleep(.2)
    print('collapsed:', ev('document.getElementById("leftPanel").classList.contains("collapsed")'), ev('document.getElementById("rightPanel").classList.contains("collapsed")'), ev('document.getElementById("leftPanel").getBoundingClientRect().width'), ev('document.getElementById("rightPanel").getBoundingClientRect().width'))
    shot('v33_collapsed.png')
    ev('document.getElementById("leftExpand").click()'); time.sleep(.1)
    ev('document.getElementById("rightExpand").click()'); time.sleep(.2)
    # jump to a step with casualties & right click first cas tile
    ev('document.getElementById("btnLast").click()'); time.sleep(.35)
    cas=ev('(function(){var t=document.querySelector(".cas-tile"); if(!t)return null; var r=t.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,title:t.title};})()')
    print('first cas tile:', cas)
    if cas:
        send('Input.dispatchMouseEvent',{'type':'mousePressed','x':cas['x'],'y':cas['y'],'button':'right','clickCount':1})
        send('Input.dispatchMouseEvent',{'type':'mouseReleased','x':cas['x'],'y':cas['y'],'button':'right','clickCount':1})
        time.sleep(.3)
        print('ctx menu:', ev('!document.getElementById("ctxMenu").classList.contains("hidden")'), ev('document.getElementById("ctxMenu").innerText.replace(/\\n+/g," | ").slice(0,160)'))
        shot('v33_ctx.png')
        # click jump death (2nd item probably)
        ev('(function(){var b=document.querySelector("#ctxMenu button[data-cact=death]"); if(b) b.click();})()'); time.sleep(.35)
        print('after jump death step:', ev('document.getElementById("recNow").textContent'), 'menu hidden:', ev('document.getElementById("ctxMenu").classList.contains("hidden")'))
    # tag modal test via library: populate by import subset
    files=sorted(glob.glob(os.path.join(ROOT,'..','testdata3000a','*')))[:24]
    files=[os.path.abspath(f) for f in files if os.path.isfile(f)]
    print('import files sample', len(files), os.path.basename(files[0]) if files else None)
    if files:
        doc=send('DOM.getDocument')
        node=send('DOM.querySelector',{'nodeId':doc['root']['nodeId'],'selector':'#fileInput'})
        send('DOM.setFileInputFiles',{'nodeId':node['nodeId'],'files':files})
        try:
            wf('document.getElementById("libBadge").textContent!=="0"',30); time.sleep(2.0)
        except Exception as e: print('import wait fail', e)
    print('lib count:', ev('document.getElementById("libBadge").textContent'), ev('document.getElementById("libSub").textContent'))
    ev('document.getElementById("btnLibrary").click()'); time.sleep(.4)
    print('lib window ratio:', ev('(function(){var w=document.querySelector(".lib-window").getBoundingClientRect(),b=document.getElementById("board").getBoundingClientRect();return {win:[w.left,w.top,w.width,w.height],board:[b.left,b.top,b.width,b.height],wr:+(w.width/b.width).toFixed(2),hr:+(w.height/b.height).toFixed(2)};})()'))
    print('lib head style:', ev('(function(){var c=getComputedStyle(document.querySelector(".lib-head")); return [c.backgroundImage.slice(0,80), c.color];})()'))
    shot('v33_library_list.png')
    # grid view
    ev('document.querySelector("#libViewToggle button[data-view=grid]").click()'); time.sleep(.35)
    print('grid cards:', ev('document.querySelectorAll("#libSpacer .lib-card").length'), ev('document.getElementById("libList").className'))
    shot('v33_library_grid.png')
    # tag modal
    tg=ev('(function(){var b=document.querySelector("#libSpacer .lib-card [data-act=tag]"); if(!b)return null; var r=b.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2};})()')
    if tg:
        click_xy(tg['x'],tg['y']); time.sleep(.35)
        print('tag modal:', ev('!document.getElementById("tagModal").classList.contains("hidden")'), ev('document.getElementById("tagGameName").innerText'), ev('(function(){var e=document.getElementById("tagGameName");return [e.scrollWidth,e.clientWidth,e.scrollHeight,e.clientHeight];})()'))
        shot('v33_tag.png')
        ev('document.querySelector("#tagModal .rules-close").click()'); time.sleep(.1)
    ev('document.querySelector("#libViewToggle button[data-view=list]").click()'); time.sleep(.2)
    ev('document.getElementById("libClose").click()'); time.sleep(.25)
    # reset rotation to orange before compact screenshot
    ev('document.getElementById("rotateCcwBtn").click()'); time.sleep(.15)
    # shrink window 764x466
    send('Emulation.setDeviceMetricsOverride',{'width':764,'height':466,'deviceScaleFactor':1,'mobile':False})
    time.sleep(.55)
    print('compact class:', ev('document.documentElement.classList.contains("compact")'), 'topbar bg:', ev('getComputedStyle(document.getElementById("topbar")).backgroundImage.slice(0,80)'))
    print('compact fonts:', ev('(function(){var ids=[".brand h1",".ghost-pill",".lp-title",".rotate-btn",".pcard .pname",".nav-btn",".rp-status",".km-main"];return ids.map(function(s){var e=document.querySelector(s);return s+":"+(e?getComputedStyle(e).fontSize:"-");});})()'))
    print('compact widths:', ev('(function(){var l=document.getElementById("leftPanel").getBoundingClientRect(),b=document.getElementById("board").getBoundingClientRect(),i=document.getElementById("boardInner").getBoundingClientRect(),r=document.getElementById("rightPanel").getBoundingClientRect(); return {left:[l.left,l.width],board:[b.left,b.top,b.width,b.height],inner:[i.left,i.top,i.width,i.height],right:[r.left,r.width],pieceText:document.querySelector(".piece").textContent};})()'))
    shot('v33_compact.png')
    # compact library
    ev('document.getElementById("btnLibrary").click()'); time.sleep(.35)
    shot('v33_compact_library.png')
    ev('document.getElementById("libClose").click()'); time.sleep(.2)
    print('errors final:', ev('window.__errs'))
finally:
    try: proc.terminate()
    except Exception: pass
