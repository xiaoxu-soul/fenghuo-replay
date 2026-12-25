# -*- coding: utf-8 -*-
"""把 src/ 下模板 + 样式 + 引擎 + 界面 + 内置示例 + 图标 组装成单个 HTML 文件。"""
import base64, json, os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'src')
DIST = os.path.join(HERE, 'dist')
LOCAL_SAMPLES = os.path.join(HERE, 'samples_local')
ROOT = os.environ.get('JUNQI_ROOT', r"C:\Users\xiaox\Desktop\军旗\高手对局实例")
SAMPLES = {
    'jgs': os.environ.get('JUNQI_SAMPLE_JGS', os.path.join(ROOT, r'1_双明手\QQjgs\20121014_165步_junqi2012_10_14_1_17.jgs')),
    'jqh': os.environ.get('JUNQI_SAMPLE_JQH', os.path.join(ROOT, r'1_双明手\联众jqh\20060729_胜_232步_jq200672923193818467.jqh')),
}
OUT_NAME = '烽火复盘.html'


def rd(p):
    return open(p, encoding='utf-8').read()


def resolve_sample(k, p):
    if os.path.exists(p):
        return p
    local = os.path.join(LOCAL_SAMPLES, k + '_sample.' + k)
    if os.path.exists(local):
        return local
    return None


def main():
    os.makedirs(DIST, exist_ok=True)
    html = rd(os.path.join(SRC, 'index.template.html'))
    style = rd(os.path.join(SRC, 'style.css'))
    engine = rd(os.path.join(SRC, 'engine.js'))
    app = rd(os.path.join(SRC, 'app.js'))
    fh = rd(os.path.join(SRC, 'fenghuo_bundle.js'))
    setups = rd(os.path.join(SRC, 'setups.js'))
    bridge = rd(os.path.join(SRC, 'game_bridge.js'))
    game_ui = rd(os.path.join(SRC, 'game_ui.js'))
    game_ui_css = rd(os.path.join(SRC, 'game_ui.css'))
    layouts_path = os.path.join(SRC, 'layouts.json')
    layouts = rd(layouts_path) if os.path.exists(layouts_path) else '[]'
    icon_path = os.path.join(SRC, 'icon.png')
    icon_uri = ''
    if os.path.exists(icon_path):
        icon_uri = 'data:image/png;base64,' + base64.b64encode(open(icon_path, 'rb').read()).decode('ascii')
    samples = {}
    sample_js = 'window.__SAMPLES__ = {};'
    needed = ['/*__STYLE__*/', '/*__FENGHUO__*/', '/*__ENGINE__*/', '/*__APP__*/', '/*__SAMPLES__*/',
              '/*__GAME_UI_CSS__*/', '/*__LAYOUTS__*/', '/*__SETUPS__*/', '/*__GAME_BRIDGE__*/', '/*__GAME_UI__*/']
    for ph in needed:
        assert ph in html, 'template missing ' + ph
    out = (html.replace('/*__STYLE__*/', style)
               .replace('/*__GAME_UI_CSS__*/', game_ui_css)
               .replace('__ICON_DATA__', icon_uri)
               .replace('/*__SAMPLES__*/', sample_js)
               .replace('/*__LAYOUTS__*/', 'window.__FH_LAYOUTS__ = ' + layouts + ';')
               .replace('/*__SETUPS__*/', setups)
               .replace('/*__FENGHUO__*/', fh)
               .replace('/*__GAME_BRIDGE__*/', bridge)
               .replace('/*__ENGINE__*/', engine)
               .replace('/*__APP__*/', app)
               .replace('/*__GAME_UI__*/', game_ui))
    dst = os.path.join(DIST, OUT_NAME)
    with open(dst, 'w', encoding='utf-8', newline='\n') as f:
        f.write(out)
    print('built', dst, len(out.encode('utf-8')), 'bytes')
    for k, v in samples.items():
        print(' sample', k, v['name'], len(v['b64']) * 3 // 4, 'bytes raw')
    print(' icon', len(icon_uri), 'chars')


if __name__ == '__main__':
    main()