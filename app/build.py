# -*- coding: utf-8 -*-
"""把 src/ 下模板 + 样式 + 引擎 + 界面 + 内置示例 + 图标 组装成单个 HTML 文件。"""
import base64, json, os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'src')
DIST = os.path.join(HERE, 'dist')
OUT_NAME = '烽火复盘.html'


def rd(p):
    return open(p, encoding='utf-8').read()


def main():
    os.makedirs(DIST, exist_ok=True)
    html = rd(os.path.join(SRC, 'index.template.html'))
    style = rd(os.path.join(SRC, 'style.css'))
    engine = rd(os.path.join(SRC, 'engine.js'))
    app = rd(os.path.join(SRC, 'app.js'))
    fh = rd(os.path.join(SRC, 'fenghuo_bundle.js'))
    icon_png = os.path.join(SRC, 'icon.png')
    icon_svg = os.path.join(SRC, 'icon.svg')
    icon_uri = ''
    if os.path.exists(icon_png):
        icon_uri = 'data:image/png;base64,' + base64.b64encode(open(icon_png, 'rb').read()).decode('ascii')
    elif os.path.exists(icon_svg):
        icon_uri = 'data:image/svg+xml;base64,' + base64.b64encode(open(icon_svg, 'rb').read()).decode('ascii')
    sample_js = 'window.__SAMPLES__ = {};'
    assert '/*__STYLE__*/' in html and '/*__FENGHUO__*/' in html and '/*__ENGINE__*/' in html and '/*__APP__*/' in html and '/*__SAMPLES__*/' in html
    out = (html.replace('/*__STYLE__*/', style)
               .replace('__ICON_DATA__', icon_uri)
               .replace('/*__SAMPLES__*/', sample_js)
               .replace('/*__FENGHUO__*/', fh)
               .replace('/*__ENGINE__*/', engine)
               .replace('/*__APP__*/', app))
    dst = os.path.join(DIST, OUT_NAME)
    with open(dst, 'w', encoding='utf-8', newline='\n') as f:
        f.write(out)
    print('built', dst, len(out.encode('utf-8')), 'bytes')
    print(' icon', len(icon_uri), 'chars')


if __name__ == '__main__':
    main()