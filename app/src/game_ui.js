/* 烽火复盘安卓版 · 单机四国军棋（下棋功能页覆盖层） */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var SEAT_NAME = ['橙方', '紫方', '绿方', '蓝方'];
  var SEAT_COLOR = ['#d9822b', '#7a5cb8', '#3f8a63', '#416fb8'];
  var SEAT_TINT = ['#fbeee0', '#f2ecfa', '#e9f3ec', '#e8eff9'];
  var SEAT_BORDER = ['#e5c6a1', '#c9b8e3', '#add5c2', '#b3c9e8'];
  var UNI_NAME = ['', '司令', '军长', '师长', '旅长', '团长', '营长', '连长', '排长', '工兵', '炸弹', '地雷', '军旗'];
  var UNI_CHAR = ['', '令', '军', '师', '旅', '团', '营', '连', '排', '兵', '炸', '雷', '旗'];
  var CHAR_TYPE = { '司': 1, '军': 2, '师': 3, '旅': 4, '团': 5, '营': 6, '连': 7, '排': 8, '工': 9, '炸': 10, '雷': 11, '旗': 12 };
  var CHAR_KIND = { '司': 'siling', '军': 'junzhang', '师': 'shizhang', '旅': 'lvzhang', '团': 'tuanzhang', '营': 'yingzhang', '连': 'lianzhang', '排': 'paizhang', '工': 'gongbing', '炸': 'zhadan', '雷': 'dilei', '旗': 'junqi' };
  var KIND_CHAR = { siling: '司', junzhang: '军', shizhang: '师', lvzhang: '旅', tuanzhang: '团', yingzhang: '营', lianzhang: '连', paizhang: '排', gongbing: '工', zhadan: '炸', dilei: '雷', junqi: '旗' };
  var ENG_NAME = { fenghuo: '烽火', xinghuo: '星火', liaoyuan: '燎原', player: '玩家（你）' };
  var ENG_DESC = { fenghuo: '暗棋搜索', xinghuo: '四国贝叶斯深搜', liaoyuan: '深搜评估' };
  var ENG_POOL = ['fenghuo', 'xinghuo', 'liaoyuan'];
  var TABS = ['全部', '收藏', '我的保存', '进攻布局', '防守布局', '经典布局', '均衡布局', '个性布局'];
  var CATS5 = ['进攻布局', '防守布局', '经典布局', '均衡布局', '个性布局'];
  var CAMPS = [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]];
  var BOX_X = [448.5, 448.5, 66.5, 66.5], BOX_Y = [423, 41, 41, 423];
  var MARK_OPTS = ['师', '军', '司', '旅', '团', '营', '连', '排', '炸', '雷', '工', '旗', '?'];
  var WANT_COUNT = [0, 1, 1, 2, 2, 2, 2, 3, 3, 3, 2, 3, 1];
  var LS_MODE = 'fh_page_mode_v1', LS_LIB = 'fh_game_layouts_v1', LS_HIST = 'fh_saved_games_v1';
  var BW = 675, BH = 624, CX = 327.5, CY = 315;

  var G = {
    ui: 'setup', view: null, selected: null, thinking: false, aiToken: 0, overNotified: false,
    setupGrid: null, layoutKey: null, layoutName: '自定义布阵', layoutCat: '自定义',
    setupSel: null, cat: '进攻布局', sub: '全部', favs: {}, saved: [], layouts: [],
    gameMode: 'allies', allyPublic: false, seatEngines: ['player', 'fenghuo', 'xinghuo', 'liaoyuan'],
    marks: {}, markPid: null, markOpen: false, savedGames: [], aiError: null, suppressClick: 0
  };
  var FB = null, NODES = [], NODE_BY_KEY = {};

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function f1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  function compactNow() { return window.innerWidth < 1100 || window.innerHeight < 672; }
  function isCamp(ri, ci) { return (ri === 1 && (ci === 1 || ci === 3)) || (ri === 2 && ci === 2) || (ri === 3 && (ci === 1 || ci === 3)); }
  function point(r, c) {
    if (r <= 5) return { x: 260 + (c - 6) * 33.75, y: 44 + r * 33.8 };
    if (r >= 11) return { x: 260 + (c - 6) * 33.75, y: 417 + (r - 11) * 33.8 };
    if (c <= 5) return { x: 56 + c * 33.8, y: 247 + (r - 6) * 34 };
    return { x: 430 + (c - 11) * 33.8, y: 247 + (r - 6) * 34 };
  }
  function gToast(msg) {
    var box = $('gToast'); if (!box) return;
    box.innerHTML = ''; // 同一时刻只显示一条提示，避免叠成一串遮住棋盘
    var el = document.createElement('div'); el.className = 'g-toast'; el.textContent = msg; box.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2800);
  }

  // ---------------- 本地存储 ----------------
  function loadStore() {
    try {
      var x = JSON.parse(localStorage.getItem(LS_LIB) || '{}') || {};
      G.favs = x.favs && typeof x.favs === 'object' ? x.favs : {};
      G.saved = Array.isArray(x.saved) ? x.saved.filter(function (s) { return s && s.id && Array.isArray(s.grid) && s.grid.length === 6; }) : [];
    } catch (_) { G.favs = {}; G.saved = []; }
    try {
      var h = JSON.parse(localStorage.getItem(LS_HIST) || '[]');
      G.savedGames = Array.isArray(h) ? h : [];
    } catch (_) { G.savedGames = []; }
  }
  function saveStore() {
    try { localStorage.setItem(LS_LIB, JSON.stringify({ favs: G.favs, saved: G.saved })); } catch (_) { }
  }
  function saveHist() {
    try { localStorage.setItem(LS_HIST, JSON.stringify(G.savedGames.slice(0, 30))); } catch (_) { }
  }
  function setMode(mode, opt) {
    try { localStorage.setItem(LS_MODE, mode === 'game' ? 'game' : 'replay'); } catch (_) { }
    var root = $('gameRoot');
    if (mode === 'game') {
      root.classList.add('on');
      if (!G.setupGrid) { applyLayout(G.layoutKey || (G.layouts[0] && G.layouts[0].key) || null, true); }
      fitGame();
      renderCurrent();
    } else {
      G.aiToken++; G.thinking = false;
      root.classList.remove('on');
      var g = opt && opt.game;
      if (g && window.__fhReplayImport) {
        var ok = window.__fhReplayImport(g);
        if (ok === false) gToast('棋谱转换失败，未能载入复盘');
      }
      try { window.dispatchEvent(new Event('resize')); } catch (_) { }
    }
  }

  // ---------------- 布局库 ----------------
  function allBaseItems() {
    return G.layouts.map(function (it) { return { key: it.key, name: it.name, category: it.category, desc: it.desc, grid: it.grid.slice() }; });
  }
  function savedItems() {
    return G.saved.map(function (s) { return { key: 's:' + s.id, savedId: s.id, name: s.name, category: '我的保存', desc: '玩家保存的布局（点击删除可释放保存位）', grid: s.grid.slice() }; });
  }
  function subOf(item, topCat) {
    if (topCat === '全部') return item.category;
    if (item.category === '进攻布局' || item.category === '防守布局') {
      var last = item.name.slice(-1);
      return ['一', '二', '三', '四', '五'].indexOf(last) >= 0 ? '前五套' : '后五套';
    }
    if (item.category === '均衡布局') return item.desc.indexOf('控') >= 0 ? '比赛·控盘' : (item.desc.indexOf('盘') >= 0 ? '比赛·盘面' : '联手系列');
    if (item.category === '经典布局') return item.desc.indexOf('左旗') >= 0 ? '左旗系列' : '右旗系列';
    if (item.category === '个性布局') return (item.name === '白羊座' || item.name === '金牛座') ? '十二星座' : '经典自创';
    return '全部';
  }
  function subTabs() {
    if (G.cat === '全部' || G.cat === '收藏' || G.cat === '我的保存') return [];
    if (CATS5.indexOf(G.cat) < 0) return [];
    var out = ['全部'];
    allBaseItems().forEach(function (it) { if (it.category !== G.cat) return; var s = subOf(it, G.cat); if (s !== '全部' && out.indexOf(s) < 0) out.push(s); });
    return out;
  }
  function layoutItems() {
    var base = allBaseItems();
    var all = base.concat(savedItems());
    var out;
    if (G.cat === '全部') out = all;
    else if (G.cat === '收藏') out = all.filter(function (it) { return !!G.favs[it.key]; });
    else if (G.cat === '我的保存') out = all.filter(function (it) { return !!it.savedId; });
    else out = all.filter(function (it) { return it.category === G.cat; });
    if (G.sub && G.sub !== '全部' && CATS5.indexOf(G.cat) >= 0) out = out.filter(function (it) { return subOf(it, G.cat) === G.sub; });
    return out;
  }
  function findLayout(key) {
    if (!key) return null;
    var base = allBaseItems().find(function (it) { return it.key === key; });
    if (base) return base;
    return savedItems().find(function (it) { return it.key === key; }) || null;
  }
  function applyLayout(key, silent) {
    var it = findLayout(key);
    if (!it) { if (G.layouts.length) { it = allBaseItems()[0]; key = it.key; } else return; }
    G.setupGrid = it.grid.slice();
    G.layoutKey = it.key; G.layoutName = it.name; G.layoutCat = it.category; G.setupSel = null;
    if (!silent) gToast('已套用布局「' + it.name + '」');
  }
  function validateGrid(grid) {
    var counts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (var ri = 0; ri < 6; ri++) for (var ci = 0; ci < 5; ci++) {
      var ch = grid[ri][ci];
      if (isCamp(ri, ci)) { if (ch !== '.') return '行营格必须留空'; continue; }
      var t = CHAR_TYPE[ch] || 0;
      if (!t) return '第' + (ri + 1) + '行第' + (ci + 1) + '列有空位或非法棋子';
      counts[t]++;
      if (t === 12 && !(ri === 5 && (ci === 1 || ci === 3))) return '军旗必须放在底线大本营';
      if (t === 11 && ri < 4) return '地雷只能放在最后两行';
      if (t === 10 && ri === 0) return '炸弹不能放在锋线第一行';
    }
    for (var k = 1; k <= 12; k++) if (counts[k] !== WANT_COUNT[k]) return UNI_NAME[k] + ' 数量应为 ' + WANT_COUNT[k] + '，当前 ' + counts[k];
    return '';
  }
  function setupMapFromGrid(grid) {
    var m = {};
    for (var ri = 0; ri < 6; ri++) for (var ci = 0; ci < 5; ci++) {
      var kind = CHAR_KIND[grid[ri][ci]];
      if (kind) m['s0r' + (ri + 1) + 'c' + (ci + 1)] = kind;
    }
    return m;
  }
  function setupCellClick(ri, ci) {
    if (isCamp(ri, ci)) return;
    var ch = G.setupGrid[ri][ci]; if (!ch || ch === '.') return;
    if (!G.setupSel) { G.setupSel = { ri: ri, ci: ci }; renderCurrent(); return; }
    if (G.setupSel.ri === ri && G.setupSel.ci === ci) { G.setupSel = null; renderCurrent(); return; }
    var a = G.setupSel, rows = G.setupGrid.map(function (r) { return r.split(''); });
    var tmp = rows[a.ri][a.ci]; rows[a.ri][a.ci] = rows[ri][ci]; rows[ri][ci] = tmp;
    var next = rows.map(function (r) { return r.join(''); });
    var err = validateGrid(next);
    if (err) { gToast('不能这样交换：' + err); G.setupSel = null; renderCurrent(); return; }
    G.setupGrid = next; G.layoutKey = null; G.layoutName = '自定义布阵'; G.layoutCat = '自定义'; G.setupSel = null;
    gToast('已交换两枚棋子');
    renderCurrent();
  }
  function mirrorLayout() {
    if (G.ui !== 'setup') return;
    G.setupGrid = G.setupGrid.map(function (r) { return r.split('').reverse().join(''); });
    G.layoutKey = null; G.layoutName = '自定义布阵'; G.layoutCat = '自定义'; G.setupSel = null;
    gToast('已左右镜像，当前为自定义布阵；可点保存');
    renderCurrent();
  }
  function randomLayout() {
    if (G.ui !== 'setup' || !G.layouts.length) return;
    var it = G.layouts[(Math.random() * G.layouts.length) | 0];
    applyLayout(it.key);
    G.cat = '全部'; G.sub = '全部';
    renderCurrent();
  }
  function toggleFavorite(key) {
    if (!key) { gToast('请先选一套布局或保存当前布阵'); return; }
    if (G.favs[key]) delete G.favs[key]; else G.favs[key] = 1;
    saveStore(); gToast('已更新收藏'); renderCurrent();
  }
  function saveCurrentLayout() {
    if (G.ui !== 'setup') return;
    var err = validateGrid(G.setupGrid); if (err) { gToast('当前布阵不合法：' + err); return; }
    if (G.saved.length >= 10) { gToast('最多保存 10 盘布局，请先删除一套再保存'); return; }
    var id = 'u' + Date.now();
    var name = '我的布局 ' + (G.saved.length + 1);
    G.saved.push({ id: id, name: name, grid: G.setupGrid.slice() });
    saveStore(); G.layoutKey = 's:' + id; G.layoutName = name; G.layoutCat = '我的保存';
    gToast('已保存为「' + name + '」');
    renderCurrent();
  }
  function deleteSaved(key) {
    var id = String(key || '').replace(/^s:/, '');
    G.saved = G.saved.filter(function (s) { return s.id !== id; });
    delete G.favs['s:' + id];
    saveStore();
    if (G.layoutKey === 's:' + id) { G.layoutKey = null; G.layoutName = '自定义布阵'; G.layoutCat = '自定义'; }
    gToast('已删除并释放一个保存位'); renderCurrent();
  }

  // ---------------- 棋盘绘制 ----------------
  function railPath(a, b) {
    // 与复盘页一致：所有标准边直接连直线，斜向切角也不使用圆弧。
    var p0 = point(a.r, a.c), p1 = point(b.r, b.c);
    return 'M' + f1(p0.x) + ' ' + f1(p0.y) + ' L' + f1(p1.x) + ' ' + f1(p1.y);
  }
  function buildBoardBase() {
    FB = JQ.Board.build4p();
    NODES = FB.cells.map(function (c) { return { id: c.id, idx: FB.idx[c.id], r: c.y - 1, c: c.x - 1, type: c.type, owner: c.owner }; });
    NODE_BY_KEY = {}; NODES.forEach(function (n) { NODE_BY_KEY[n.r * 17 + n.c] = n; });
    var s = '';
    // 四家底色（按我方 17×17 坐标系）
    var cellsBySeat = [[], [], [], []];
    NODES.forEach(function (n) { if (n.owner >= 0 && n.owner < 4) cellsBySeat[n.owner].push(n); });
    for (var seat = 0; seat < 4; seat++) {
      var cl = cellsBySeat[seat]; if (!cl.length) continue;
      var mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9;
      cl.forEach(function (n) { var p = point(n.r, n.c); if (p.x < mnx) mnx = p.x; if (p.x > mxx) mxx = p.x; if (p.y < mny) mny = p.y; if (p.y > mxy) mxy = p.y; });
      s += '<rect x="' + f1(mnx - 21.5) + '" y="' + f1(mny - 16.5) + '" width="' + f1(mxx - mnx + 43) + '" height="' + f1(mxy - mny + 33) + '" rx="10" fill="' + SEAT_TINT[seat] + '"/>';
    }
    var roads = '', rails = '';
    FB.edges.forEach(function (e) {
      var ia = FB.idx[e.a], ib = FB.idx[e.b]; if (ia === undefined || ib === undefined) return;
      var A = NODES[ia], B = NODES[ib]; if (!A || !B) return;
      if (ia > ib) { var t = A; A = B; B = t; }
      if (e.kind === 'rail') rails += '<path d="' + railPath(A, B) + '"/>';
      else roads += '<path d="' + railPath(A, B) + '"/>';
    });
    s += '<g stroke="#c9bfae" stroke-width="1.25" fill="none" stroke-linecap="round">' + roads + '</g>';
    s += '<g stroke="#584a38" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round">' + rails + '</g>';
    var dots = '', camps = '', hqs = '';
    NODES.forEach(function (n) {
      var p = point(n.r, n.c);
      if (n.type === 'camp') { camps += '<circle cx="' + f1(p.x) + '" cy="' + f1(p.y) + '" r="7.4"/>'; return; }
      if (n.type === 'hq') {
        hqs += '<rect x="' + f1(p.x - 5) + '" y="' + f1(p.y - 5) + '" width="10" height="10" rx="1.6" fill="#fbe7b6"/>';
        hqs += '<rect x="' + f1(p.x - 2) + '" y="' + f1(p.y - 2) + '" width="4" height="4" rx="0.6" fill="#b8842f" stroke="none"/>';
        return;
      }
      if (n.owner < 0) dots += '<circle cx="' + f1(p.x) + '" cy="' + f1(p.y) + '" r="2.7" stroke="#4f463a" stroke-width="1.35"/>';
      else dots += '<circle cx="' + f1(p.x) + '" cy="' + f1(p.y) + '" r="2.3"/>';
    });
    s += '<g fill="#fffdf8" stroke="#9b8c78" stroke-width="1.15">' + dots + '</g>';
    s += '<g fill="#fffaf0" stroke="#a98c5c" stroke-width="1.35">' + camps + '</g>';
    s += '<g stroke="#9a6a20" stroke-width="1.45">' + hqs + '</g>';
    $('gBoardSvg').innerHTML = s;
  }
  function nodeHitAt(clientX, clientY) {
    var el = $('gBoardFit'), rect = el.getBoundingClientRect(); if (!rect.width) return null;
    var x = (clientX - rect.left) / rect.width * BW, y = (clientY - rect.top) / rect.height * BH;
    var best = null, bd = 1e18;
    for (var i = 0; i < NODES.length; i++) {
      var n = NODES[i], p = point(n.r, n.c), dx = x - p.x, dy = y - p.y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = n; }
    }
    if (!best || bd > 16 * 16) return null;
    return best;
  }
  function pieceAt(r, c) {
    if (G.ui === 'setup') {
      var ri = r - 11, ci = c - 6;
      if (ri < 0 || ri > 5 || ci < 0 || ci > 4 || !G.setupGrid) return null;
      var ch = G.setupGrid[ri][ci]; if (!ch || ch === '.') return null;
      return { id: 1000 + ri * 10 + ci, seat: 0, r: r, c: c, alive: true, type: CHAR_TYPE[ch] || 0, setup: true };
    }
    var v = G.view; if (!v || !v.pieces) return null;
    for (var i = 0; i < v.pieces.length; i++) {
      var p = v.pieces[i]; if (p.alive && !p.dead && p.r === r && p.c === c) return p;
    }
    return null;
  }
  function renderBoard() {
    var piecesLayer = $('gPiecesLayer'), over = $('gOverlaySvg');
    var html = '', overHtml = '';
    if (G.ui === 'setup') {
      for (var ri = 0; ri < 6; ri++) for (var ci = 0; ci < 5; ci++) {
        var ch = G.setupGrid[ri][ci]; if (!ch || ch === '.') continue;
        var r = 11 + ri, c = 6 + ci, p = point(r, c);
        var sel = G.setupSel && G.setupSel.ri === ri && G.setupSel.ci === ci;
        html += '<div class="gpiece s0' + (sel ? ' selring' : '') + '" style="left:' + f1(p.x) + 'px;top:' + f1(p.y) + 'px">' + esc(ch) + '</div>';
      }
      piecesLayer.innerHTML = html; over.innerHTML = '';
      renderCas(null);
      return;
    }
    var v = G.view;
    if (!v) { piecesLayer.innerHTML = ''; over.innerHTML = ''; renderCas(null); return; }
    // 合法落点（只画己方颜色实心小圆点，不带外圈）
    if (G.selected && v.turnSeat === 0 && !v.eliminated[0] && !v.over && v.legal) {
      var sp = point(G.selected.r, G.selected.c);
      overHtml += '<circle cx="' + f1(sp.x) + '" cy="' + f1(sp.y) + '" r="16.5" fill="none" stroke="#e2b055" stroke-width="2.4"/>';
      v.legal.forEach(function (m) {
        if (m.fr !== G.selected.r || m.fc !== G.selected.c) return;
        var tp = point(m.tr, m.tc);
        overHtml += '<circle cx="' + f1(tp.x) + '" cy="' + f1(tp.y) + '" r="4.7" fill="#d9822b"/>';
      });
    }
    // 上一步标记
    if (v.last) {
      var a = point(v.last.fy, v.last.fx), b = point(v.last.ty, v.last.tx);
      var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len;
      var ax = b.x - ux * 13, ay = b.y - uy * 13;
      overHtml += '<circle cx="' + f1(a.x) + '" cy="' + f1(a.y) + '" r="15.2" fill="none" stroke="#ffffff" stroke-width="4"/>';
      overHtml += '<circle cx="' + f1(a.x) + '" cy="' + f1(a.y) + '" r="15.2" fill="none" stroke="#d9a441" stroke-width="2.1"/>';
      overHtml += '<line x1="' + f1(a.x) + '" y1="' + f1(a.y) + '" x2="' + f1(b.x - ux * 8) + '" y2="' + f1(b.y - uy * 8) + '" stroke="#f6d48b" stroke-width="5.5" stroke-linecap="round" opacity=".9"/>';
      overHtml += '<line x1="' + f1(a.x) + '" y1="' + f1(a.y) + '" x2="' + f1(ax) + '" y2="' + f1(ay) + '" stroke="#9a6416" stroke-width="2.2" stroke-dasharray="7 5" stroke-linecap="round"/>';
      overHtml += '<polygon points="' + f1(b.x) + ',' + f1(b.y) + ' ' + f1(ax - uy * 6) + ',' + f1(ay + ux * 6) + ' ' + f1(ax + uy * 6) + ',' + f1(ay - ux * 6) + '" fill="#9a6416"/>';
    }
    v.pieces.forEach(function (p) {
      if (!p.alive || p.dead) return;
      var xy = point(p.r, p.c);
      var own = p.seat === 0 || (p.seat === 2 && G.allyPublic);
      var txt = (p.type && (own || p.flagRevealed)) ? UNI_NAME[p.type] : '';
      var sel = G.selected && G.selected.r === p.r && G.selected.c === p.c;
      var mk = G.marks[String(p.id)] || '';
      html += '<div class="gpiece s' + p.seat + (sel ? ' selring' : '') + (p.flagRevealed ? ' flagopen' : '') + '" style="left:' + f1(xy.x) + 'px;top:' + f1(xy.y) + 'px">' + esc(txt) + (mk ? '<span class="gmk">' + esc(mk) + '</span>' : '') + '</div>';
    });
    piecesLayer.innerHTML = html; over.innerHTML = overHtml;
    renderCas(v);
  }
  function renderCas(v) {
    var dead = [[], [], [], []];
    if (v && v.pieces) v.pieces.forEach(function (p) { if (p.dead || !p.alive) dead[p.seat].push(p); });
    var html = '';
    for (var seat = 0; seat < 4; seat++) {
      var arr = dead[seat].slice().sort(function (a, b) { return (a.type || 99) - (b.type || 99); });
      var chips = arr.map(function (p) {
        var ch = p.type ? UNI_CHAR[p.type] : '';
        return '<div class="gc-chip' + (ch ? '' : ' blank') + '" style="background:' + SEAT_COLOR[seat] + '">' + ch + '</div>';
      }).join('');
      html += '<div class="g-build cas" style="left:' + BOX_X[seat] + 'px;top:' + BOX_Y[seat] + 'px;width:160px;height:160px;background:' + SEAT_TINT[seat] + ';border-color:' + SEAT_BORDER[seat] + ';color:' + SEAT_COLOR[seat] + '">' +
        '<div class="gc-title">' + SEAT_NAME[seat] + '伤亡</div>' +
        (arr.length ? '<div class="gc-grid">' + chips + '</div>' : '<div class="gc-empty">暂无伤亡</div>') + '</div>';
    }
    $('gCasLayer').innerHTML = html;
  }

  // ---------------- 顶部 ----------------
  function renderTop() {
    var compact = compactNow();
    var sub = $('gSub'), act = $('gActions');
    var over = !!(G.view && G.view.over);
    // 固定右上角模式位：未终局时回到复盘功能页；终局后直接导出本局复盘。
    var modeSwitch = '<button class="g-btn g-mode-switch" data-act="' + (over ? 'review' : 'mode-replay') + '" title="切换到复盘功能页">复盘</button>';
    if (G.ui === 'setup') {
      sub.textContent = '单机四国 · 选布局和玩法，然后开始对局';
      act.innerHTML = modeSwitch +
        '<button class="g-btn soft" data-act="hist">' + (compact ? '历史' : '历史对局') + '</button>' +
        '<button class="g-btn soft" data-act="rules">' + (compact ? '规则' : '游戏规则') + '</button>' +
        '<span class="g-pill">布阵中</span>';
      return;
    }
    var v = G.view || {};
    sub.textContent = v.over ? '单机四国 · 对局已结束，可点右上角复盘查看整局' : '单机四国 · 你执橙方 · 三国 AI 自动分配';
    var pill = v.over ? '已结束' : ('第 ' + (v.moveNo || 0) + ' 手');
    act.innerHTML = modeSwitch +
      '<button class="g-btn soft" data-act="back-setup">' + (compact ? '布阵' : '返回布阵') + '</button>' +
      '<button class="g-btn soft" data-act="save-game">保存</button>' +
      '<button class="g-btn soft" data-act="hist">' + (compact ? '历史' : '历史对局') + '</button>' +
      '<button class="g-btn soft" data-act="rules">' + (compact ? '规则' : '游戏规则') + '</button>' +
      '<span class="g-pill">' + pill + '</span>';
  }

  // ---------------- 布阵页 ----------------
  function miniGrid(grid) {
    var h = '';
    for (var ri = 0; ri < 6; ri++) for (var ci = 0; ci < 5; ci++) {
      if (isCamp(ri, ci)) { h += '<i class="camp"></i>'; continue; }
      var ch = grid[ri][ci];
      if (ch && ch !== '.') h += '<i class="on">' + esc(ch) + '</i>'; else h += '<i></i>';
    }
    return h;
  }
  function renderSetupLeft() {
    var el = $('gLeft');
    var fav = G.layoutKey && G.favs[G.layoutKey];
    var html = '<div class="g-panel-title">单机四国</div>' +
      '<div class="g-desc">选一套布局和玩法，然后开始对局。你执橙方（下方），AI 自动分配烽火、星火、燎原。</div>' +
      '<div class="g-label">玩法</div>' +
      '<div class="g-mode-card' + (G.gameMode === 'allies' ? ' sel' : '') + '" data-act="mode" data-mode="allies"><b>连横合纵</b><span>2v2：上方是队友，左右是对手；灭掉对方两家即获胜。</span></div>' +
      '<div class="g-mode-card' + (G.gameMode === 'chaos' ? ' sel' : '') + '" data-act="mode" data-mode="chaos"><b>乱世争锋</b><span>四家各自为战，最后存活的一家获胜。</span></div>' +
      '<div class="g-label">我的布局</div>' +
      '<div class="g-cur-layout"><b>' + esc(G.layoutName) + '</b><span>分类：' + esc(G.layoutCat) + ' · 可点棋盘互换棋子</span></div>' +
      '<button class="g-btn-full dark" data-act="start">开始对局</button>' +
      '<div class="g-row2"><button class="g-btn-full" data-act="random">随机模板</button><button class="g-btn-full" data-act="mirror">左右镜像</button></div>' +
      '<button class="g-btn-full" data-act="fav">' + (fav ? '★ 已收藏（点击取消）' : '☆ 收藏此布局') + '</button>' +
      '<div class="g-hint" style="margin-top:auto">布阵提示：点一枚己方棋子，再点另一枚可交换位置；行营格不能摆子。</div>';
    el.innerHTML = html;
  }
  function renderSetupRight() {
    var el = $('gRight');
    var tabs = TABS.map(function (t) { return '<button class="g-chip' + (G.cat === t ? ' sel' : '') + '" data-act="cat" data-cat="' + t + '">' + t + '</button>'; }).join('');
    var subs = subTabs();
    var subHtml = '';
    if (subs.length > 1) {
      subHtml = '<div class="g-label" style="margin-bottom:3px">二级分类</div><div class="g-tabs">' +
        subs.map(function (s) { return '<button class="g-chip sub' + (G.sub === s ? ' sel' : '') + '" data-act="sub" data-sub="' + esc(s) + '">' + esc(s) + '</button>'; }).join('') + '</div>';
    }
    var items = layoutItems();
    var listHtml = '';
    items.forEach(function (it) {
      var fav = !!G.favs[it.key];
      var cat = it.savedId ? '我的保存' : it.category;
      listHtml += '<div class="g-lcard' + (G.layoutKey === it.key ? ' sel' : '') + '" data-act="pick-layout" data-key="' + esc(it.key) + '">' +
        '<div class="g-mini">' + miniGrid(it.grid) + '</div>' +
        '<div class="g-linfo"><div class="g-lname">' + esc(it.name) + '</div><div class="g-lcat">' + esc(cat) + '</div><div class="g-ldesc">' + esc(it.desc) + '</div></div>' +
        '<button class="g-star' + (fav ? ' on' : '') + '" data-act="star" data-key="' + esc(it.key) + '" title="收藏 / 取消收藏">' + (fav ? '★' : '☆') + '</button>' +
        (it.savedId ? '<button class="g-del-saved" data-act="del-saved" data-key="' + esc(it.key) + '">删除</button>' : '') + '</div>';
    });
    if (!items.length) listHtml = '<div class="g-empty">' + (G.cat === '收藏' ? '还没有收藏布局，点卡片右上角 ☆ 即可收藏。' : '这个分类下暂时没有布局。') + '</div>';
    var curSaved = G.layoutKey && G.layoutKey.indexOf('s:') === 0;
    el.innerHTML = '<div class="g-panel-title">布局库</div>' +
      '<div class="g-desc" style="margin-bottom:5px">内置 ' + G.layouts.length + ' 套强阵 · 可收藏 · 我的保存 ' + G.saved.length + '/10</div>' +
      '<div class="g-tabs">' + tabs + '</div>' + subHtml +
      '<div class="g-layout-count">当前二级分类共 ' + items.length + ' 套</div>' +
      '<div class="g-layout-list">' + listHtml + '</div>' +
      '<button class="g-btn-full" data-act="save-layout" style="margin-top:7px;margin-bottom:0">保存当前布局（' + G.saved.length + '/10）</button>' +
      (curSaved ? '<button class="g-btn-full" data-act="del-current-saved" style="margin-top:5px;margin-bottom:0;color:#b25a4e;background:#fdf3f1">删除这套保存布局</button>' : '');
  }

  // ---------------- 对局页 ----------------
  function resultTitle(v) {
    if (!v) return '对局结束';
    if (v.draw) return '和棋';
    var w = v.winners || [];
    var win0 = w.indexOf(0) >= 0, win2 = w.indexOf(2) >= 0;
    if (win0 && win2) return '胜利';
    if (win0) return '胜利（队友随后取胜）';
    if (win2) return '队友带你获胜';
    if (!w.length) return '对局结束';
    return '失败';
  }
  function endText(v) {
    var t = resultTitle(v);
    return t === '对局结束' ? ('对局结束（' + reasonText(v.reason) + '）') : (t + '（' + reasonText(v.reason) + '）');
  }
  function reasonText(reason) {
    if (reason === 'flagCarried') return '军旗被扛';
    if (reason === 'teamEliminated' || reason === 'eliminated') return '一方出局';
    if (reason === 'resign' || reason === 'resigned') return '认输';
    if (reason === 'draw' || reason === 'drawAgreed') return '双方和棋';
    if (reason === 'playerEnded') return '玩家结束对局';
    if (reason === 'stuck' || reason === 'stuckLose') return '困毙判负';
    return '对局结束';
  }
  function gameLogText(row) {
    var seat = SEAT_NAME[row.seat != null ? row.seat : 0];
    var atk = row.atk > 0 && row.atk <= 12 ? UNI_NAME[row.atk] : '暗子';
    var def = row.def > 0 && row.def <= 12 ? '（' + (row.defSeat != null ? SEAT_NAME[row.defSeat] : '对方') + UNI_NAME[row.def] + '）' : '（暗子）';
    if (row.code === 0) return seat + ' ' + atk + ' 移动到 (' + row.ty + ',' + row.tx + ')';
    if (row.code === 1) return seat + ' ' + atk + ' 吃子' + def;
    if (row.code === 2) return seat + ' ' + atk + ' 被吃' + def;
    if (row.code === 3) return seat + ' ' + atk + ' 同归于尽' + def;
    if (row.code === 4) return seat + ' ' + atk + ' 排雷成功' + def;
    if (row.code === 5) return seat + ' ' + atk + ' 攻雷阵亡' + def;
    if (row.code === 6) return seat + ' ' + atk + ' 扛旗成功' + def;
    return seat + ' ' + atk + ' 行棋';
  }
  function renderGameLeft() {
    var el = $('gLeft'), v = G.view; if (!v) return;
    var chaos = G.gameMode === 'chaos';
    var roles = chaos ? ['你 · 下方', '对手 · 右方', '对手 · 上方', '对手 · 左方'] : ['你 · 下方', '对手 · 右方', '队友 · 上方', '对手 · 左方'];
    var html = '<div class="g-panel-title">对局玩家</div>' +
      '<div class="g-desc">' + (chaos ? '乱世争锋：你执橙方（下方），其余三家均为对手。' : '连横合纵：你执橙方（下方），上方为队友，左右为对手。') + '</div>';
    for (var seat = 0; seat < 4; seat++) {
      var active = !v.over && v.turnSeat === seat;
      var status = v.eliminated[seat] ? '已出局' : '在局';
      if (v.over && (v.winners || []).indexOf(seat) >= 0) status = '胜利';
      if (active) status = G.thinking ? '思考中…' : '行棋中';
      var who = seat === 0 ? '玩家（你）' : (ENG_NAME[G.seatEngines[seat]] || '电脑') + ' · ' + (ENG_DESC[G.seatEngines[seat]] || '');
      var stCls = 'gp-state' + (active ? ' active' : '');
      html += '<div class="g-pcard s' + seat + '"' + (active ? ' style="border-width:2px"' : '') + '>' +
        '<div class="gp-head"><span class="gp-name">' + SEAT_NAME[seat] + ' ' + roles[seat] + '</span><span class="' + stCls + '">' + status + '</span></div>' +
        '<div class="gp-nick">' + esc(who) + '</div></div>';
    }
    var hintCls = 'g-hint', hint = '';
    if (v.over) { hint = endText(v); }
    else if (v.eliminated[0]) { hint = chaos ? '你已出局，正在自动观战直到对局结束。' : '你已出局，正在自动观战；队友会继续自动行棋。'; hintCls += ' gray'; }
    else if (G.thinking) { hint = SEAT_NAME[v.turnSeat] + ' 正在思考…'; }
    else if (v.turnSeat === 0) { hint = G.selected ? ('已选 (' + G.selected.r + ',' + G.selected.c + ')，请点高亮落点') : '轮到你走棋：点己方棋子，再点落点'; }
    else { hint = '等待' + SEAT_NAME[v.turnSeat] + '行棋…'; }
    html += '<div class="' + hintCls + '" style="margin-top:auto">' + esc(hint) + '</div>';
    el.innerHTML = html;
  }
  function renderGameRight() {
    var el = $('gRight'), v = G.view; if (!v) return;
    var line = v.over ? '共 ' + v.moveNo + ' 手 · 已终局' : ('第 ' + (v.moveNo + 1) + ' 手 · 轮到' + SEAT_NAME[v.turnSeat]);
    var desc = endText(v);
    if (!v.over) {
      if (v.eliminated[0]) desc = G.gameMode === 'chaos' ? '你已出局，正在自动观战直到对局结束。' : '你已出局，正在观战；队友会继续自动行棋。';
      else if (G.thinking) desc = SEAT_NAME[v.turnSeat] + ' 正在思考（最高算力）…';
      else if (v.turnSeat === 0) desc = '轮到你走棋；点己方棋子再点高亮落点。';
      else desc = '等待' + SEAT_NAME[v.turnSeat] + '行棋…';
    }
    var html = '<div class="g-panel-title">对局记录</div>' +
      '<div class="g-rec-head">' + esc(line) + '</div>' +
      '<div class="g-rec-desc">' + esc(desc) + '</div>';
    if (v.aiLabel) html += '<div class="g-rec-head" style="margin-top:-3px">最近一步：' + esc(v.aiLabel) + '</div>';
    if (v.over) {
      var win = (v.winners || []).indexOf(0) >= 0 || (v.winners || []).indexOf(2) >= 0;
      var neutral = v.draw || !(v.winners || []).length;
      var col = neutral ? '#7c8390' : (win ? '#2c7a55' : '#c44436');
      var bg = neutral ? '#f7f3eb' : (win ? '#e9f5ef' : '#fcece9');
      html += '<div class="g-result-box" style="background:' + bg + '"><b style="color:' + col + '">' + resultTitle(v) + '</b><span>' + reasonText(v.reason) + ' · 共 ' + v.moveNo + ' 手</span></div>' +
        '<button class="g-btn-full dark" data-act="again" style="margin-bottom:5px">再来一局</button>' +
        '<button class="g-btn-full" data-act="share-game" style="margin-bottom:5px">分享/导出棋谱</button>' +
        '<button class="g-btn-full" data-act="back-setup" style="margin-bottom:8px">返回布阵</button>';
    } else {
      if (G.aiError) html += '<div class="g-hint" style="background:#fcece9;color:#c44436;margin-bottom:6px">' + esc(G.aiError) + ' <button class="g-chip" data-act="retry-ai" style="height:22px;margin-left:4px">重试 AI</button></div>';
      html += '<div class="g-rec-btns">' +
        '<button data-act="resign">认输</button><button data-act="draw">求和</button><button data-act="save-game">暂存</button><button data-act="end" class="end">结束</button></div>' +
        '<button class="g-btn-full" data-act="share-game" style="margin-bottom:8px">分享/导出当前棋谱</button>';
    }
    html += '<div class="g-hist-title">走子历史 · ' + (v.log ? v.log.length : 0) + ' 手</div><div class="g-hist">';
    if (!v.log || !v.log.length) html += '<div class="g-empty">暂无走子记录，轮到你先走。</div>';
    else {
      for (var i = v.log.length - 1; i >= 0; i--) {
        var row = v.log[i];
        html += '<div class="g-log-row' + (i === v.log.length - 1 ? ' active' : '') + '"><span class="no">' + row.no + '</span>' + esc(gameLogText(row)) + '</div>';
      }
    }
    html += '</div>';
    el.innerHTML = html;
  }
  function renderCurrent() {
    renderTop();
    $('gLeft').classList.toggle('setup', G.ui === 'setup');
    if (G.ui === 'setup') { renderSetupLeft(); renderSetupRight(); } else { renderGameLeft(); renderGameRight(); }
    renderBoard();
  }

  // ---------------- 对局桥操作 ----------------
  function cmd(req) {
    try {
      var raw = __gameCommand(JSON.stringify(req));
      if (raw === '__PENDING__') return { pending: true };
      var o = JSON.parse(raw);
      if (!o || o.ok === false) return { ok: false, error: (o && o.error) || '未知错误' };
      o.ok = true; return o;
    } catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
  }
  function startGame() {
    if (G.ui !== 'setup') return;
    var err = validateGrid(G.setupGrid); if (err) { gToast('当前布阵不合法：' + err); return; }
    G.aiToken++; G.thinking = false; G.aiError = null;
    var pool = ENG_POOL.slice();
    for (var i = pool.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0; var t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    G.seatEngines = ['player', pool[0], pool[1], pool[2]];
    var engines = { '1': pool[0], '2': pool[1], '3': pool[2] };
    var r = cmd({ cmd: 'new', engine: pool[0], engines: engines, mode: G.gameMode, allyPublic: G.allyPublic, setup: setupMapFromGrid(G.setupGrid), seed: Date.now() });
    if (!r.ok) { gToast('开局失败：' + r.error); return; }
    G.ui = 'game'; G.marks = {}; G.selected = null; G.overNotified = false; G.markOpen = false;
    $('gMarkWrap').innerHTML = '';
    applyView(r);
    gToast('对局开始：你执橙方');
  }
  function applyView(v, customToast) {
    var prev = G.view;
    var prevOver = prev && prev.over;
    var seenFlags = {};
    if (prev && prev.flagReveals) prev.flagReveals.forEach(function (f) { seenFlags[String(f.seat)] = true; });
    var newFlagNames = [];
    (v.flagReveals || []).forEach(function (f) {
      var nm = SEAT_NAME[f.seat];
      if (nm && !seenFlags[String(f.seat)] && newFlagNames.indexOf(nm) < 0) newFlagNames.push(nm);
    });
    var flagToast = newFlagNames.length ? (newFlagNames.join('、') + '司令阵亡，军旗位置已亮出！') : '';
    G.view = v; G.selected = null; G.aiError = null;
    if (!v.over) { G.overNotified = false; }
    renderCurrent();
    if (customToast) gToast(customToast);
    else if (flagToast) gToast(flagToast);
    if (v.over) {
      G.thinking = false; G.aiToken++;
      if (!prevOver && !customToast && !flagToast) gToast(endText(v));
      return;
    }
    if (v.turnSeat !== 0 || v.eliminated[0]) maybeStartAi();
  }
  function maybeStartAi() {
    if (G.ui !== 'game' || !G.view || G.view.over || G.thinking) return;
    if (G.aiError) return;
    if (G.view.turnSeat === 0 && !G.view.eliminated[0]) return;
    G.thinking = true; var token = ++G.aiToken;
    renderGameLeft(); renderGameRight();
    setTimeout(function () { if (token === G.aiToken) aiStep(token); }, 180);
  }
  function aiStep(token) {
    if (token !== G.aiToken || !G.view) return;
    var started = Date.now(), raw;
    try { raw = __gameCommand(JSON.stringify({ cmd: 'ai' })); } catch (e) { finishAiRaw(JSON.stringify({ ok: false, error: String(e) }), token); return; }
    if (raw === '__PENDING__') {
      (function poll() {
        if (token !== G.aiToken) return;
        var fin;
        try { fin = __gameFinish(); } catch (e) { fin = JSON.stringify({ ok: false, error: String(e) }); }
        if (fin === '__PENDING__') {
          if (Date.now() - started > 46000) { G.thinking = false; G.aiError = '引擎思考超时，可点“重试 AI”或“结束”'; renderGameLeft(); renderGameRight(); return; }
          setTimeout(poll, 55);
        } else finishAiRaw(fin, token);
      })();
    } else finishAiRaw(raw, token);
  }
  function finishAiRaw(raw, token) {
    if (token !== G.aiToken) return;
    G.thinking = false;
    var r; try { r = JSON.parse(raw); } catch (e) { r = { ok: false, error: '返回解析失败' }; }
    if (!r || r.ok === false) { G.aiError = '电脑行棋失败：' + ((r && r.error) || '未知错误'); renderGameLeft(); renderGameRight(); return; }
    if (r.aiLabel) gToast(r.aiLabel + ' 已走一步');
    applyView(r);
  }
  function submitHumanMove(from, to) {
    if (!G.view || G.view.over || G.view.turnSeat !== 0 || G.view.eliminated[0] || G.thinking) return;
    var r = cmd({ cmd: 'move', from: { r: from.r, c: from.c }, to: { r: to.r, c: to.c } });
    if (!r.ok) { gToast('走子失败：' + r.error); G.selected = null; renderCurrent(); return; }
    G.selected = null; G.marks = {}; // 走后清空本局临时标记，避免错位
    applyView(r);
  }
  function endGame() {
    if (G.ui !== 'game' || !G.view || G.view.over) { gToast('对局已经结束'); return; }
    G.aiToken++; G.thinking = false;
    var r = cmd({ cmd: 'end' });
    if (!r.ok) { gToast('结束失败：' + r.error); return; }
    G.markOpen = false; $('gMarkWrap').innerHTML = '';
    applyView(r, '已按你的意见结束对局，可点“复盘”查看整局');
  }
  function resignGame() {
    if (G.ui !== 'game' || !G.view || G.view.over) return;
    if (G.view.eliminated[0]) { gToast('你已出局，可直接点“结束”或等待对局结束'); return; }
    G.aiToken++; G.thinking = false;
    var r = cmd({ cmd: 'resign' });
    if (!r.ok) { gToast('认输失败：' + r.error); return; }
    gToast('已认输，对局按你的意见继续结算');
    applyView(r);
  }
  function drawGame() {
    if (G.ui !== 'game' || !G.view || G.view.over) return;
    G.aiToken++; G.thinking = false;
    var r = cmd({ cmd: 'draw' });
    if (!r.ok) { gToast('求和失败：' + r.error); return; }
    gToast('已按和棋结束对局');
    applyView(r);
  }
  function reviewGame() {
    if (G.ui !== 'game' || !G.view) return;
    if (!G.view.over) { gToast('对局结束后点复盘可查看双方全部棋子；当前进度不亮牌'); return; }
    G.aiToken++; G.thinking = false;
    var r = cmd({ cmd: 'export' });
    if (!r.ok) { gToast('生成复盘棋谱失败：' + r.error); return; }
    var web = toWebGame(r);
    if (!web) { gToast('复盘棋谱转换失败'); return; }
    setMode('replay', { game: web });
  }
  function toWebGame(g) {
    if (!g || !g.init || !g.moves) return null;
    var init = g.init.map(function (p) { return { id: p.id, seat: p.seat, type: p.typ, r: p.r, c: p.c }; });
    var moves = g.moves.map(function (m) {
      return { rec: m.rec, seat: m.seat, type: m.type, fy: m.fy, fx: m.fx, ty: m.ty, tx: m.tx, code: m.code, def: m.def ? { seat: m.def.seat, type: m.def.typ } : null, var: false };
    });
    var posts = (g.posts || []).map(function (arr) { return (arr || []).map(function (e) { return { typ: e.typ, seat: e.seat, rec: e.rec, sub: e.sub }; }); });
    while (posts.length < moves.length + 1) posts.push([]);
    return {
      format: 'jgs', formatLabel: g.format_label || '单机对局', filename: g.filename || '我的对局', title: g.title || '',
      date: g.date || '', note: g.note || '', players: g.players || [],
      recordTotal: g.record_total != null ? g.record_total : moves.length,
      moveTotal: g.move_total != null ? g.move_total : moves.length,
      init: init, moves: moves, posts: posts,
      recorderSeat: g.recorder_seat != null ? g.recorder_seat : 0,
      firstSeat: g.first_seat != null ? g.first_seat : 0,
      end: { kind: (g.end && g.end.kind) || 'normal', winners: (g.end && g.end.winners) || [], winnerSeat: (g.end && g.end.winner_seat), flagSeat: (g.end && g.end.flag_seat), at: (g.end && g.end.at), reason: (g.end && g.end.reason) || '对局结束', quitSeat: null },
      warnings: [], deadOrder: [], quits: [], extraLine: g.extra_line || '单机四国暗棋', userTags: [], userNote: '', variations: []
    };
  }
  function saveGameSnapshot() {
    if (!G.view) { gToast('还没有开始对局，无法保存'); return; }
    var v = G.view, d = new Date();
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    var ts = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds());
    var name = '对局_' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '_' + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()) + '.json';
    var rec = { savedAt: Date.now(), name: name, time: ts, mode: G.gameMode, engines: G.seatEngines.slice(), moveNo: v.moveNo, over: !!v.over, log: (v.log || []).map(function (r) { return r.no + ' ' + gameLogText(r); }) };
    G.savedGames.unshift(rec); if (G.savedGames.length > 30) G.savedGames.length = 30;
    saveHist(); gToast('已保存到历史对局：' + name);
  }
  function exportGameFile() {
    if (!G.view) { gToast('还没有开始对局，无法导出'); return null; }
    var raw;
    try { raw = __gameCommand(JSON.stringify({ cmd: 'export' })); }
    catch (e) { gToast('导出失败：' + e); return null; }
    var data;
    try { data = JSON.parse(raw); } catch (e) { gToast('导出棋谱解析失败'); return null; }
    if (!data || data.ok === false) { gToast('导出失败：' + ((data && data.error) || '未知错误')); return null; }
    var d = new Date(), p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var stamp = d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '_' + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds());
    var name = '烽火军棋_' + (G.view.over ? '终局' : '进行中') + '_' + (G.view.moveNo || 0) + '手_' + stamp + '.fhgame.json';
    return { name: name, content: JSON.stringify(data, null, 2), finished: !!G.view.over };
  }
  function shareGame() {
    var file = exportGameFile(); if (!file) return;
    if (!file.finished) gToast('提示：未结束文件含完整布阵，只发给排查人员，勿发给对手');
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.shareTextFile === 'function') {
        window.AndroidBridge.shareTextFile(file.name, file.content);
        return;
      }
    } catch (e) { gToast('系统分享失败，改为下载文件'); }
    try {
      var blob = new Blob([file.content], { type: 'application/json;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = file.name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
      gToast('已导出棋谱文件');
    } catch (e) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(file.content).then(function () { gToast('已复制棋谱文本，可粘贴发送'); }, function () { gToast('当前环境不支持导出，请截图反馈'); });
      } else gToast('当前环境不支持导出，请截图反馈');
    }
  }

  // ---------------- 弹窗 ----------------
  var RULES_BASIC = [
    '1. 四国军棋 4 方对弈：每方 25 枚棋子，共 100 枚；棋盘 129 个落点。连横合纵时对座两家结盟，乱世争锋时四家各自为战。',
    '2. 公路线细、铁路线粗：公路每步只能走 1 格；铁路无阻挡时可沿直线走任意格；工兵在铁路上可任意拐弯，其他棋子不能转直角弯，只能直行或走弧形铁路。',
    '3. 行营是安全岛，营内棋子不能被攻击；任何棋子进入大本营后不能再移动。',
    '4. 布阵限制：炸弹不能放第一排（锋线）；地雷只能放最后两行；军旗必须放在大本营；行营格不能摆子。',
    '5. 吃子大小：司令 > 军长 > 师长 > 旅长 > 团长 > 营长 > 连长 > 排长 > 工兵。同军衔同归于尽；炸弹与任何棋子相遇同归于尽；工兵挖雷后存活，其他棋子碰雷阵亡。',
    '6. 胜负：军旗被扛、无子可动，或超时次数达到上限判负；连续 120 回合无吃子判和。'
  ];
  var RULES_DISPUTE = [
    '1. 扛旗前是否必须挖完地雷：有平台只需清出通路，有平台要求清光。本软件：必须清除该方全部 3 颗地雷后才能扛军旗；地雷被工兵排掉或被炸掉都算清除。',
    '2. 工兵规则：本软件采用标准口径，只有工兵能排雷，也只有工兵能在铁路上任意转弯；不启用工兵继承。',
    '3. 进入大本营后能否移动：本软件：任何棋子进入大本营后都不能再移动；大本营内的普通棋子可以被攻击；军旗只能放在大本营。',
    '4. 炸弹能否炸军旗：有规则炸弹可带走军旗，有规则不能。本软件：炸弹撞军旗时炸弹自毁、军旗无损，不算扛旗。',
    '5. 司令阵亡是否亮旗：本软件采用标准规则，一方司令阵亡后，立即亮出该方军旗位置，全桌可见；只亮军旗，不公开其他暗子。',
    '6. 同盟能否进入本方行营或大本营：本软件：不能；同盟之间不能互相攻击，同盟棋子也不得进入本方行营和大本营。',
    '7. 和棋与超时：连续 120 回合无吃子判和；每步限时 25 秒，累计 5 次超时判负；无任何合法走法判负。'
  ];
  var RULES_SPECIAL = [
    '1. 暗棋可见性：默认严格暗棋，对局中只显示己方棋子；队友和对手都是空白暗子；即使己方棋子被吃，也不显示吃子方是谁。例外：某一方司令阵亡后，该方军旗位置公开亮出。整局结束后点“复盘”进入复盘页，才展示双方全部棋子。',
    '2. 游戏模式：连横合纵为对座 2v2，上方是队友、左右是对手；乱世争锋为四家各自为战，最后存活者获胜。默认连横合纵。',
    '3. 引擎分配：开局不手选引擎，系统自动把烽火、星火、燎原三个不同引擎随机分给 3 个 AI 座位；玩家和对手卡片显示各座位简要介绍。',
    '4. AI 信息限制：AI 只能读取自己视角的观察与事件，不能读取全明牌；可从公开走法推断，例如走过铁路拐弯路线的敌子按工兵推断；某方司令阵亡后公开的军旗位置，AI 也同样可见。',
    '5. 手动标记：右键点击棋子弹出标记选框，可选“师、军、司、旅、团、营、连、排、炸、雷、工、旗、?”或清除标记；仅本地显示，不影响走棋；安卓可长按棋子打开标记。',
    '6. 落点提示：合法落点用己方棋子当前颜色的小圆点表示，不带外圈；暗棋棋子背面保持空白。',
    '7. 公开披露规则：已通过铁路拐弯（或排雷）公开为工兵的棋子发起攻击时——若工兵阵亡、守方存活，则守方是普通作战棋子且军衔高于工兵（非地雷、非炸弹）；若双方同归于尽，则守方为炸弹或同级工兵（不能排除炸弹）；若工兵排雷后存活、守方阵亡，则守方确定是地雷。司令与暗子同归于尽且对方未亮旗，则对方确定为炸弹；撞雷阵亡则守方为地雷；碰旗被拒则守方为军旗；炸弹撞旗自毁则守方为军旗、攻方为炸弹。上述事实同步披露给所有座位。',
    '8. 布阵来源：玩家与 AI 统一使用导入的布局模板布阵，不再使用随机布阵生成棋子位置。未移动过的第一排棋子只能是普通作战子（非雷、非炸、非旗）；移动过的棋子确定不是地雷、军旗；最后两排完整且未移动时，非大本营格地雷先验约为 1/3，大本营格因可能是军旗约为 1/6。',
    '9. AI 工兵保守选步：目标已排除地雷、炸弹、军旗时，AI 不会把工兵白送给普通作战子（有别的合法走法时）；未暴露的工兵不会无收益地走铁路拐弯暴露身份，除非该步可能排雷、换炸、扛旗、进空行营或抢铁路枢纽；确实无其他合法走法时才兜底。'
  ];
  function closeModal() { $('gModalWrap').innerHTML = ''; G.markOpen = false; $('gMarkWrap').innerHTML = ''; }
  function openRules() {
    var body = '<h3>一、基本规则</h3>' + RULES_BASIC.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') +
      '<h3>二、争议规则（本软件采用口径）</h3>' + RULES_DISPUTE.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') +
      '<h3>三、特殊规则（本软件）</h3>' + RULES_SPECIAL.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('');
    $('gModalWrap').innerHTML = '<div class="g-mask" data-act="modal-mask"><div class="g-modal rules" data-panel="1">' +
      '<div class="gm-head"><h2>游戏规则</h2><span>当前生效规则 · 含争议规则口径</span></div>' +
      '<div class="g-rules-scroll">' + body + '</div>' +
      '<div class="g-rules-foot"><label><input type="checkbox" id="gAllyPublic"' + (G.allyPublic ? ' checked' : '') + '> 下一局起，队友棋子对我公开（默认不公开，可在此修改）</label>' +
      '<button class="g-close-btn" data-act="modal-close">关闭</button></div></div></div>';
    var chk = $('gAllyPublic');
    if (chk) chk.addEventListener('change', function () { G.allyPublic = !!chk.checked; gToast('公开规则已更新，下一局生效'); });
  }
  function openHistory() {
    var list = G.savedGames.slice().sort(function (a, b) { return (b.savedAt || 0) - (a.savedAt || 0); });
    var html = '';
    if (!list.length) html = '<div class="g-empty">还没有历史对局，对局中点“保存”或“暂存”后会出现在这里。</div>';
    else list.slice(0, 30).forEach(function (r) {
      var mode = r.mode === 'chaos' ? '乱世争锋' : '连横合纵';
      var ens = (r.engines || []).filter(function (e) { return e !== 'player'; }).map(function (e) { return ENG_NAME[e] || e; }).join('/');
      html += '<div class="g-hitem"><div><b>' + esc(r.name || '对局') + '</b><span>' + esc(r.time || '') + ' · 第 ' + (r.moveNo || 0) + ' 手 · ' + (r.over ? '已结束' : '未结束') + ' · ' + mode + (ens ? ' · AI：' + ens : '') + '</span></div></div>';
    });
    $('gModalWrap').innerHTML = '<div class="g-mask" data-act="modal-mask"><div class="g-modal history" data-panel="1">' +
      '<div class="gm-head"><h2>历史对局</h2></div>' +
      '<div class="g-rec-head" style="margin-bottom:4px">棋谱库共 ' + list.length + ' 局（保存/暂存的对局）</div>' +
      '<div class="g-history-body">' + html + '</div>' +
      '<div class="g-history-foot"><button class="g-close-btn" data-act="modal-close">关闭</button></div></div></div>';
  }

  // ---------------- 标记菜单 ----------------
  function openMarkMenu(piece, clientX, clientY) {
    if (!piece || piece.setup || G.ui !== 'game' || !G.view || G.view.over) return;
    var pid = String(piece.id), cur = G.marks[pid] || '';
    G.markPid = pid; G.markOpen = true;
    var root = $('gameRoot'), stage = $('gStage'), sr = stage.getBoundingClientRect();
    var sw = stage.offsetWidth || 1200, sh = stage.offsetHeight || 800;
    var sx = (clientX - sr.left) / sr.width * sw, sy = (clientY - sr.top) / sr.height * sh;
    var mw = 246, mh = 188;
    sx = Math.max(8, Math.min(sx, sw - mw - 8)); sy = Math.max(8, Math.min(sy, sh - mh - 8));
    var opts = MARK_OPTS.map(function (o) { return '<button class="' + (cur === o ? 'on' : '') + '" data-act="mark" data-opt="' + esc(o) + '">' + esc(o) + '</button>'; }).join('');
    $('gMarkWrap').innerHTML = '<div class="g-markmenu" style="left:' + Math.round(sx) + 'px;top:' + Math.round(sy) + 'px">' +
      '<div class="gmm-title">标记这枚棋子</div><div class="gmm-sub">仅本地显示，不影响走棋</div>' +
      '<div class="gmm-opts">' + opts + '</div>' +
      '<div class="gmm-foot"><button class="red" data-act="mark-clear">清除标记</button><button data-act="mark-cancel">取消</button></div></div>';
  }
  function closeMarkMenu() { G.markOpen = false; G.markPid = null; $('gMarkWrap').innerHTML = ''; }

  // ---------------- 事件 ----------------
  function onBoardTap(clientX, clientY) {
    var hit = nodeHitAt(clientX, clientY); if (!hit) return;
    if (G.ui === 'setup') {
      if (hit.r >= 11 && hit.r <= 16 && hit.c >= 6 && hit.c <= 10) setupCellClick(hit.r - 11, hit.c - 6);
      return;
    }
    if (!G.view || G.view.over || G.thinking) return;
    if (G.view.turnSeat !== 0 || G.view.eliminated[0]) { gToast('现在是电脑行棋，请稍候'); return; }
    var v = G.view;
    if (G.selected && v.legal) {
      var m = null;
      for (var i = 0; i < v.legal.length; i++) {
        var x = v.legal[i];
        if (x.fr === G.selected.r && x.fc === G.selected.c && x.tr === hit.r && x.tc === hit.c) { m = x; break; }
      }
      if (m) { submitHumanMove(G.selected, { r: hit.r, c: hit.c }); return; }
    }
    var pc = pieceAt(hit.r, hit.c);
    if (pc && pc.seat === 0) {
      if (G.selected && G.selected.r === hit.r && G.selected.c === hit.c) G.selected = null;
      else G.selected = { r: hit.r, c: hit.c };
    } else { G.selected = null; }
    renderCurrent();
  }
  function bindEvents() {
    var stage = $('gStage');
    stage.addEventListener('click', function (e) {
      // 长按打开标记菜单后，抬手浏览器还会补发一次 click；这次 click 不能再把菜单关掉
      if (G.suppressClick && Date.now() < G.suppressClick) { G.suppressClick = 0; e.preventDefault(); return; }
      var target = e.target;
      var panel = target.closest ? target.closest('[data-panel]') : null;
      var el = target.closest ? target.closest('[data-act]') : null;
      if (el) {
        var act = el.getAttribute('data-act');
        if (act === 'modal-mask') {
          if (target === el) closeModal();
          return;
        }
        if (act === 'modal-close') { closeModal(); return; }
        if (act === 'mark') {
          var opt = el.getAttribute('data-opt'); if (G.markPid) { G.marks[G.markPid] = opt; gToast('已标记为「' + opt + '」'); }
          closeMarkMenu(); renderBoard(); return;
        }
        if (act === 'mark-clear') {
          if (G.markPid) { delete G.marks[G.markPid]; gToast('已清除该棋子标记'); }
          closeMarkMenu(); renderBoard(); return;
        }
        if (act === 'mark-cancel') { closeMarkMenu(); return; }
        if (G.markOpen && !(el.closest && el.closest('.g-markmenu'))) closeMarkMenu();
        switch (act) {
          case 'mode-replay': setMode('replay'); return;
          case 'hist': closeMarkMenu(); openHistory(); return;
          case 'rules': closeMarkMenu(); openRules(); return;
          case 'mode': G.gameMode = el.getAttribute('data-mode') === 'chaos' ? 'chaos' : 'allies'; renderCurrent(); return;
          case 'start': startGame(); return;
          case 'random': randomLayout(); return;
          case 'mirror': mirrorLayout(); return;
          case 'fav': if (G.layoutKey) toggleFavorite(G.layoutKey); else gToast('请先选一套布局或保存当前布阵'); return;
          case 'cat': G.cat = el.getAttribute('data-cat') || '全部'; G.sub = '全部'; renderCurrent(); return;
          case 'sub': G.sub = el.getAttribute('data-sub') || '全部'; renderCurrent(); return;
          case 'pick-layout':
            var k = el.getAttribute('data-key') || '';
            applyLayout(k); renderCurrent(); return;
          case 'star':
            e.stopPropagation();
            toggleFavorite(el.getAttribute('data-key')); return;
          case 'del-saved':
            e.stopPropagation();
            deleteSaved(el.getAttribute('data-key')); return;
          case 'save-layout': saveCurrentLayout(); return;
          case 'del-current-saved': if (G.layoutKey) deleteSaved(G.layoutKey); return;
          case 'back-setup':
            if (G.thinking) { gToast('请等待当前 AI 思考结束，或点“结束”终止对局'); return; }
            if (G.view && !G.view.over) { gToast('请等待当前走子或 AI 思考结束'); return; }
            G.aiToken++; G.thinking = false; G.view = null; G.selected = null; G.ui = 'setup'; G.overNotified = false; G.markOpen = false; $('gMarkWrap').innerHTML = '';
            closeModal(); renderCurrent(); return;
          case 'again':
            G.view = null; G.selected = null; G.ui = 'setup'; G.overNotified = false; G.markOpen = false; $('gMarkWrap').innerHTML = '';
            closeModal(); startGame(); return;
          case 'review': reviewGame(); return;
          case 'share-game': shareGame(); return;
          case 'save-game': saveGameSnapshot(); return;
          case 'resign': resignGame(); return;
          case 'draw': drawGame(); return;
          case 'end': endGame(); return;
          case 'retry-ai': G.aiError = null; if (G.view && !G.view.over) { G.thinking = false; maybeStartAi(); } return;
          default: return;
        }
      }
      if (G.markOpen) { closeMarkMenu(); }
    });

    var fit = $('gBoardFit');
    fit.addEventListener('click', function (e) {
      if (G.suppressClick && Date.now() < G.suppressClick) { e.preventDefault(); e.stopPropagation(); return; }
      onBoardTap(e.clientX, e.clientY);
    });
    fit.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      if (G.ui !== 'game' || !G.view || G.view.over) return;
      var hit = nodeHitAt(e.clientX, e.clientY); if (!hit) return;
      var pc = pieceAt(hit.r, hit.c); if (pc) openMarkMenu(pc, e.clientX, e.clientY);
    });
    var pressTimer = null, pressStart = null, pressHit = null;
    fit.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (G.ui !== 'game' || !G.view || G.view.over) return;
      pressStart = { x: e.clientX, y: e.clientY };
      pressHit = nodeHitAt(e.clientX, e.clientY);
      pressTimer = setTimeout(function () {
        pressTimer = null;
        if (!pressHit) return;
        var pc = pieceAt(pressHit.r, pressHit.c);
        if (pc && !pc.setup) { G.suppressClick = Date.now() + 450; openMarkMenu(pc, pressStart.x, pressStart.y); }
      }, 550);
    });
    function cancelPress(e) {
      if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
      if (pressStart && e && (e.clientX !== undefined)) {
        if (Math.abs(e.clientX - pressStart.x) > 10 || Math.abs(e.clientY - pressStart.y) > 10) pressHit = null;
      }
    }
    fit.addEventListener('pointermove', cancelPress);
    fit.addEventListener('pointerup', function () { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } pressHit = null; });
    fit.addEventListener('pointercancel', function () { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } pressHit = null; });

    // 复盘顶栏与本地棋谱库弹窗里的“下棋”入口（首次启动自动弹棋谱库时也能直接进下棋）
    var bg = $('btnModeGame');
    if (bg) bg.addEventListener('click', function () { setMode('game'); });
    var bgl = $('btnModeGameLib');
    if (bgl) bgl.addEventListener('click', function (e) { e.stopPropagation(); setMode('game'); });

    window.addEventListener('resize', fitGame);
    window.addEventListener('orientationchange', function () { setTimeout(fitGame, 180); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if ($('gModalWrap').innerHTML) { closeModal(); }
        else if (G.markOpen) { closeMarkMenu(); }
      }
    });
  }
  var wasCompact = null;
  function fitGame() {
    var root = $('gameRoot'); if (!root) return;
    var compact = compactNow();
    root.classList.toggle('compact', compact);
    var stage = $('gStage');
    if (compact) {
      stage.style.transform = 'none';
    } else {
      var sc = Math.min(window.innerWidth / 1200, window.innerHeight / 800);
      if (!isFinite(sc) || sc <= 0) sc = 1;
      stage.style.transform = 'scale(' + sc + ')';
    }
    // 棋盘按中栏实际大小等比缩放
    var wrap = $('gBoardWrap'), fit = $('gBoardFit');
    var cw = wrap.clientWidth - 8, ch = wrap.clientHeight - 8;
    var bs = Math.min(cw / BW, ch / BH);
    if (!isFinite(bs) || bs <= 0) bs = 1;
    fit.style.transform = 'scale(' + bs + ')';
    if (wasCompact !== null && wasCompact !== compact && $('gameRoot').classList.contains('on')) renderCurrent();
    wasCompact = compact;
  }

  function init() {
    var raw = window.__FH_LAYOUTS__ || [];
    G.layouts = raw.map(function (it, i) { return { key: 'b:' + (it.id || i), id: it.id || ('l' + i), name: it.name || ('布局' + (i + 1)), category: it.category || '进攻布局', desc: it.desc || '', grid: (it.grid || []).map(function (r) { return String(r); }) }; }).filter(function (it) { return it.grid.length === 6; });
    loadStore();
    buildBoardBase();
    bindEvents();
    fitGame();
    if (G.layouts.length) applyLayout(G.layouts[0].key, true);
    var mode = 'replay';
    try { mode = localStorage.getItem(LS_MODE) || 'replay'; } catch (_) { }
    if (mode === 'game') setMode('game');
  }

  window.__fhGameMode = setMode;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();