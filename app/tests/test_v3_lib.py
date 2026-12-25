#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""端到端 CDP 测试：v3 棋谱库 / 批量导入 / 自动命名 / 3000局虚拟列表 / 紧凑布局 / IndexedDB"""
import json, os, subprocess, time, urllib.request, urllib.parse, glob, signal, sys
import websocket

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(ROOT, 'dist', '四国军棋复盘.html')
SHOTS = os.path.join(ROOT, 'shots')
os.makedirs(SHOTS, exist_ok=True)
PORT = 9333
PROFILE = '/tmp/jqprof_test'

proc = subprocess.Popen([
    'chromium', '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--remote-debugging-port=%d' % PORT, '--user-data-dir=' + PROFILE,
    '--remote-allow-origins=*', '--allow-file-access-from-files', '--window-size=1200,730', '--hide-scrollbars', 'about:blank'
], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def http_json(path):
    with urllib.request.urlopen('http://127.0.0.1:%d%s' % (PORT, path), timeout=3) as r:
        return json.loads(r.read().decode('utf-8'))

try:
    for _ in range(80):
        try:
            targets = http_json('/json')
            if targets: break
        except Exception:
            time.sleep(0.2)
    page = [t for t in targets if t.get('type') == 'page'][0]
    ws = websocket.create_connection(page['webSocketDebuggerUrl'], timeout=30)
    seq = 0
    events = []

    def send(method, params=None):
        global seq
        seq += 1
        mid = seq
        ws.send(json.dumps({'id': mid, 'method': method, 'params': params or {}}))
        while True:
            msg = json.loads(ws.recv())
            if msg.get('id') == mid:
                if 'error' in msg:
                    raise RuntimeError('%s -> %s' % (method, msg['error']))
                return msg.get('result', {})
            events.append(msg)

    def ev(expr, await_promise=True):
        r = send('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': await_promise})
        if 'exceptionDetails' in r:
            raise RuntimeError('JS exception: %s' % json.dumps(r['exceptionDetails'], ensure_ascii=False)[:800])
        return r.get('result', {}).get('value')

    def wait_for(expr, timeout=60, interval=0.2):
        t0 = time.time()
        while time.time() - t0 < timeout:
            try:
                v = ev(expr)
                if v:
                    return v
            except Exception as e:
                pass
            time.sleep(interval)
        raise TimeoutError('wait_for timeout: ' + expr)

    def shot(name):
        r = send('Page.captureScreenshot', {'format': 'png', 'captureBeyondViewport': False})
        p = os.path.join(SHOTS, name)
        open(p, 'wb').write(__import__('base64').b64decode(r['data']))
        print('shot', p)

    send('Page.enable'); send('Runtime.enable'); send('Log.enable'); send('DOM.enable')
    send('Emulation.setDeviceMetricsOverride', {'width': 1200, 'height': 730, 'deviceScaleFactor': 1, 'mobile': False})
    url = 'file://' + urllib.parse.quote(HTML)
    send('Page.navigate', {'url': url})
    wait_for('document.readyState === "complete"')
    time.sleep(1.2)

    print('title:', ev('document.title'))
    print('compact:', ev('document.documentElement.classList.contains("compact")'))
    print('badge:', ev('document.getElementById("libBadge").textContent'), 'sub:', ev('document.getElementById("subTitle").textContent'))
    print('pieces:', ev('document.querySelectorAll("#piecesLayer .piece").length'))
    print('console hits:', [e for e in events if e.get('method') in ('Runtime.exceptionThrown','Log.entryAdded')][:5])
    shot('v3_desktop_initial.png')

    # 打开棋谱库空态
    ev('document.getElementById("btnLibrary").click()')
    time.sleep(0.3)
    print('empty shown:', ev('document.getElementById("libEmpty").classList.contains("show")'))
    shot('v3_desktop_library_empty.png')
    ev('document.getElementById("libClose").click()')
    time.sleep(0.2)

    # 导入 73 个真实棋谱
    files = sorted(glob.glob('/home/user/Doubao/chats/38461298914787586/samples/*.jqh'))
    obj = send('Runtime.evaluate', {'expression': 'document.getElementById("fileInput")'})['result']['objectId']
    send('DOM.setFileInputFiles', {'files': files, 'objectId': obj})
    wait_for('!document.getElementById("libProgress") || document.getElementById("libProgText").textContent.indexOf("导入完成") >= 0', timeout=60)
    time.sleep(0.5)
    print('73 import => badge:', ev('document.getElementById("libBadge").textContent'))
    print('prog:', ev('document.getElementById("libProgText").textContent'))
    print('rows rendered:', ev('document.querySelectorAll("#libList .lib-row").length'))
    print('first titles:', ev('Array.from(document.querySelectorAll("#libList .lib-row-title")).slice(0,5).map(e=>e.textContent)'))
    print('foot:', ev('document.getElementById("libFoot").textContent'))
    shot('v3_desktop_library_imported.png')

    # 点击第一行进入复盘
    ev('document.querySelector("#libList .lib-row").click()')
    wait_for('document.getElementById("library").classList.contains("hidden")', timeout=10)
    time.sleep(0.5)
    print('opened sub:', ev('document.getElementById("subTitle").textContent'))
    print('opened status:', ev('document.getElementById("statusLine").textContent'))
    print('opened pieces:', ev('document.querySelectorAll("#piecesLayer .piece").length'))
    print('opened compact:', ev('document.documentElement.classList.contains("compact")'))
    shot('v3_desktop_replay.png')

    # 重载验证 IndexedDB 持久化
    send('Page.reload', {})
    wait_for('document.readyState === "complete"')
    time.sleep(1.5)
    print('after reload badge:', ev('document.getElementById("libBadge").textContent'), 'sub:', ev('document.getElementById("subTitle").textContent'))
    ev('document.getElementById("btnLibrary").click()'); time.sleep(0.4)
    print('after reload lib rows:', ev('document.querySelectorAll("#libList .lib-row").length'), 'foot:', ev('document.getElementById("libFoot").textContent'))

    # 紧凑布局（安卓横屏 800x380）
    send('Emulation.setDeviceMetricsOverride', {'width': 800, 'height': 380, 'deviceScaleFactor': 2, 'mobile': True})
    send('Page.reload', {})
    wait_for('document.readyState === "complete"')
    time.sleep(1.5)
    print('compact class:', ev('document.documentElement.classList.contains("compact")'), 'lib hidden:', ev('document.getElementById("library").classList.contains("hidden")'))
    print('compact lib rows:', ev('document.querySelectorAll("#libList .lib-row").length'))
    shot('v3_compact_library.png')
    ev('document.querySelector("#libList .lib-row").click()')
    wait_for('document.getElementById("library").classList.contains("hidden")', timeout=10)
    time.sleep(0.6)
    print('compact replay sub:', ev('document.getElementById("subTitle").textContent'))
    print('compact rects:', ev('''JSON.stringify((function(){var r=function(id){var e=document.getElementById(id).getBoundingClientRect();return {l:Math.round(e.left),t:Math.round(e.top),w:Math.round(e.width),h:Math.round(e.height),r:Math.round(e.right),b:Math.round(e.bottom)}};return {win:[innerWidth,innerHeight],left:r("leftPanel"),board:r("board"),right:r("rightPanel"),top:r("topbar"),pieces:document.querySelectorAll("#piecesLayer .piece").length};})())'''))
    shot('v3_compact_replay.png')

    # 紧凑布局交互：单击玩家切明暗、单步
    print('reveal before:', ev('document.querySelector(".pcard").className'), ev('document.querySelector(".pcard .pmeta").textContent'))
    ev('document.querySelector(".pcard").click()'); time.sleep(0.2)
    print('reveal after click:', ev('document.querySelector(".pcard .pmeta").textContent'))
    ev('document.getElementById("btnNext").click()'); time.sleep(0.4)
    print('step after next:', ev('document.getElementById("recNow").textContent'), ev('document.getElementById("statusLine").textContent'))

    ws.close()
finally:
    proc.terminate()
    try: proc.wait(timeout=5)
    except Exception: proc.kill()