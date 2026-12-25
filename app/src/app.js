/* 四国军棋复盘 · 界面与交互 v4（新增一键显示军衔、走子箭头、走法说明与视觉优化） */
(function () {
  'use strict';
  var J = window.JunqiEngine;
  var CHAR = J.UNI_CHAR, SEAT_NAME = J.SEAT_NAME, UNI_NAME = J.UNI_NAME;
  var $ = function (id) { return document.getElementById(id); };

  // 棋盘逻辑坐标系：675 × 624，中心 (327.5, 315)
  var BW = 675, BH = 624, CX = 327.5, CY = 315;
  // v4.0.4：四个统一 160×160 正方形伤亡框，以棋盘中心对称；disp 0右下 / 1右上 / 2左上 / 3左下
  var OFFSET_X = [448.5, 448.5, 66.5, 66.5];
  var OFFSET_Y = [423, 41, 41, 423];
  var BOX_W = [160, 160, 160, 160];
  var BOX_H = [160, 160, 160, 160];

  var S = {
    games: [], gi: -1, game: null, k: 0, state: null,
    rot: 0, playing: false, timer: null, speed: 650,
    elMap: {}, uid: 0, noteOpen: false, libraryKey: null
  };

  // 棋谱库 / 导入 / 本地持久化状态
  var app = {
    metas: new Map(),      // key -> meta
    blobs: new Map(),      // key -> ArrayBuffer（本次会话缓存）
    db: null, dbPromise: null, dbFailed: false, dbWarned: false,
    worker: null, workerBroken: false, wsSeq: 0, wcbs: {},
    openKey: null,
    libSearchTimer: null, libRenderRaf: 0, libLastRender: 0,
    libView: { list: [], total: 0, rowH: 64, start: -1, end: -1, scrollRaf: 0, cols: 1, cardW: 180, cardH: 120, rows: 0 },
    libViewMode: 'list', ktTab: 'all', playlistQuery: '', ctx: null
  };
  var imp = {
    running: false, finished: true, totalExpected: 0, enqueued: 0,
    processed: 0, added: 0, dup: 0, failed: 0, streamDone: true,
    entries: [], pendingSave: [], firstAddedKey: null
  };

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function isCompact() { return document.documentElement.classList.contains('compact'); }
  function stripExt(n) { return String(n || '').replace(/\.[^.\\/]+$/, ''); }

  // ---------------- 棋手名 → 棋谱标题 ----------------
  function cleanName(n) {
    n = String(n == null ? '' : n).replace(/[\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim();
    return n;
  }
  function usableName(n) {
    n = cleanName(n);
    if (!n) return false;
    if (/^(玩家[0-9]*|空位|\(空\)|（空位）|null|undefined|unknown|匿名玩家?)$/i.test(n)) return false;
    return true;
  }
  // 自动提取两位主要棋手（优先记录者 + 先手；不足时按座位顺序补足）
  function makeTitle(data) {
    var raw = data.players || [];
    var picks = [];
    function addAt(s) {
      if (s === undefined || s === null || s < 0 || s > 3) return;
      var n = cleanName(raw[s]);
      if (usableName(n) && picks.indexOf(n) < 0) picks.push(n);
    }
    addAt(data.recorderSeat);
    addAt(data.firstSeat);
    for (var i = 0; i < 4 && picks.length < 2; i++) addAt(i);
    if (!picks.length) return stripExt(data.filename || '未命名棋谱') || '未命名棋谱';
    if (picks.length === 1) return picks[0];
    return picks[0] + ' vs ' + picks[1];
  }

  // ---------------- 坐标：canonical (r,c) → 675×624 像素 ----------------
  function point(r, c) {
    if (r <= 5) return { x: 260 + (c - 6) * 33.75, y: 44 + r * 33.8 };         // 上方
    if (r >= 11) return { x: 260 + (c - 6) * 33.75, y: 417 + (r - 11) * 33.8 };  // 下方
    if (c <= 5) return { x: 56 + c * 33.8, y: 247 + (r - 6) * 34 };             // 左方
    return { x: 430 + (c - 11) * 33.8, y: 247 + (r - 6) * 34 };                // 右方
  }
  function rp(x, y, rot) {
    for (var i = 0; i < rot; i++) {
      var nx = CX - (y - CY), ny = CY + (x - CX);
      x = nx; y = ny;
    }
    return { x: x, y: y };
  }
  function pieceXY(r, c, rot) { var p = point(r, c); return rp(p.x, p.y, rot); }
  function f1(n) { return (Math.round(n * 10) / 10).toFixed(1); }

  // ---------------- 棋盘 SVG ----------------
  function buildSVG(rot) {
    var TINT = ['#fbeee0', '#f2ecfa', '#e9f3ec', '#e8eff9'];
    // 每家座位底色：按该家 30 个格点在当前旋转角度下的包围盒动态计算（四家永远对齐）
    var tints = [];
    for (var ts = 0; ts < 4; ts++) {
      var tcl = J.CELLS[ts], mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9;
      for (var ti = 0; ti < tcl.length; ti++) {
        var tp0 = point(tcl[ti][0], tcl[ti][1]), tpr = rp(tp0.x, tp0.y, rot);
        if (tpr.x < mnx) mnx = tpr.x; if (tpr.x > mxx) mxx = tpr.x;
        if (tpr.y < mny) mny = tpr.y; if (tpr.y > mxy) mxy = tpr.y;
      }
      tints.push({ x: mnx - 21.5, y: mny - 16.5, w: (mxx - mnx) + 43, h: (mxy - mny) + 33, fill: TINT[ts], seat: ts });
    }
    var model = boardModel(), nodes = model.nodes;
    var s = '';
    tints.forEach(function (t) {
      s += '<rect x="' + f1(t.x) + '" y="' + f1(t.y) + '" width="' + f1(t.w) + '" height="' + f1(t.h) + '" rx="10" fill="' + t.fill + '"/>';
    });
    s += '<g transform="rotate(' + (rot * 90) + ' ' + CX + ' ' + CY + ')">';
    function seg(a, b) {
      var p0 = point(a.r, a.c), q0 = point(b.r, b.c);
      return 'x1="' + f1(p0.x) + '" y1="' + f1(p0.y) + '" x2="' + f1(q0.x) + '" y2="' + f1(q0.y) + '"';
    }
    // ① 公路（细线）
    s += '<g stroke="#c9bfae" stroke-width="1.25" fill="none" stroke-linecap="round">';
    nodes.forEach(function (n) { n.roads.forEach(function (k) { if (k > n.r * 17 + n.c) s += '<line ' + seg(n, nodes.get(k)) + '/>'; }); });
    s += '</g>';
    // ② 铁路（粗线；直通与切角都用直线段）
    s += '<g stroke="#584a38" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round">';
    nodes.forEach(function (n) { n.rails.forEach(function (k) { if (k > n.r * 17 + n.c) s += '<line ' + seg(n, nodes.get(k)) + '/>'; }); });
    s += '</g>';
    // ③ 兵站 / 中央九宫节点（小圆点）
    s += '<g fill="#fffdf8" stroke="#9b8c78" stroke-width="1.15">';
    nodes.forEach(function (n) {
      if (n.camp || n.hq) return;
      var p = point(n.r, n.c);
      if (n.center) s += '<circle cx="' + f1(p.x) + '" cy="' + f1(p.y) + '" r="2.7" stroke="#4f463a" stroke-width="1.35"/>';
      else s += '<circle cx="' + f1(p.x) + '" cy="' + f1(p.y) + '" r="2.3"/>';
    });
    s += '</g>';
    // ④ 行营（大圆）
    s += '<g fill="#fffaf0" stroke="#a98c5c" stroke-width="1.35">';
    model.campKeys.forEach(function (k) {
      var n = nodes.get(k), p = point(n.r, n.c);
      s += '<circle cx="' + f1(p.x) + '" cy="' + f1(p.y) + '" r="7.4"/>';
    });
    s += '</g>';
    // ⑤ 大本营（金色方形 + 内芯，和行营明显区分）
    s += '<g stroke="#9a6a20" stroke-width="1.45">';
    model.hqKeys.forEach(function (k) {
      var n = nodes.get(k), p = point(n.r, n.c);
      s += '<rect x="' + f1(p.x - 5) + '" y="' + f1(p.y - 5) + '" width="10" height="10" rx="1.6" fill="#fbe7b6"/>';
      s += '<rect x="' + f1(p.x - 2) + '" y="' + f1(p.y - 2) + '" width="4" height="4" rx="0.6" fill="#b8842f" stroke="none"/>';
    });
    s += '</g>';
    s += '</g>';
    $('boardSvg').innerHTML = s;
  }

  // ---------------- 加载 / 切换 ----------------
  function prepareGame(g) {
    g.uid = ++S.uid;
    g.reveal = [true, false, false, false];   // 默认下方（橙方）明牌
    g.revealBeforeAll = g.reveal.slice();     // 记录“显示全部军衔”之前的状态，便于一键恢复
    g.annots = {}; g.marks = new Set(); g.manual = new Set();
    g.keymarks = {}; g.variations = []; g.tags = []; g._hints = null;
    g.undoStack = []; g.redoStack = [];
    if (!g._title) {
      g._title = makeTitle({
        players: (g.players || []).map(function (p) { return p && p.name; }),
        recorderSeat: g.recorderSeat, firstSeat: g.firstSeat, filename: g.filename
      });
    }
    return g;
  }
  function refreshGameSelect() {
    var btn = $('btnSwitchGame');
    if (btn && S.game) btn.title = '切换棋谱 · 当前：' + (S.game._title || S.game.filename);
  }
  function addGame(g) {
    prepareGame(g); S.games.push(g); S.libraryKey = null; app.openKey = null; S.sampleKey = null;
    refreshGameSelect(); selectGame(S.games.length - 1);
  }
  function selectGame(idx) {
    stopPlay();
    exitVariation(false, true);
    S.gi = idx; S.game = S.games[idx]; S.k = 0; S.rot = 0; S.state = null; S.noteOpen = false;
    buildPieces();
    buildSVG(0);
    renderAll(false);
    refreshGameSelect();
    scheduleHints();
  }
  function loadSample(key) {
    try {
      var sm = window.__SAMPLES__;
      if (!sm || !sm[key]) { toast('内置示例缺失'); return; }
      stopPlay();
      loadBytes(b64ToBytes(sm[key].b64), sm[key].name);
      S.sampleKey = key;
      if (S.game) S.game._sampleKey = key;
      refreshGameSelect();
    } catch (err) { toast('示例载入失败：' + (err && err.message ? err.message : err)); }
  }
  function b64ToBytes(b64) {
    var bin = atob(b64), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function toast(msg) {
    var old = document.querySelectorAll('.toast');
    for (var i = 0; i < old.length; i++) old[i].remove();
    var el = document.createElement('div'); el.className = 'toast'; el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, isCompact() ? 2200 : 3000);
  }
  function loadBytes(bytes, name) {
    var g = J.parseAuto(bytes, name);
    addGame(g);
  }

  // ---------------- 棋子 DOM ----------------
  function buildPieces() {
    var layer = $('piecesLayer'); layer.innerHTML = ''; S.elMap = {};
    var g = S.game; if (!g) return;
    g.init.forEach(function (p) {
      var el = document.createElement('div');
      el.className = 'piece s' + p.seat;
      el.dataset.id = String(p.id);
      el.style.left = '0px'; el.style.top = '0px'; el.style.opacity = '0';
      layer.appendChild(el);
      S.elMap[p.id] = el;
    });
  }

  // ---------------- 渲染总入口 ----------------
  function refresh(st, animate) {
    S.state = st;
    renderBoard(st, animate);
    renderLeft(st);
    renderCasualties(st);
    renderRight(st);
  }
  function renderAll(animate) {
    if (!S.game) return;
    refresh((app.var && app.var.active) ? computeVarState() : J.computeState(S.game, S.k), !!animate);
  }

  function renderBoard(st, animate) {
    var g = S.game; if (!g) return;
    var layer = $('piecesLayer');
    var allow = !!animate && $('chkAnim').checked;
    if (!allow) layer.classList.add('noanim');
    var lastMove = (st.last && ((app.var && app.var.active) ? app.var.moves.length > 0 : S.k > 0)) ? st.last.move : null;
    var destId = lastMove ? st.grid[lastMove.ty * 17 + lastMove.tx] : -1;
    st.pieces.forEach(function (p) {
      var el = S.elMap[p.id]; if (!el) return;
      var xy = pieceXY(p.r, p.c, S.rot);
      el.style.left = xy.x.toFixed(2) + 'px';
      el.style.top = xy.y.toFixed(2) + 'px';
      var alive = p.alive && !p.dead;
      el.classList.toggle('dead', !alive);
      el.style.opacity = alive ? '1' : '';
      var rev = !!g.reveal[p.seat];
      el.textContent = (alive && rev) ? (isCompact() ? CHAR[p.type] : UNI_NAME[p.type]) : '';
      el.classList.toggle('revealed', alive && rev);
      el.classList.toggle('marked', g.marks.has(String(p.id)));
      el.classList.toggle('lastmove', alive && destId !== undefined && destId === p.id);
      el.title = alive ? (SEAT_NAME[p.seat] + ' ' + (rev ? UNI_NAME[p.type] : '暗牌') + ' · 右键/长按添加或取消记号') : '';
    });
    renderMoveOverlay(st);
    if (app.var && app.var.active) drawVarLayer(st);
    if (!allow) {
      void layer.offsetWidth;
      layer.classList.remove('noanim');
    }
  }

  // ---------------- 本步走子高亮：金色起点环 + 落点环 + 指向箭头 ----------------
  function renderMoveOverlay(st) {
    var el = $('moveLayer'); if (!el) return;
    var g = S.game;
    var m = (st && st.last && ((app.var && app.var.active) ? app.var.moves.length > 0 : S.k > 0)) ? st.last.move : null;
    if (!m || (m.fy === m.ty && m.fx === m.tx)) { el.innerHTML = ''; return; }
    var a = pieceXY(m.fy, m.fx, S.rot);
    var b = pieceXY(m.ty, m.tx, S.rot);
    var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1) { el.innerHTML = ''; return; }
    var ux = dx / len, uy = dy / len, px = -uy, py = ux;
    var gold = '#d97706', soft = 'rgba(255,253,248,.92)';
    var h = '';
    // 起点：虚线圈
    h += '<circle cx="' + a.x.toFixed(1) + '" cy="' + a.y.toFixed(1) + '" r="15.5" fill="rgba(255,248,235,.18)" stroke="' + soft + '" stroke-width="4.4"/>';
    h += '<circle cx="' + a.x.toFixed(1) + '" cy="' + a.y.toFixed(1) + '" r="15.5" fill="none" stroke="' + gold + '" stroke-width="2" stroke-dasharray="4.5 3.5" opacity=".95"/>';
    // 落点：实线圈 + 柔光
    h += '<circle cx="' + b.x.toFixed(1) + '" cy="' + b.y.toFixed(1) + '" r="16" fill="rgba(245,158,11,.13)" stroke="' + soft + '" stroke-width="5"/>';
    h += '<circle cx="' + b.x.toFixed(1) + '" cy="' + b.y.toFixed(1) + '" r="16" fill="none" stroke="' + gold + '" stroke-width="2.6"/>';
    // 两格间距较大时画连接线（只画两环之间露出的部分）
    var sx = a.x + ux * 17, sy = a.y + uy * 17;
    var ex = b.x - ux * 18, ey = b.y - uy * 18;
    if ((ex - sx) * ux + (ey - sy) * uy > 9) {
      h += '<line x1="' + sx.toFixed(1) + '" y1="' + sy.toFixed(1) + '" x2="' + ex.toFixed(1) + '" y2="' + ey.toFixed(1) + '" stroke="' + soft + '" stroke-width="5.4" stroke-linecap="round" opacity=".85"/>';
      h += '<line x1="' + sx.toFixed(1) + '" y1="' + sy.toFixed(1) + '" x2="' + ex.toFixed(1) + '" y2="' + ey.toFixed(1) + '" stroke="' + gold + '" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="7 5"/>';
    }
    // 指向落点的箭头（放在落点环外侧，避免压住军衔文字）
    var tipX = b.x - ux * 18.5, tipY = b.y - uy * 18.5;
    var backX = tipX - ux * 9.5, backY = tipY - uy * 9.5;
    var p1x = backX + px * 5.2, p1y = backY + py * 5.2;
    var p2x = backX - px * 5.2, p2y = backY - py * 5.2;
    h += '<path d="M ' + tipX.toFixed(1) + ' ' + tipY.toFixed(1) + ' L ' + p1x.toFixed(1) + ' ' + p1y.toFixed(1) + ' L ' + p2x.toFixed(1) + ' ' + p2y.toFixed(1) + ' Z" fill="' + gold + '" stroke="#fffdf8" stroke-width="1.2" stroke-linejoin="round"/>';
    el.innerHTML = h;
  }

  // ---------------- 一键显示 / 隐藏四家军衔 ----------------
  function allRevealed() {
    var g = S.game;
    return !!g && g.reveal.every(function (x) { return !!x; });
  }
  function syncRevealBtn() {
    var btn = $('btnRevealAll'); if (!btn) return;
    var has = !!S.game;
    btn.disabled = !has;
    var on = has && allRevealed();
    btn.classList.toggle('active', on);
    var full = btn.querySelector('.reveal-full'), short = btn.querySelector('.reveal-short');
    if (full) full.textContent = on ? '隐藏军衔' : '显示军衔';
    if (short) short.textContent = on ? '隐藏' : '军衔';
    btn.title = on ? '当前已显示四家军衔，点击恢复原来的明暗设置（V）' : '一键显示四家全部军衔，看清各方棋子与行棋（V）';
  }
  function toggleRevealAll() {
    var g = S.game; if (!g) return;
    if (allRevealed()) {
      var prev = (g.revealBeforeAll || [true, false, false, false]).slice();
      g.reveal = prev;
      toast('已恢复原来的明暗设置');
    } else {
      g.revealBeforeAll = g.reveal.slice();
      g.reveal = [true, true, true, true];
      toast(isCompact() ? '已显示四家军衔 · 点击棋子可看全名' : '已显示四家军衔 · 再点一次可恢复');
    }
    renderBoard(S.state, false);
    renderLeft(S.state);
    syncRevealBtn();
  }

  // ---------------- 伤亡表 ----------------
  function initCasBoxes() {
    var layer = $('casLayer'), html = '';
    for (var i = 0; i < 4; i++) html += '<div class="cas-box" id="casBox' + i + '"></div>';
    layer.innerHTML = html;
  }
  function renderCasualties(st) {
    var g = S.game; if (!g) return;
    for (var disp = 0; disp < 4; disp++) {
      var box = $('casBox' + disp); if (!box) continue;
      var seat = (disp + S.rot) % 4;
      box.className = 'cas-box seat' + seat;
      box.style.left = OFFSET_X[disp] + 'px'; box.style.top = OFFSET_Y[disp] + 'px';
      box.style.width = BOX_W[disp] + 'px'; box.style.height = BOX_H[disp] + 'px';
      var list = (st.cas[seat] || []).slice().sort(function (a, b) { return a.type - b.type; });
      var html = '<div class="cas-title">' + SEAT_NAME[seat] + '伤亡</div>';
      if (!list.length) {
        html += '<div class="cas-empty">暂无伤亡</div>';
      } else {
        html += '<div class="cas-grid' + (list.length > 12 ? ' many' : '') + '">';
        list.forEach(function (c) {
          var id = String(c.id), man = g.manual.has(id);
          var gray = c.type === 1 || man;
          var tip = SEAT_NAME[seat] + ' ' + UNI_NAME[c.type] + ' · ' + (c.how || '阵亡') + (man ? ' · 人工标记' : '') + ' · 左键人工标记 / 右键更多';
          html += '<div class="cas-tile' + (gray ? ' gray' : '') + '" data-id="' + id + '" data-type="' + c.type + '" title="' + esc(tip) + '">' + CHAR[c.type] + '</div>';
        });
        html += '</div>';
      }
      box.innerHTML = html;
    }
  }

  // ---------------- 左栏 ----------------
  var STATUS_TEXT = { alive: '在局', dead: '已阵亡', quit: '已退出', stuck: '困毙' };
  function renderLeft(st) {
    var g = S.game; if (!g) return;
    $('bottomNow').textContent = '当前下方：' + SEAT_NAME[S.rot % 4];
    var varOn = !!(app.var && app.var.active);
    var nextSeat = varOn ? (app.var.ended ? -1 : app.var.nextSeat) : (S.k < g.moves.length ? g.moves[S.k].seat : -1);
    var atEnd = varOn ? !!app.var.ended : S.k >= g.moves.length;
    var html = '';
    for (var pos = 0; pos < 4; pos++) {
      var seat = (pos + S.rot) % 4;
      var pl = g.players[seat] || { name: '玩家' + seat };
      var rev = !!g.reveal[seat];
      var stat = st.status[seat];
      var tail = (nextSeat === seat) ? '下一行动方' : (STATUS_TEXT[stat] || stat);
      var seatNo = (4 - pos) % 4;
      var win = atEnd && g.end && g.end.winners && g.end.winners.indexOf(seat) >= 0;
      html += '<div class="pcard' + (nextSeat === seat ? ' acting' : '') + '" data-seat="' + seat + '" title="单击切换明牌 / 暗牌；双击把棋盘旋转到该玩家视角">' +
        '<div class="pname">' + SEAT_NAME[seat] + '·' + J.SEAT_POS[pos] + '<span class="win-tag" style="display:' + (win ? '' : 'none') + '">胜</span></div>' +
        '<div class="pnick">' + esc(pl.name || '（空位）') + '</div>' +
        '<div class="pmeta">' + (isCompact() ? '' : ('座位 ' + seatNo + ' · ')) + (rev ? '明牌' : '暗牌') + ' · ' + tail + '</div>' +
        '</div>';
    }
    $('playerCards').innerHTML = html;
    syncRevealBtn();
  }

  // ---------------- 右栏 ----------------
  var INFO_SUB = { 2: '和棋', 4: '常规结束', 6: '强退', 7: '请求退出', 8: '退出判负（代码8）' };
  function evText(ev) {
    switch (ev.typ) {
      case 'dead': return SEAT_NAME[ev.seat] + ' 阵亡';
      case 'quit': return SEAT_NAME[ev.seat] + ' 认输 / 退出';
      case 'skip': return SEAT_NAME[ev.seat] + ' 超时停一手（轮空）';
      case 'timeout': return SEAT_NAME[ev.seat] + ' 超时';
      case 'gameover': return '游戏结束（' + (INFO_SUB[ev.sub] || ('代码' + ev.sub)) + '）';
      default: return ev.typ;
    }
  }
  // 面向普通玩家的走子描述：以棋手自身视角说清方向、距离与战斗结果
  function friendlyMove(g, m) {
    if (!m) return '';
    var FWD = [[-1, 0], [0, -1], [1, 0], [0, 1]];
    var RIGHT = [[0, 1], [-1, 0], [0, -1], [1, 0]];
    var dr = m.ty - m.fy, dc = m.tx - m.fx;
    var dir = '';
    if (dr || dc) {
      var fv = FWD[m.seat] || [0, 0], rv = RIGHT[m.seat] || [0, 0];
      var f = dr * fv[0] + dc * fv[1];
      var r = dr * rv[0] + dc * rv[1];
      var af = Math.abs(f), ar = Math.abs(r), dist = Math.max(af, ar);
      if (af && ar && af === ar) dir = '斜向移动 ' + dist + ' 格';
      else if (af >= ar) dir = (f > 0 ? '前进 ' : '后退 ') + af + ' 格';
      else dir = (r > 0 ? '向右 ' : '向左 ') + ar + ' 格';
    }
    var res = '';
    if (m.code === 0) res = '';
    else if (m.def) res = (J.RES_NAME[m.code] || '走') + '（' + SEAT_NAME[m.def.seat] + ' ' + UNI_NAME[m.def.type] + '）';
    else res = J.RES_NAME[m.code] || '走';
    return SEAT_NAME[m.seat] + ' ' + UNI_NAME[m.type] + (dir ? ' · ' + dir : '') + (res ? ' · ' + res : '');
  }
  function snap(g) { return JSON.stringify({ annots: g.annots, marks: Array.from(g.marks), manual: Array.from(g.manual), keymarks: g.keymarks || {} }); }
  function applySnap(g, s) { var o = JSON.parse(s); g.annots = o.annots || {}; g.marks = new Set(o.marks || []); g.manual = new Set(o.manual || []); g.keymarks = o.keymarks || {}; }
  function pushSnapshot(g, before) { g.undoStack.push(before); if (g.undoStack.length > 300) g.undoStack.shift(); g.redoStack = []; }

  // 右栏：可滚动走子历史（点击任意一步直接定位；选中后点「推演变着」从该步改走）
  function renderHistory() {
    var list = $('histList'); if (!list) return;
    var g = S.game;
    if (!g) {
      list.innerHTML = '<div class="hist-empty">导入棋谱后，这里会列出每一步走子；点击任意一步即可定位。</div>';
      if ($('histCount')) $('histCount').textContent = '0 步';
      return;
    }
    var total = g.moves.length;
    var inVar = !!(app.var && app.var.active);
    if ($('histCount')) $('histCount').textContent = total + ' 步';
    list.classList.toggle('var-on', inVar);
    var html = '<button type="button" class="hist-item' + (!inVar && S.k === 0 ? ' active' : '') + '" data-step="0" title="初始布局"><span class="hi-no">0</span><span class="hi-dot"></span><span class="hi-txt">初始布局</span></button>';
    for (var i = 0; i < total; i++) {
      var m = g.moves[i], txt = friendlyMove(g, m), no = i + 1;
      html += '<button type="button" class="hist-item s' + m.seat + (no === S.k ? ' active' : '') + '" data-step="' + no + '" title="第 ' + no + ' 步 · ' + esc(txt) + '">' +
        '<span class="hi-no">' + no + '</span><span class="hi-dot s' + m.seat + '"></span><span class="hi-txt">' + esc(txt) + '</span></button>';
    }
    list.innerHTML = html;
    requestAnimationFrame(function () {
      var act = list.querySelector('.hist-item.active');
      if (!act || !list.clientHeight) return;
      var top = act.offsetTop, h = act.offsetHeight;
      if (top < list.scrollTop + 2 || top + h > list.scrollTop + list.clientHeight - 2) {
        list.scrollTop = Math.max(0, top - list.clientHeight / 2 + h / 2);
      }
    });
  }
  function renderRight(st) {
    var g = S.game; if (!g) return;
    if (app.var && app.var.active) { renderVarRight(st); return; }
    var total = g.moves.length;
    var title = g._title || g.filename;
    $('recNow').textContent = S.k; $('recTotal').textContent = total;
    $('recState').textContent = S.k === 0 ? ' · 初始状态' : (S.k >= total ? ' · 终局' : ' · 行棋中');
    $('subTitle').textContent = title + ' · ' + g.extraLine + ' · ' + g.recordTotal + ' 条记录';
    $('subTitle').title = g.filename;
    $('phasePill').textContent = S.k === 0 ? '初始布局' : (S.k >= total ? '已终局' : ('第 ' + S.k + ' 步'));

    var range = $('rangeStep'); range.max = total; range.value = S.k; range.disabled = false;

    var statusEl = $('statusLine');
    if (S.k === 0) {
      statusEl.className = 'rp-status';
      statusEl.textContent = '已载入复盘“' + title + '”，当前为初始布局。';
    } else {
      var m = g.moves[S.k - 1];
      statusEl.className = 'rp-status';
      if (S.k >= total && g.warnings && g.warnings.length) statusEl.innerHTML = '<span class="warn">' + esc(J.endText(g)) + '（⚠ ' + esc(g.warnings[0]) + '）</span>';
      else statusEl.textContent = '第 ' + S.k + ' 步 · ' + friendlyMove(g, m);
    }
    var lines = [];
    if (S.k > 0) {
      var mv = g.moves[S.k - 1];
      lines.push('<span class="' + (mv.code === 0 ? 'quiet' : 'battle') + '">#' + mv.rec + '　' + esc(friendlyMove(g, mv)) + '</span>');
    }
    ((g.posts && g.posts[S.k]) || []).forEach(function (ev) {
      lines.push('<span class="ev">#' + ev.rec + '　' + esc(evText(ev)) + '</span>');
    });
    $('rawBox').innerHTML = lines.length ? lines.join('\n') : '—';

    renderHistory();

    var manHtml = '';
    if (g.manual.size) {
      var seen = {};
      g.manual.forEach(function (id) {
        var p = st.byId[id]; if (!p) return;
        var kk = p.seat + '-' + p.type;
        seen[kk] = (seen[kk] || 0) + 1;
      });
      Object.keys(seen).forEach(function (kk) {
        var arr = kk.split('-'), s3 = parseInt(arr[0], 10), t3 = parseInt(arr[1], 10);
        manHtml += '<span class="m' + s3 + '">' + SEAT_NAME[s3] + '的' + UNI_NAME[t3] + '人工伤亡：' + seen[kk] + ' / ' + (t3 === 1 ? 1 : seen[kk]) + '。</span>';
      });
    }
    $('manualLine').innerHTML = manHtml;

    var key = String(S.k);
    var ann = g.annots[key] || '';
    if ($('annInput').value !== ann) $('annInput').value = ann;
    $('noteBadge').style.display = ann ? '' : 'none';
    $('noteWrap').style.display = S.noteOpen ? '' : 'none';

    $('btnUndoAnn').disabled = !g.undoStack.length;
    $('btnRedoAnn').disabled = !g.redoStack.length;
    $('btnFirst').disabled = $('btnPrev').disabled = S.k === 0;
    $('btnNext').disabled = $('btnLast').disabled = S.k >= total;
    $('btnPlay').disabled = total === 0;
    updateKeymarkUI();
    renderAutoHintUI();
  }

  // ---------------- 步进 / 播放 ----------------
  function setStep(k, animate) {
    var g = S.game; if (!g) return;
    if (app.var && app.var.active) exitVariation(false, true);
    k = Math.max(0, Math.min(k, g.moves.length));
    var prev = S.k; S.k = k;
    var st = J.computeState(g, k);
    refresh(st, !!animate && Math.abs(k - prev) === 1);
  }
  function stopPlay() {
    if (S.timer) { clearTimeout(S.timer); S.timer = null; }
    S.playing = false;
    var b = $('btnPlay'); if (b) { b.textContent = '播放'; b.title = '播放 / 暂停（空格）'; }
  }
  function startPlay() {
    var g = S.game; if (!g || !g.moves.length) return;
    if (S.k >= g.moves.length) setStep(0, false);
    S.playing = true; $('btnPlay').textContent = '暂停'; $('btnPlay').title = '暂停（空格）';
    clearTimeout(S.timer);
    S.timer = setTimeout(playLoop, 120);
  }
  function playLoop() {
    if (!S.playing || !S.game) return;
    var g = S.game;
    if (S.k >= g.moves.length) { stopPlay(); return; }
    setStep(S.k + 1, true);
    if (S.k >= g.moves.length) { stopPlay(); return; }
    S.timer = setTimeout(playLoop, S.speed);
  }
  function togglePlay() { if (S.playing) stopPlay(); else startPlay(); }

  // ---------------- 标注 ----------------
  function commitNote() {
    var g = S.game; if (!g) return;
    var before = g._noteBefore;
    if (before !== undefined) {
      if (before !== snap(g)) pushSnapshot(g, before);
      g._noteBefore = undefined;
    }
  }
  function noteFocus() { var g = S.game; if (g && g._noteBefore === undefined) g._noteBefore = snap(g); }
  function noteInput() {
    var g = S.game; if (!g) return;
    noteFocus();
    var key = String(S.k), v = $('annInput').value;
    if (v.trim()) g.annots[key] = v; else delete g.annots[key];
    $('noteBadge').style.display = g.annots[key] ? '' : 'none';
  }
  function annUndo() {
    var g = S.game; if (!g || !g.undoStack.length) return;
    commitNote();
    g.redoStack.push(snap(g));
    applySnap(g, g.undoStack.pop());
    renderAll(false);
  }
  function annRedo() {
    var g = S.game; if (!g || !g.redoStack.length) return;
    commitNote();
    g.undoStack.push(snap(g));
    applySnap(g, g.redoStack.pop());
    renderAll(false);
  }
  function toggleMark(id) {
    var g = S.game; if (!g) return;
    var before = snap(g);
    if (g.marks.has(id)) g.marks.delete(id); else g.marks.add(id);
    pushSnapshot(g, before);
    if (S.libraryKey) saveMetaPatch(S.libraryKey, { marks: Array.from(g.marks) });
    renderBoard(S.state, false);
    $('btnUndoAnn').disabled = false; $('btnRedoAnn').disabled = true;
  }
  function toggleManual(id) {
    var g = S.game; if (!g) return;
    var before = snap(g);
    if (g.manual.has(id)) g.manual.delete(id); else g.manual.add(id);
    pushSnapshot(g, before);
    renderAll(false);
  }

  // ---------------- 左右面板折叠 ----------------
  var PANEL_KEY = 'junqi_panels_collapsed_v1';
  function savePanelState() {
    try {
      localStorage.setItem(PANEL_KEY, JSON.stringify({
        left: $('leftPanel').classList.contains('collapsed'),
        right: $('rightPanel').classList.contains('collapsed')
      }));
    } catch (_) { }
  }
  function syncPanelBtn(side, collapsed) {
    var b = $(side === 'left' ? 'leftCollapse' : 'rightCollapse'); if (!b) return;
    var name = side === 'left' ? '复盘玩家' : '当前记录';
    b.textContent = side === 'left' ? (collapsed ? '›' : '‹') : (collapsed ? '‹' : '›');
    b.title = (collapsed ? '展开' : '收起') + name;
    b.setAttribute('aria-label', (collapsed ? '展开' : '收起') + name);
  }
  function setPanelCollapsed(side, collapsed, persist) {
    var panel = $(side === 'left' ? 'leftPanel' : 'rightPanel'); if (!panel) return;
    if (side === 'right' && collapsed && app.var && app.var.active) exitVariation(false, true);
    panel.classList.toggle('collapsed', !!collapsed);
    syncPanelBtn(side, !!collapsed);
    if (persist) savePanelState();
    if ($('ctxMenu')) $('ctxMenu').classList.add('hidden');
    fit();
    if (S.game && S.state) { if (side === 'right') renderRight(S.state); }
  }
  function initPanelState() {
    try {
      var st = JSON.parse(localStorage.getItem(PANEL_KEY) || '{}');
      if (st.left) $('leftPanel').classList.add('collapsed');
      if (st.right) $('rightPanel').classList.add('collapsed');
      syncPanelBtn('left', !!st.left); syncPanelBtn('right', !!st.right);
    } catch (_) { }
  }

  // ---------------- 尺寸自适应（桌面 1200×730 舞台 / 安卓紧凑布局） ----------------
  function fit() {
    // 只有舞台能保持 >=92% 显示时才用三栏桌面布局；否则切紧凑布局。
    // 侧栏收起时整条面板向窗口外侧退，腾出的宽度/高度全部交给棋盘重新居中放大。
    var compact = window.innerWidth < 1104 || window.innerHeight < 672;
    var wasCompact = document.documentElement.classList.contains('compact');
    document.documentElement.classList.toggle('compact', compact);
    var stage = $('stage'), inner = $('boardInner'), board = $('board');
    var lp = $('leftPanel'), rp = $('rightPanel');
    var lpC = lp.classList.contains('collapsed'), rpC = rp.classList.contains('collapsed');
    var probe = $('safeProbe');
    function safeInset(side) {
      if (!probe) return 0;
      var prop = { top: 'paddingTop', right: 'paddingRight', bottom: 'paddingBottom', left: 'paddingLeft' }[side];
      var n = parseFloat(getComputedStyle(probe)[prop]);
      return isFinite(n) ? n : 0;
    }
    var safeT = safeInset('top'), safeR = safeInset('right'), safeB = safeInset('bottom'), safeL = safeInset('left');
    if (compact) {
      stage.style.transform = 'none';
      var gapL = lpC ? 22 : 3, gapR = rpC ? 22 : 3;
      var top = 48 + safeT;
      // 右侧宽度沿用第一版档位；左侧直接取同档宽度，不压缩、不另设动态宽度。
      var rwFull = window.innerWidth <= 680 ? 190 : (window.innerWidth <= 780 ? 212 : 226);
      var lw = lpC ? 28 : rwFull, rw = rpC ? 28 : rwFull;
      var panelH = Math.max(120, window.innerHeight - top - safeB);
      document.documentElement.classList.toggle('compact-narrow', !rpC && rwFull < 214);
      // 左栏始终贴安全区左边，右栏始终贴安全区右边：收起时是整条向屏幕外侧退，不是在中间缩成细轨
      lp.style.left = safeL + 'px'; lp.style.right = 'auto'; lp.style.top = top + 'px'; lp.style.width = lw + 'px'; lp.style.height = panelH + 'px';
      rp.style.left = (window.innerWidth - rw - safeR) + 'px'; rp.style.right = 'auto'; rp.style.top = top + 'px'; rp.style.width = rw + 'px'; rp.style.height = panelH + 'px';
      // 收起后的圆形展开按钮会探出细轨约 22px，给棋盘留出避让间距，避免压住棋盘边线
      var availLeft = safeL + lw + gapL;
      var availW = Math.max(160, window.innerWidth - safeL - safeR - lw - rw - gapL - gapR);
      var availH = Math.max(150, window.innerHeight - top - safeB - 4);
      var s = Math.min(availW / 675, availH / 624);
      if (!isFinite(s) || s <= 0) s = 1;
      board.style.left = (availLeft + Math.max(0, (availW - 675 * s) / 2)).toFixed(2) + 'px';
      board.style.top = (top + Math.max(0, (availH - 624 * s) / 2)).toFixed(2) + 'px';
      board.style.width = (675 * s).toFixed(2) + 'px';
      board.style.height = (624 * s).toFixed(2) + 'px';
      // 用 zoom 而不是 transform：让浏览器按最终像素重新栅格化文字，缩小窗口时不发虚
      inner.style.transform = 'none';
      inner.style.zoom = String(s);
    } else {
      document.documentElement.classList.remove('compact-narrow');
      lp.style.top = ''; lp.style.height = '';
      rp.style.top = ''; rp.style.height = '';
      var stageW = 1200;
      // 右侧保持第一版 245px；左侧展开时直接加宽到 245px 与右侧对齐。
      var dFullW = 245;
      var dlw = lpC ? 36 : dFullW, drw = rpC ? 36 : dFullW;
      var dlx = lpC ? 10 : 18, drx = stageW - (rpC ? 10 : 9) - drw;
      lp.style.left = dlx + 'px'; lp.style.right = 'auto'; lp.style.width = dlw + 'px';
      rp.style.left = drx + 'px'; rp.style.right = 'auto'; rp.style.width = drw + 'px';
      // 棋盘避让间距沿用第一版：左侧 24、右侧 12；侧栏收起时给圆形按钮留位。
      var dGapL = lpC ? 26 : 24, dGapR = rpC ? 26 : 12;
      var dTop = 80, dBottom = 8;
      var dAvailLeft = dlx + dlw + dGapL;
      var dAvailRight = drx - dGapR;
      var dAvailW = Math.max(300, dAvailRight - dAvailLeft);
      var dAvailH = 730 - dTop - dBottom;
      var ds = Math.min(dAvailW / 675, dAvailH / 624);
      if (!isFinite(ds) || ds <= 0) ds = 1;
      board.style.left = (dAvailLeft + Math.max(0, (dAvailW - 675 * ds) / 2)).toFixed(2) + 'px';
      board.style.top = (dTop + Math.max(0, (dAvailH - 624 * ds) / 2)).toFixed(2) + 'px';
      board.style.width = (675 * ds).toFixed(2) + 'px';
      board.style.height = (624 * ds).toFixed(2) + 'px';
      inner.style.transform = 'none';
      inner.style.zoom = String(ds);
      var sc = Math.min(window.innerWidth / 1200, window.innerHeight / 730);
      if (!isFinite(sc) || sc <= 0) sc = 1;
      stage.style.transform = 'scale(' + sc + ')';
    }
    var speedWrapFit = $('speedWrap');
    if (speedWrapFit) {
      speedWrapFit.classList.remove('open');
      var speedBtnFit = $('btnSpeed');
      if (speedBtnFit) speedBtnFit.setAttribute('aria-expanded', 'false');
    }
    if (!$('library').classList.contains('hidden')) renderLibrary();
    if (S.game && S.state) {
      if (wasCompact !== compact) {
        // 切换桌面/紧凑时重新渲染：棋子由双字改为单字，避免文字挤出棋子
        renderBoard(S.state, false);
        renderCasualties(S.state);
        renderRight(S.state);
      }
      renderLeft(S.state);
    }
  }

  // ---------------- 解析 Worker ----------------
  function gameForms(g, J) {
    var res = [], init = g.init || [];
    for (var seat = 0; seat < 4; seat++) {
      var cl = J.CELLS[seat], map = {};
      init.forEach(function (p) { if (p.seat === seat) map[p.r * 17 + p.c] = p; });
      var flag = null, cmd = null, bombs = [], backMines = 0;
      for (var i = 0; i < 30 && i < cl.length; i++) {
        var rc = cl[i], p = map[rc[0] * 17 + rc[1]]; if (!p) continue;
        var lr = Math.floor(i / 5), lc = i % 5;
        if (p.type === 12) flag = { lr: lr, lc: lc };
        else if (p.type === 1) cmd = { lr: lr, lc: lc };
        else if (p.type === 10) bombs.push({ lr: lr, lc: lc });
        else if (p.type === 11 && lr >= 4) backMines++;
      }
      if (!flag || !cmd) { res.push(''); continue; }
      var side = flag.lc <= 2 ? '旗右' : '旗左';
      var cpos = cmd.lr <= 1 ? '令前' : (cmd.lr <= 3 ? '令中' : '令后');
      var minB = bombs.length ? Math.min.apply(null, bombs.map(function (b) { return b.lr; })) : 5;
      var bpos = minB <= 1 ? '炸前' : (minB <= 3 ? '炸中' : '炸后');
      res.push(side + '·' + cpos + '·' + bpos + '·雷守' + backMines);
    }
    return res;
  }
  function workerMain() {
    var J = self.JunqiEngine;
    self.onmessage = function (e) {
      var d = e.data;
      try {
        var u8 = new Uint8Array(d.buf);
        var hash = 2166136261;
        for (var i = 0; i < u8.length; i++) { hash ^= u8[i]; hash = Math.imul(hash, 16777619); }
        hash = (hash >>> 0).toString(16);
        var g = J.parseAuto(u8, d.filename);
        var endTxt = '';
        try { endTxt = J.endText(g) || ''; } catch (_) { }
        var winners = [];
        if (g.end && g.end.winners) winners = g.end.winners.slice();
        var dateStr = '';
        try {
          var dt = (g.date instanceof Date) ? g.date : (g.date ? new Date(String(g.date)) : null);
          if (dt && !isNaN(dt.getTime())) dateStr = dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2) + '-' + ('0' + dt.getDate()).slice(-2);
          else if (g.date) dateStr = String(g.date).slice(0, 10);
        } catch (_) { }
        self.postMessage({
          id: d.id, ok: true, meta: {
            filename: d.filename, size: u8.length, hash: hash,
            format: g.format, formatLabel: g.formatLabel || (g.format === 'jqh' ? 'JQH' : 'JGS'),
            steps: g.moves.length, recordTotal: g.recordTotal || 0, date: dateStr,
            extraLine: g.extraLine || '',
            players: (g.players || []).map(function (p) { return (p && p.name) || ''; }),
            recorderSeat: (g.recorderSeat == null ? -1 : g.recorderSeat),
            firstSeat: (g.firstSeat == null ? -1 : g.firstSeat),
            winners: winners, endText: endTxt, endKind: (g.end && g.end.kind) || '', forms: gameForms(g, J)
          }
        });
      } catch (err) {
        self.postMessage({ id: d.id, ok: false, error: String((err && err.message) || err) });
      }
    };
  }
  function ensureWorker() {
    if (app.worker) return true;
    if (app.workerBroken) return false;
    try {
      var engEl = document.getElementById('engineScript');
      var eng = engEl ? engEl.textContent : '';
      var src = 'self.window = self;\n' + eng + '\nvar gameForms = ' + gameForms.toString() + ';\n(' + workerMain.toString() + ')();';
      var url = URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
      app.worker = new Worker(url);
      URL.revokeObjectURL(url);
      app.worker.onmessage = function (e) {
        var d = e.data, cb = app.wcbs[d.id];
        if (cb) { delete app.wcbs[d.id]; cb(d); }
      };
      app.worker.onerror = function () {
        app.workerBroken = true;
        try { if (app.worker) app.worker.terminate(); } catch (_) { }
        app.worker = null;
        Object.keys(app.wcbs).forEach(function (id) {
          var cb = app.wcbs[id]; delete app.wcbs[id];
          cb({ ok: false, error: 'worker error' });
        });
      };
      return true;
    } catch (e) { app.workerBroken = true; return false; }
  }
  function metaFromBuf(buf, filename) {
    var u8 = new Uint8Array(buf);
    var hash = 2166136261;
    for (var i = 0; i < u8.length; i++) { hash ^= u8[i]; hash = Math.imul(hash, 16777619); }
    hash = (hash >>> 0).toString(16);
    var g = J.parseAuto(u8, filename);
    var endTxt = '';
    try { endTxt = J.endText(g) || ''; } catch (_) { }
    var dateStr = '';
    try {
      var d = (g.date instanceof Date) ? g.date : (g.date ? new Date(String(g.date)) : null);
      if (d && !isNaN(d.getTime())) dateStr = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      else if (g.date) dateStr = String(g.date).slice(0, 10);
    } catch (_) { }
    return {
      key: u8.length + '-' + hash,
      filename: filename, size: u8.length, hash: hash,
      format: g.format, formatLabel: g.formatLabel || (g.format === 'jqh' ? 'JQH' : 'JGS'),
      steps: g.moves.length, recordTotal: g.recordTotal || 0, date: dateStr,
      extraLine: g.extraLine || '',
      players: (g.players || []).map(function (p) { return (p && p.name) || ''; }),
      recorderSeat: (g.recorderSeat == null ? -1 : g.recorderSeat),
      firstSeat: (g.firstSeat == null ? -1 : g.firstSeat),
      winners: (g.end && g.end.winners) ? g.end.winners.slice() : [],
      endText: endTxt, endKind: (g.end && g.end.kind) || '', forms: gameForms(g, J)
    };
  }
  function parseMeta(buf, filename) {
    return new Promise(function (resolve, reject) {
      if (!ensureWorker()) {
        try { resolve(metaFromBuf(buf, filename)); } catch (e) { reject(e); }
        return;
      }
      var id = ++app.wsSeq;
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true; delete app.wcbs[id];
        try { resolve(metaFromBuf(buf, filename)); } catch (e) { reject(e); }
      }, 9000);
      app.wcbs[id] = function (msg) {
        if (done) return;
        done = true; clearTimeout(timer);
        if (msg && msg.ok && msg.meta) {
          msg.meta.key = msg.meta.size + '-' + msg.meta.hash;
          resolve(msg.meta);
        } else reject(new Error((msg && msg.error) || '解析失败'));
      };
      try { app.worker.postMessage({ id: id, filename: filename, buf: buf }); }
      catch (e) { done = true; clearTimeout(timer); delete app.wcbs[id]; reject(e); }
    });
  }

  // ---------------- IndexedDB 本地棋谱库 ----------------
  function idbOpen() {
    if (app.dbPromise) return app.dbPromise;
    app.dbPromise = new Promise(function (resolve, reject) {
      try {
        var req = indexedDB.open('junqi_replay_lib_v1', 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
          if (!db.objectStoreNames.contains('blob')) db.createObjectStore('blob', { keyPath: 'key' });
        };
        req.onsuccess = function () { app.db = req.result; resolve(app.db); };
        req.onerror = function () { reject(req.error || new Error('idb open failed')); };
        req.onblocked = function () { reject(new Error('idb blocked')); };
      } catch (e) { reject(e); }
    });
    return app.dbPromise;
  }
  async function idbLoadLibrary() {
    try {
      var db = await idbOpen();
      var metas = await new Promise(function (resolve, reject) {
        var tx = db.transaction('meta', 'readonly');
        var rq = tx.objectStore('meta').getAll();
        rq.onsuccess = function () { resolve(rq.result || []); };
        rq.onerror = function () { reject(rq.error); };
      });
      metas.forEach(function (m) {
        if (m && m.key) {
          if (!m.title) m.title = makeTitle(m);
          app.metas.set(m.key, m);
        }
      });
      app.dbFailed = false;
    } catch (e) { app.dbFailed = true; }
  }
  async function idbGetBlob(key) {
    try {
      var db = await idbOpen();
      return await new Promise(function (resolve, reject) {
        var tx = db.transaction('blob', 'readonly');
        var rq = tx.objectStore('blob').get(key);
        rq.onsuccess = function () { resolve(rq.result ? rq.result.buf : null); };
        rq.onerror = function () { reject(rq.error); };
      });
    } catch (e) { return null; }
  }
  async function flushPendingSave() {
    var arr = imp.pendingSave.splice(0);
    if (!arr.length || app.dbFailed) return;
    try {
      var db = await idbOpen();
      await new Promise(function (resolve, reject) {
        var tx = db.transaction(['meta', 'blob'], 'readwrite');
        var ms = tx.objectStore('meta'), bs = tx.objectStore('blob');
        arr.forEach(function (x) { ms.put(x.meta); bs.put({ key: x.meta.key, buf: x.buf }); });
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    } catch (e) {
      app.dbFailed = true;
      if (!app.dbWarned) { app.dbWarned = true; toast('本机存储不可用：本次导入的棋谱关闭软件后不会保留'); }
    }
  }
  async function idbClearAll() {
    try {
      var db = await idbOpen();
      await new Promise(function (resolve, reject) {
        var tx = db.transaction(['meta', 'blob'], 'readwrite');
        tx.objectStore('meta').clear(); tx.objectStore('blob').clear();
        tx.oncomplete = resolve; tx.onerror = function () { reject(tx.error); };
      });
    } catch (e) { }
  }

  // ---------------- 棋谱库 UI（虚拟列表） ----------------
  function updateLibraryBadge() {
    var n = app.metas.size;
    var badge = $('libBadge');
    if (badge) {
      badge.textContent = n > 999 ? '999+' : String(n);
      badge.style.display = n ? '' : 'none';
    }
    if ($('libSub')) $('libSub').textContent = '本地棋谱库 · 共 ' + n + ' 局 · 数据只保存在本机';
  }
  function libRowHtml(m, h) {
    var title = esc(m.title || m.filename);
    var fmt = m.format === 'jqh' ? 'JQH' : 'JGS';
    var result = esc(m.endText || '');
    if (result.length > 18) result = result.slice(0, 18) + '…';
    var sub = fmt + ' · ' + (m.steps || 0) + ' 步 · ' + (result || '未终局') + ' · ' + esc(m.filename);
    var tags = m.tags || [], tagHtml = '';
    if (tags.length) {
      tagHtml = '<div class="lib-row-tags">' + tags.slice(0, 4).map(function (t) { return '<span class="lib-tag" title="' + esc(t) + '">' + esc(t) + '</span>'; }).join('') +
        (tags.length > 4 ? '<span class="lib-tag more">+' + (tags.length - 4) + '</span>' : '') + '</div>';
    }
    return '<div class="lib-row' + (m.key === app.openKey ? ' active' : '') + '" data-key="' + esc(m.key) + '" style="height:' + h + 'px">' +
      '<div class="lib-ico ' + (m.format === 'jqh' ? 'jqh' : 'jgs') + '">' + (m.format === 'jqh' ? '联' : 'Q') + '</div>' +
      '<div class="lib-row-main"><div class="lib-row-title">' + title + '</div><div class="lib-row-sub">' + sub + '</div>' + tagHtml + '</div>' +
      '<div class="lib-row-btns"><button class="lib-mini star' + (m.fav ? ' on' : '') + '" data-act="fav" title="' + (m.fav ? '取消收藏' : '加入收藏') + '">★</button><button class="lib-mini tag" data-act="tag" title="编辑自定义标签">#</button></div>' +
      '<div class="lib-row-side">' + esc(m.date || '') + '<div class="lib-row-go">复盘 ›</div></div></div>';
  }
  function libCardHtml(m, w, h, left, top) {
    var title = esc(m.title || m.filename);
    var fmt = m.format === 'jqh' ? '联' : 'Q';
    var tags = m.tags || [], tagHtml = '';
    if (tags.length) {
      tagHtml = tags.slice(0, 2).map(function (t) { return '<span class="lib-tag" title="' + esc(t) + '">' + esc(t) + '</span>'; }).join('') +
        (tags.length > 2 ? '<span class="lib-tag more">+' + (tags.length - 2) + '</span>' : '');
    } else if (m.date) tagHtml = '<span class="lib-card-date">' + esc(m.date) + '</span>';
    return '<div class="lib-card' + (m.key === app.openKey ? ' active' : '') + '" data-key="' + esc(m.key) + '" style="left:' + left + 'px;top:' + top + 'px;width:' + w + 'px;height:' + h + 'px">' +
      '<div class="lib-card-head"><span class="lib-ico ' + (m.format === 'jqh' ? 'jqh' : 'jgs') + '">' + fmt + '</span>' +
      '<span class="lib-card-btns"><button class="lib-mini star' + (m.fav ? ' on' : '') + '" data-act="fav" title="' + (m.fav ? '取消收藏' : '加入收藏') + '">★</button><button class="lib-mini tag" data-act="tag" title="编辑自定义标签">#</button></span></div>' +
      '<div class="lib-card-title">' + title + '</div>' +
      '<div class="lib-card-meta">' + (m.format === 'jqh' ? 'JQH' : 'JGS') + ' · <b>' + (m.steps || 0) + '</b> 步 · ' + esc(m.endText || '未终局') + '</div>' +
      '<div class="lib-card-foot"><span class="lib-card-tags">' + (tagHtml || '<span class="lib-card-date">' + esc(m.date || '') + '</span>') + '</span><span class="lib-card-go">复盘 ›</span></div></div>';
  }
  function libFilteredList() {
    var f = getFilters();
    var arr = Array.from(app.metas.values());
    if (f.q) {
      arr = arr.filter(function (m) {
        var hay = (m.title || '') + ' ' + (m.filename || '') + ' ' + (m.players || []).join(' ') + ' ' + (m.tags || []).join(' ');
        return hay.toLowerCase().indexOf(f.q) >= 0;
      });
    }
    if (f.player) arr = arr.filter(function (m) { return (m.players || []).some(function (p) { return String(p || '').toLowerCase().indexOf(f.player) >= 0; }); });
    if (f.tag) arr = arr.filter(function (m) { return (m.tags || []).some(function (t) { return String(t || '').toLowerCase().indexOf(f.tag) >= 0; }); });
    if (f.fav) arr = arr.filter(function (m) { return !!m.fav; });
    if (f.steps) {
      var sp = String(f.steps).split('-'), lo = parseInt(sp[0], 10), hi = parseInt(sp[1], 10);
      arr = arr.filter(function (m) { var st = m.steps || 0; return st >= lo && st <= hi; });
    }
    if (f.end) arr = arr.filter(function (m) { return endKindOf(m) === f.end; });
    if (f.win) {
      arr = arr.filter(function (m) {
        var wins = m.winners || [], ek = endKindOf(m);
        if (f.win === 'win') return wins.length > 0;
        if (f.win === 'draw') return ek === 'draw';
        if (f.win === 'none') return wins.length === 0 && ek !== 'draw';
        if (f.win.indexOf('seat') === 0) return wins.indexOf(parseInt(f.win.slice(4), 10)) >= 0;
        return true;
      });
    }
    if (f.dateFrom || f.dateTo) {
      arr = arr.filter(function (m) {
        var d = String(m.date || '').slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}/.test(d)) return false;
        if (f.dateFrom && d < f.dateFrom) return false;
        if (f.dateTo && d > f.dateTo) return false;
        return true;
      });
    }
    var sort = $('libSort') ? $('libSort').value : 'new';
    if (sort === 'title') arr.sort(function (a, b) { return String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hans-CN'); });
    else if (sort === 'steps') arr.sort(function (a, b) { return (b.steps || 0) - (a.steps || 0) || (b.importedAt || 0) - (a.importedAt || 0); });
    else if (sort === 'fav') arr.sort(function (a, b) { return (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || (b.importedAt || 0) - (a.importedAt || 0); });
    else arr.sort(function (a, b) { return (b.importedAt || 0) - (a.importedAt || 0) || (String(a.key) < String(b.key) ? -1 : 1); });
    return arr;
  }
  function renderVisibleRows(force) {
    var list = $('libList'), spacer = $('libSpacer');
    if (!list || list.style.display === 'none') return;
    var lv = app.libView, total = lv.total;
    if (!total) return;
    var st = list.scrollTop, vh = list.clientHeight || window.innerHeight || 600;
    var grid = app.libViewMode === 'grid';
    if (grid) {
      var rowH = lv.rowH, cols = lv.cols || 1, gap = 10;
      var sr = Math.max(0, Math.floor(st / rowH) - 2);
      var er = Math.min(lv.rows || 0, Math.ceil((st + vh) / rowH) + 2);
      if (!force && sr === lv.start && er === lv.end) return;
      lv.start = sr; lv.end = er;
      var gh = '';
      for (var r = sr; r < er; r++) {
        for (var c = 0; c < cols; c++) {
          var idx = r * cols + c; if (idx >= total) break;
          gh += libCardHtml(lv.list[idx], lv.cardW, lv.cardH, c * (lv.cardW + gap), r * rowH);
        }
      }
      spacer.innerHTML = gh;
      return;
    }
    var rowH2 = lv.rowH;
    var start = Math.max(0, Math.floor(st / rowH2) - 4);
    var end = Math.min(total, Math.ceil((st + vh) / rowH2) + 4);
    if (!force && start === lv.start && end === lv.end) return;
    lv.start = start; lv.end = end;
    var html = '';
    for (var i = start; i < end; i++) html += libRowHtml(lv.list[i], rowH2);
    spacer.innerHTML = html;
    var rows = spacer.children;
    for (var j = 0; j < rows.length; j++) rows[j].style.top = ((start + j) * rowH2) + 'px';
  }
  function syncLibViewToggle() {
    var host = $('libViewToggle'); if (!host) return;
    var bs = host.querySelectorAll('button[data-view]');
    for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('active', bs[i].getAttribute('data-view') === app.libViewMode);
  }
  function renderLibrary() {
    if (!$('library') || $('library').classList.contains('hidden')) return;
    var list = libFilteredList();
    app.libView.list = list; app.libView.total = list.length;
    var listEl = $('libList'), emptyEl = $('libEmpty'), spacer = $('libSpacer');
    var grid = app.libViewMode === 'grid';
    listEl.classList.toggle('grid-mode', grid);
    syncLibViewToggle();
    updateLibraryBadge();
    app.libView.start = -1; app.libView.end = -1;
    if (!list.length) {
      listEl.style.display = 'none';
      spacer.innerHTML = ''; spacer.style.height = '0px';
      emptyEl.classList.add('show');
      var f0 = getFilters(), nf0 = activeFilterCount(f0);
      $('libFoot').innerHTML = app.metas.size ? ('没有符合条件的棋谱' + (nf0 ? ' · 当前启用 ' + nf0 + ' 个筛选条件，可点「重置」' : '')) : '棋盘数据只保存在本机，不上传网络。';
      return;
    }
    emptyEl.classList.remove('show');
    listEl.style.display = '';
    if (grid) {
      var gap = 10, minW = isCompact() ? 126 : 168;
      var cs = window.getComputedStyle(listEl);
      var sw = listEl.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) - 2;
      if (!(sw > 120)) sw = isCompact() ? Math.max(240, window.innerWidth - 70) : 560;
      var cols = Math.max(1, Math.floor((sw + gap) / (minW + gap)));
      if (sw < 250) cols = 1;
      var cardW = Math.floor((sw - gap * (cols - 1)) / cols);
      var cardH = isCompact() ? 108 : 120;
      var rowH = cardH + (isCompact() ? 8 : 10);
      var rows = Math.ceil(list.length / cols);
      app.libView.cols = cols; app.libView.cardW = cardW; app.libView.cardH = cardH; app.libView.rowH = rowH; app.libView.rows = rows;
      spacer.style.height = Math.max(0, (rows - 1) * rowH + cardH) + 'px';
    } else {
      var rowH2 = isCompact() ? 66 : 72;
      app.libView.rowH = rowH2; app.libView.rows = 0;
      spacer.style.height = (list.length * rowH2) + 'px';
    }
    renderVisibleRows(true);
    var q = ($('libSearch').value || '').trim();
    var f1 = getFilters(), nf1 = activeFilterCount(f1);
    $('libFoot').innerHTML = (nf1 || app.metas.size !== list.length ? '筛选后 <b>' + list.length + '</b> / 共 ' + app.metas.size + ' 局' : '共 <b>' + list.length + '</b> 局可复盘') + (q ? ' · 搜索：“' + esc(q) + '”' : '') + ' · 点星标收藏，点 # 加标签 · 点击任意一局开始复盘';
    refreshFilterDatalists();
  }
  function scheduleLibraryRender() {
    if (app.libRenderRaf) return;
    app.libRenderRaf = requestAnimationFrame(function () {
      app.libRenderRaf = 0;
      if (!$('library').classList.contains('hidden')) renderLibrary();
    });
  }
  function openLibrary() {
    if (!$('library').classList.contains('hidden')) return;
    $('library').classList.remove('hidden');
    if (!imp.running) $('libProgress').style.display = 'none';
    var l = $('libList'); if (l) l.scrollTop = 0;
    renderLibrary();
  }
  function closeLibrary() {
    $('library').classList.add('hidden');
    fit();
  }
  async function openLibraryGame(key) {
    var meta = app.metas.get(key);
    if (!meta) return;
    stopPlay(); exitVariation(false, true);
    var buf = app.blobs.get(key);
    if (!buf) {
      buf = await idbGetBlob(key);
      if (buf) app.blobs.set(key, buf);
    }
    if (!buf) { toast('找不到该棋谱的本地数据，请重新导入'); return; }
    try {
      var g = J.parseAuto(new Uint8Array(buf), meta.filename);
      g._title = meta.title || makeTitle(meta);
      prepareGame(g);
      g.keymarks = Object.assign({}, meta.keymarks || {});
      g.variations = JSON.parse(JSON.stringify(meta.variations || []));
      g.tags = (meta.tags || []).slice();
      if (meta.annots) g.annots = Object.assign({}, meta.annots);
      if (meta.marks) g.marks = new Set(meta.marks);
      if (meta.manual) g.manual = new Set(meta.manual);
      S.games = [g]; S.gi = 0; S.libraryKey = key; app.openKey = key; S.sampleKey = null;
      selectGame(0); refreshGameSelect();
      closeLibrary();
      scheduleLibraryRender();
      if (!isCompact()) toast('已载入：' + g._title);
    } catch (e) {
      toast('打开失败：' + (e && e.message ? e.message : e));
    }
  }

  // ---------------- 批量导入 ----------------
  function resetImport(totalExpected, streamDone) {
    imp.running = false; imp.finished = false; imp.totalExpected = totalExpected || 0; imp.enqueued = 0;
    imp.processed = 0; imp.added = 0; imp.dup = 0; imp.failed = 0;
    imp.streamDone = !!streamDone; imp.entries = []; imp.pendingSave = []; imp.firstAddedKey = null;
  }
  function updateImportProgress(done) {
    var total = imp.totalExpected || imp.enqueued || 0;
    var processed = imp.processed;
    var pct = done ? 100 : (total ? Math.max(0, Math.min(99, Math.round(processed / total * 100))) : 0);
    if ($('libBar')) $('libBar').style.width = pct + '%';
    if ($('libProgPct')) $('libProgPct').textContent = pct + '%';
    var txt;
    if (done) {
      txt = '导入完成：共 ' + total + ' 个文件 · 新增 ' + imp.added + ' 局' +
        (imp.dup ? ' · 跳过重复 ' + imp.dup + ' 局' : '') +
        (imp.failed ? ' · 无法识别 ' + imp.failed + ' 局' : '');
    } else {
      txt = '正在解析 ' + processed + ' / ' + (total || '…') + ' · 新增 ' + imp.added + ' 局' +
        (imp.dup ? ' · 跳过 ' + imp.dup : '') + (imp.failed ? ' · 失败 ' + imp.failed : '');
    }
    if ($('libProgText')) $('libProgText').textContent = txt;
  }
  async function finishImport() {
    if (imp.finished) return;
    imp.finished = true; imp.running = false;
    await flushPendingSave();
    updateImportProgress(true);
    updateLibraryBadge(); renderLibrary(); scheduleLibraryRender();
    var added = imp.added, dup = imp.dup, failed = imp.failed;
    if (added > 0) toast('导入完成：新增 ' + added + ' 局' + (dup ? '，跳过重复 ' + dup + ' 局' : '') + (failed ? '，' + failed + ' 个无法识别' : ''));
    else if (failed > 0) toast('没有新增棋谱：' + failed + ' 个文件无法识别');
    else if (dup > 0) toast('所选 ' + dup + ' 局都在棋谱库中了，已跳过重复');
    if (imp.firstAddedKey && imp.totalExpected === 1) {
      var k = imp.firstAddedKey;
      setTimeout(function () { if (app.metas.has(k)) openLibraryGame(k); }, 120);
      return;
    }
    setTimeout(function () { if (!imp.running && $('libProgress')) $('libProgress').style.display = 'none'; }, 2600);
  }
  async function pumpImport() {
    if (imp.running || imp.finished) return;
    imp.running = true;
    while (imp.entries.length) {
      var batch = imp.entries.splice(0, 6);
      var loaded = await Promise.all(batch.map(async function (e) {
        try {
          var buf = e.buf || await e.getBuf();
          if (buf instanceof Uint8Array) buf = buf.buffer;
          return { name: e.name, buf: buf };
        } catch (err) { return { name: e.name, error: err }; }
      }));
      for (var i = 0; i < loaded.length; i++) {
        var r = loaded[i]; imp.processed++;
        if (r.error) { imp.failed++; continue; }
        try {
          var meta = await parseMeta(r.buf, r.name);
          if (app.metas.has(meta.key)) { imp.dup++; continue; }
          meta.title = makeTitle(meta);
          meta.importedAt = Date.now();
          app.metas.set(meta.key, meta);
          app.blobs.set(meta.key, r.buf);
          imp.added++;
          if (!imp.firstAddedKey) imp.firstAddedKey = meta.key;
          imp.pendingSave.push({ meta: meta, buf: r.buf });
        } catch (err) { imp.failed++; console.warn('棋谱解析失败', r.name, err); }
      }
      if (imp.pendingSave.length >= 48) await flushPendingSave();
      updateImportProgress(false);
      updateLibraryBadge();
      if (Date.now() - app.libLastRender > 400) { app.libLastRender = Date.now(); scheduleLibraryRender(); }
      await sleep(0);
    }
    imp.running = false;
    if (imp.streamDone) await finishImport();
  }
  function enqueueImport(entries) {
    if (!entries || !entries.length) return;
    imp.enqueued += entries.length;
    for (var i = 0; i < entries.length; i++) imp.entries.push(entries[i]);
    updateImportProgress(false);
    pumpImport();
  }
  function startImportFiles(fileList) {
    var all = Array.prototype.slice.call(fileList || []);
    var files = all.filter(function (f) { return /\.(jqh|jgs|json)$/i.test(f.name || ''); });
    if (!files.length) { toast('请选择 .jqh、.jgs 或烽火导出的 .json 棋谱文件'); return; }
    openLibrary();
    resetImport(files.length, true);
    $('libProgress').style.display = '';
    updateImportProgress(false);
    enqueueImport(files.map(function (f) {
      return { name: f.name, getBuf: function () { return f.arrayBuffer(); } };
    }));
  }
  function handleFiles(list) { startImportFiles(list); }

  // 安卓原生桥：文件夹递归导入 → 分批回传 base64
  window.__nativeImportStart = function (o) {
    openLibrary();
    var total = (o && o.total) || 0;
    resetImport(total, false);
    $('libProgress').style.display = '';
    if (!total) $('libProgText').textContent = '正在读取文件夹…';
    updateImportProgress(false);
  };
  window.__nativeBatch = function (arr) {
    if (!arr || !arr.length) return;
    var entries = [];
    for (var i = 0; i < arr.length; i++) {
      var item = arr[i];
      try {
        var bin = atob(item.b64 || ''), n = bin.length, u8 = new Uint8Array(n);
        for (var j = 0; j < n; j++) u8[j] = bin.charCodeAt(j);
        entries.push({ name: item.name || ('棋谱_' + (imp.enqueued + entries.length + 1) + '.jqh'), buf: u8.buffer });
      } catch (e) { imp.processed++; imp.failed++; }
    }
    enqueueImport(entries);
  };
  window.__nativeEmptyImport = function () {
    imp.running = false; imp.finished = true;
    if ($('libProgress')) $('libProgress').style.display = 'none';
  };
  window.__nativeImportDone = function (o) {
    if (o && o.total && !imp.totalExpected) imp.totalExpected = o.total;
    if (o && o.failed) { imp.failed += o.failed; imp.processed += o.failed; }
    imp.streamDone = true;
    if (!imp.running && imp.entries.length === 0) finishImport();
    else pumpImport();
  };


  // =====================================================================
  // v3.2 扩展：筛选收藏 / 统计报表 / 关键步 / 自动提示 / 变着推演
  // =====================================================================
  app.filtersFav = false;
  app.tagKey = null;
  app.hintTab = 'all';
  app.lastStats = null;
  app.var = { active: false, baseStep: 0, initialSeat: 0, nextSeat: 0, moves: [], selected: null, legal: [], ended: false, branchId: null };

  var KM_LABEL = { good: '好棋', miss: '漏着', key: '关键回合' };
  var KM_CLASS = { good: 'km-good', miss: 'km-miss', key: 'km-key' };

  function openModal(id) { var el = $(id); if (el) el.classList.remove('hidden'); }
  function closeModal(id) { var el = $(id); if (el) el.classList.add('hidden'); }
  function anyModalOpen() {
    var ms = document.querySelectorAll('.modal-mask');
    for (var i = 0; i < ms.length; i++) if (!ms[i].classList.contains('hidden')) return ms[i].id;
    return null;
  }
  function closeAllModals() {
    var ms = document.querySelectorAll('.modal-mask');
    for (var i = 0; i < ms.length; i++) ms[i].classList.add('hidden');
  }

  // ---------------- 元数据补丁持久化 ----------------
  async function idbPutMetas(arr) {
    if (!arr || !arr.length || app.dbFailed) return;
    try {
      var db = await idbOpen();
      await new Promise(function (resolve, reject) {
        var tx = db.transaction('meta', 'readwrite');
        var ms = tx.objectStore('meta');
        arr.forEach(function (m) { ms.put(m); });
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    } catch (e) { app.dbFailed = true; }
  }
  async function saveMetaPatch(key, patch) {
    if (!key) return;
    var m = app.metas.get(key); if (!m) return;
    Object.keys(patch).forEach(function (k) { m[k] = patch[k]; });
    try {
      var db = await idbOpen();
      await new Promise(function (resolve, reject) {
        var tx = db.transaction('meta', 'readwrite');
        tx.objectStore('meta').put(m);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    } catch (e) { console.warn('本地保存失败', e); }
  }

  function endKindOf(m) {
    var k = m.endKind || '';
    if (k === 'flag') return 'flag';
    if (k === 'draw') return 'draw';
    if (k === 'quit') return 'quit';
    if (k === 'forcequit') return 'forcequit';
    if (k === 'normal') return 'normal';
    var t = m.endText || '';
    if (/和棋/.test(t)) return 'draw';
    if (/扛旗/.test(t)) return 'flag';
    if (/强退/.test(t)) return 'forcequit';
    if (/退出|认输/.test(t)) return 'quit';
    if (/常规|结束/.test(t)) return 'normal';
    return 'other';
  }

  // ---------------- 筛选条 / 标签 / 收藏 ----------------
  function refreshFilterDatalists() {
    var players = {}, tags = {};
    app.metas.forEach(function (m) {
      (m.players || []).forEach(function (n) { n = cleanName(n); if (usableName(n)) players[n] = 1; });
      (m.tags || []).forEach(function (t) { if (t) tags[t] = 1; });
    });
    var pl = Object.keys(players).sort(function (a, b) { return a.localeCompare(b, 'zh-Hans-CN'); });
    var dlp = $('libPlayerList');
    if (dlp) dlp.innerHTML = pl.map(function (n) { return '<option value="' + esc(n) + '"></option>'; }).join('');
    var tl = Object.keys(tags).sort(function (a, b) { return a.localeCompare(b, 'zh-Hans-CN'); });
    var dlt = $('libTagList');
    if (dlt) dlt.innerHTML = tl.map(function (n) { return '<option value="' + esc(n) + '"></option>'; }).join('');
  }
  function getFilters() {
    return {
      q: ($('libSearch') && $('libSearch').value || '').trim().toLowerCase(),
      player: ($('libFPlayer') && $('libFPlayer').value || '').trim().toLowerCase(),
      steps: $('libFSteps') ? $('libFSteps').value : '',
      end: $('libFEnd') ? $('libFEnd').value : '',
      win: $('libFWin') ? $('libFWin').value : '',
      dateFrom: $('libFDateFrom') ? $('libFDateFrom').value : '',
      dateTo: $('libFDateTo') ? $('libFDateTo').value : '',
      tag: ($('libFTag') && $('libFTag').value || '').trim().toLowerCase(),
      fav: !!app.filtersFav
    };
  }
  function activeFilterCount(f) {
    var n = 0;
    ['player', 'steps', 'end', 'win', 'dateFrom', 'dateTo', 'tag'].forEach(function (k) { if (f[k]) n++; });
    if (f.fav) n++;
    return n;
  }
  function resetFilters() {
    ['libFPlayer', 'libFSteps', 'libFEnd', 'libFWin', 'libFDateFrom', 'libFDateTo', 'libFTag'].forEach(function (id) { var el = $(id); if (el) el.value = ''; });
    app.filtersFav = false;
    if ($('libFFav')) $('libFFav').classList.remove('on');
    var l = $('libList'); if (l) l.scrollTop = 0;
    renderLibrary();
  }

  function openTagModal(key) {
    var m = app.metas.get(key); if (!m) { toast('当前棋谱不在本地棋谱库中'); return; }
    app.tagKey = key;
    var tgn = $('tagGameName');
    tgn.innerHTML = '<span class="tgn-name">' + esc(m.title || m.filename) + '</span><span class="tgn-sep">·</span><span class="tgn-steps">' + (m.steps || 0) + ' 步</span>';
    $('tagInput').value = (m.tags || []).join(', ');
    renderTagQuick();
    openModal('tagModal');
    setTimeout(function () { try { $('tagInput').focus(); } catch (_) { } }, 30);
  }
  function renderTagQuick() {
    var cur = parseTagInput($('tagInput').value), all = {};
    app.metas.forEach(function (m) { (m.tags || []).forEach(function (t) { all[t] = 1; }); });
    var arr = Object.keys(all).sort(function (a, b) { return a.localeCompare(b, 'zh-Hans-CN'); }).slice(0, 36);
    var el = $('tagQuick'); if (!el) return;
    if (!arr.length) { el.innerHTML = '<span class="tag-quick-label">还没有标签，输入后保存即可创建。</span>'; return; }
    el.innerHTML = arr.map(function (t) { return '<button type="button" data-tag="' + esc(t) + '"' + (cur.indexOf(t) >= 0 ? ' style="opacity:.45"' : '') + '>' + esc(t) + '</button>'; }).join('');
  }
  function parseTagInput(str) {
    var raw = String(str || '').split(/[,，、;；\s]+/), out = [];
    raw.forEach(function (t) { t = t.trim(); if (t && out.indexOf(t) < 0 && out.length < 12) out.push(t.slice(0, 14)); });
    return out;
  }
  async function saveTagModal() {
    var key = app.tagKey; if (!key) return;
    var tags = parseTagInput($('tagInput').value);
    await saveMetaPatch(key, { tags: tags });
    if (S.game && S.libraryKey === key) { S.game.tags = tags.slice(); }
    closeModal('tagModal');
    refreshFilterDatalists(); renderLibrary();
    toast(tags.length ? '已保存标签：' + tags.join('、') : '已清空该棋谱的标签');
  }

  // ---------------- 统计报表 ----------------
  async function backfillForms() {
    var metas = Array.from(app.metas.values()).filter(function (m) { return !m.forms || !m.forms.length; });
    if (!metas.length) return 0;
    var total = metas.length, done = 0, batch = [];
    var progress = $('statsPlayers');
    if (progress) progress.innerHTML = '<div class="stats-empty">正在分析 ' + total + ' 局的开局阵型，请稍候…</div>';
    for (var i = 0; i < metas.length; i++) {
      var m = metas[i];
      var buf = app.blobs.get(m.key);
      if (!buf) buf = await idbGetBlob(m.key);
      if (buf) {
        try {
          var g = J.parseAuto(new Uint8Array(buf), m.filename);
          m.forms = gameForms(g, J);
          if (!m.endKind && g.end) m.endKind = g.end.kind || '';
          if (!m.endText) { try { m.endText = J.endText(g) || ''; } catch (_) { } }
          batch.push(m);
        } catch (e) { m.forms = ['', '', '', '']; }
      } else m.forms = ['', '', '', ''];
      done++;
      if (batch.length >= 40) { await idbPutMetas(batch.splice(0)); await sleep(0); }
      if (progress && (done % 20 === 0 || done === total)) progress.innerHTML = '<div class="stats-empty">正在分析开局阵型 ' + done + ' / ' + total + '…</div>';
      if (done % 10 === 0) await sleep(0);
    }
    await idbPutMetas(batch);
    return total;
  }
  function topKey(obj, min) {
    var ks = Object.keys(obj || {}); if (!ks.length) return '';
    ks.sort(function (a, b) { return (obj[b] || 0) - (obj[a] || 0) || a.localeCompare(b, 'zh-Hans-CN'); });
    if (min && obj[ks[0]] < min) return '';
    return ks[0];
  }
  function computeStats(metas) {
    var sum = { games: metas.length, decided: 0, draws: 0, steps: 0, fav: 0, tagged: 0 };
    var players = new Map(), forms = new Map(), formTotal = 0;
    metas.forEach(function (m) {
      var ek = endKindOf(m), wins = m.winners || [];
      if (wins.length) sum.decided++;
      if (ek === 'draw') sum.draws++;
      sum.steps += m.steps || 0;
      if (m.fav) sum.fav++;
      if ((m.tags || []).length) sum.tagged++;
      var names = (m.players || []).map(cleanName), formArr = m.forms || [];
      for (var s = 0; s < 4; s++) {
        var nm = names[s]; if (!usableName(nm)) continue;
        var p = players.get(nm);
        if (!p) { p = { name: nm, games: 0, wins: 0, losses: 0, draws: 0, unknown: 0, steps: 0, opp: {}, formsMap: {}, formTotal: 0, seatGames: [0, 0, 0, 0], seatWins: [0, 0, 0, 0] }; players.set(nm, p); }
        p.games++; p.steps += m.steps || 0; p.seatGames[s]++;
        if (wins.indexOf(s) >= 0) { p.wins++; p.seatWins[s]++; }
        else if (ek === 'draw') p.draws++;
        else if (wins.length) p.losses++;
        else p.unknown++;
        if (formArr[s]) { p.formsMap[formArr[s]] = (p.formsMap[formArr[s]] || 0) + 1; p.formTotal++; }
        for (var t = 0; t < 4; t++) if (t !== s && usableName(names[t])) p.opp[names[t]] = (p.opp[names[t]] || 0) + 1;
      }
      if (formArr.length) formArr.forEach(function (f) { if (f) { forms.set(f, (forms.get(f) || 0) + 1); formTotal++; } });
    });
    var plist = Array.from(players.values()).map(function (p) {
      var resolved = p.wins + p.losses + p.draws;
      var winRate = resolved ? p.wins / resolved * 100 : 0;
      var avgSteps = p.games ? p.steps / p.games : 0;
      var commonForm = topKey(p.formsMap, 1) || '—';
      var commonOpp = topKey(p.opp, 1) || '—';
      return { name: p.name, games: p.games, wins: p.wins, losses: p.losses, draws: p.draws, unknown: p.unknown, resolved: resolved, winRate: winRate, avgSteps: avgSteps, commonForm: commonForm, commonOpp: commonOpp };
    });
    plist.sort(function (a, b) { return b.games - a.games || b.wins - a.wins || a.name.localeCompare(b.name, 'zh-Hans-CN'); });
    var flist = Array.from(forms.entries()).map(function (kv) { return { name: kv[0], count: kv[1], pct: formTotal ? kv[1] / formTotal * 100 : 0 }; });
    flist.sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name, 'zh-Hans-CN'); });
    return { summary: sum, players: plist, forms: flist.slice(0, 12), formTotal: formTotal };
  }
  function renderStatsSummary(st) {
    var s = st.summary, avg = s.games ? (s.steps / s.games) : 0;
    var chips = [
      ['本地对局', s.games, '局'], ['已分胜负', s.decided, '局'], ['和棋', s.draws, '局'],
      ['场均步数', avg.toFixed(1), '步'], ['已收藏', s.fav, '局'], ['已打标签', s.tagged, '局']
    ];
    $('statsSummary').innerHTML = chips.map(function (c) { return '<div class="stat-chip"><div class="k">' + c[0] + '</div><div class="v">' + c[1] + '<small>' + c[2] + '</small></div></div>'; }).join('');
    $('statsScope').textContent = '统计范围：本地全部 ' + s.games + ' 局 · 各座位独立统计 · 报表生成于 ' + new Date().toLocaleString('zh-CN', { hour12: false });
  }
  function renderStatsPlayers() {
    var st = app.lastStats; if (!st) return;
    var q = ($('statsPSearch') && $('statsPSearch').value || '').trim().toLowerCase();
    var arr = st.players.filter(function (p) { return !q || p.name.toLowerCase().indexOf(q) >= 0; });
    var host = $('statsPlayers');
    if (!arr.length) { host.innerHTML = '<div class="stats-empty">' + (st.players.length ? '没有匹配的棋手' : '还没有棋手数据，导入棋谱后自动统计') + '</div>'; return; }
    var html = '<div style="overflow-x:auto"><table class="stats-table"><thead><tr><th>#</th><th>棋手</th><th>对局</th><th>胜/负/和</th><th>胜率</th><th>常用阵型</th><th>场均步数</th><th>最常遇对手</th></tr></thead><tbody>';
    arr.slice(0, 80).forEach(function (p, i) {
      html += '<tr><td class="rank">' + (i + 1) + '</td><td class="nm" title="' + esc(p.name) + '">' + esc(p.name) + '</td>' +
        '<td class="num">' + p.games + '</td><td class="num">' + p.wins + ' / ' + p.losses + ' / ' + p.draws + '</td>' +
        '<td class="winrate">' + (p.resolved ? p.winRate.toFixed(1) + '%' : '—') + '</td><td class="muted" title="' + esc(p.commonForm) + '">' + esc(p.commonForm) + '</td>' +
        '<td class="num">' + p.avgSteps.toFixed(0) + '</td><td class="muted" title="' + esc(p.commonOpp) + '">' + esc(p.commonOpp) + '</td></tr>';
    });
    html += '</tbody></table></div>';
    if (arr.length > 80) html += '<div class="stats-empty">仅显示前 80 位；可用上方搜索框查找指定棋手。</div>';
    host.innerHTML = html;
  }
  function renderStatsForms() {
    var st = app.lastStats; if (!st) return;
    var host = $('statsForms');
    $('statsFormSub').textContent = st.formTotal ? ('共 ' + st.formTotal + ' 个座位阵型') : '';
    if (!st.forms.length) { host.innerHTML = '<div class="stats-empty">暂无阵型数据；导入棋谱后会自动分析开局布局。</div>'; return; }
    var max = st.forms[0].count || 1;
    host.innerHTML = st.forms.map(function (f, i) {
      var w = Math.max(4, Math.round(f.count / max * 100));
      return '<div class="form-row"><div class="form-top"><span class="form-name" title="' + esc(f.name) + '">' + (i + 1) + '. ' + esc(f.name) + '</span><span class="form-count">' + f.count + ' 次 · ' + f.pct.toFixed(1) + '%</span></div><div class="form-bar"><i style="width:' + w + '%"></i></div></div>';
    }).join('');
  }
  async function openStats() {
    if (!app.metas.size) { toast('棋谱库还是空的，先导入棋谱再来看统计'); return; }
    openModal('statsModal');
    $('statsSummary').innerHTML = '';
    $('statsScope').textContent = '正在读取本地棋谱…';
    $('statsPlayers').innerHTML = '<div class="stats-empty">正在统计…</div>';
    $('statsForms').innerHTML = '';
    await sleep(20);
    try { await backfillForms(); } catch (e) { console.warn(e); }
    var metas = Array.from(app.metas.values());
    app.lastStats = computeStats(metas);
    renderStatsSummary(app.lastStats);
    renderStatsPlayers();
    renderStatsForms();
  }
  function statsExportCsv() {
    var st = app.lastStats; if (!st) return;
    function cell(v) { return '"' + String(v).replace(/"/g, '""') + '"'; }
    var rows = [['棋手', '对局数', '胜', '负', '和', '胜率%', '常用开局阵型', '场均步数', '最常遇对手']];
    st.players.forEach(function (p) { rows.push([p.name, p.games, p.wins, p.losses, p.draws, p.resolved ? p.winRate.toFixed(1) : '—', p.commonForm, p.avgSteps.toFixed(1), p.commonOpp]); });
    rows.push([]); rows.push(['常用开局阵型', '出现次数', '占比%']);
    st.forms.forEach(function (f) { rows.push([f.name, f.count, f.pct.toFixed(1)]); });
    var csv = '\ufeff' + rows.map(function (r) { return r.map(cell).join(','); }).join('\r\n');
    try {
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '四国军棋统计报表.csv';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
      toast('已导出 CSV 报表');
    } catch (e) { toast('当前环境不支持直接下载，可截图保存报表'); }
  }

  // ---------------- 关键步标记 ----------------
  function toggleKeymark(type) {
    var g = S.game; if (!g) return;
    if (app.var && app.var.active) { toast('变着推演中不能标记，请先退出变着'); return; }
    var before = snap(g), key = String(S.k);
    if (g.keymarks[key] === type) delete g.keymarks[key]; else g.keymarks[key] = type;
    pushSnapshot(g, before);
    persistCurrentGameMeta();
    renderRight(S.state);
    if (!$('keyTurnsModal').classList.contains('hidden')) renderKeyTurnsList();
    var last = g.keymarks[key];
    toast(last ? ('已标记 第 ' + S.k + ' 步：' + KM_LABEL[last]) : '已取消本步标记');
  }
  function persistCurrentGameMeta() {
    var g = S.game; if (!g || !S.libraryKey) return;
    saveMetaPatch(S.libraryKey, {
      keymarks: JSON.parse(JSON.stringify(g.keymarks || {})),
      variations: JSON.parse(JSON.stringify(g.variations || []))
    });
  }
  function updateKeymarkUI() {
    var g = S.game; if (!g) return;
    var cur = g.keymarks ? g.keymarks[String(S.k)] : '';
    var btns = document.querySelectorAll('.km-btn');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      b.disabled = false;
      b.classList.toggle('active', b.getAttribute('data-km') === cur);
    }
    var nMan = g.keymarks ? Object.keys(g.keymarks).length : 0;
    var nAuto = g._hints ? g._hints.length : 0;
    var total = nMan + nAuto;
    if ($('keyTurnCount')) $('keyTurnCount').textContent = String(total);
    ['btnKeyTurns', 'btnVar'].forEach(function (id) { var el = $(id); if (el) el.disabled = false; });
    var kb = $('btnKeyTurns'); if (kb) kb.classList.toggle('hot', total > 0);
    if ($('ktCur')) $('ktCur').textContent = '当前第 ' + S.k + ' 步' + (cur ? ' · 已标记「' + KM_LABEL[cur] + '」' : '');
  }
  function keyTurnItems(g) {
    var items = [], km = g.keymarks || {};
    Object.keys(km).forEach(function (ks) {
      var k = parseInt(ks, 10); if (isNaN(k)) return;
      var t = km[ks];
      items.push({ src: 'manual', step: k, mark: t, label: KM_LABEL[t] || t, cls: 'km-' + t, detail: '人工标记', mv: k > 0 ? g.moves[k - 1] : null });
    });
    (g._hints || []).forEach(function (h) {
      items.push({ src: 'auto', step: h.step, kind: h.kind, seat: h.seat, type: h.type, cls: h.kind === 'good' ? 'hint-good' : 'hint-miss', detail: h.detail || '', mv: h.step > 0 ? g.moves[h.step - 1] : null });
    });
    items.sort(function (a, b) { return a.step - b.step || (a.src === 'manual' ? -1 : 1); });
    return items;
  }
  function updateKtTabs() {
    var tabs = document.querySelectorAll('#ktTabs button');
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('active', tabs[i].getAttribute('data-ktab') === (app.ktTab || 'all'));
  }
  function renderKeyTurnsList() {
    var g = S.game, host = $('ktList'); if (!g || !host) return;
    var tab = app.ktTab || 'all';
    var items = keyTurnItems(g).filter(function (it) {
      if (tab === 'all') return true;
      if (tab === 'manual') return it.src === 'manual';
      return it.src === 'auto' && it.kind === tab;
    });
    if ($('ktCur')) {
      var curMark = g.keymarks ? g.keymarks[String(S.k)] : '';
      $('ktCur').textContent = '当前第 ' + S.k + ' 步' + (curMark ? ' · 已标记「' + KM_LABEL[curMark] + '」' : '');
    }
    var cur = g.keymarks ? g.keymarks[String(S.k)] : '';
    var mbs = document.querySelectorAll('#keyTurnsModal .km-btn');
    for (var mi = 0; mi < mbs.length; mi++) mbs[mi].classList.toggle('active', mbs[mi].getAttribute('data-km') === cur);
    if (!items.length) {
      var msg = tab === 'manual' ? '还没有人工标记。<br>在上面点「好棋 / 漏着 / 关键回合」即可给当前步加标记。' :
        (tab === 'all' ? '这一步及整局暂时没有关键回合记录。<br>可以手工标记，或等待自动提示分析完成。' : '没有符合当前分类的自动提示。<br>规则型提示只作复盘参考，可结合人工标记一起看。');
      host.innerHTML = '<div class="list-empty">' + msg + '</div>';
      return;
    }
    host.innerHTML = items.map(function (it) {
      if (it.src === 'manual') {
        return '<div class="list-row kt-row" data-step="' + it.step + '"><span class="badge ' + it.cls + '">' + esc(it.label) + '</span>' +
          '<div class="list-row-main"><div class="list-row-title">' + (it.step === 0 ? '初始布局' : '第 ' + it.step + ' 步') + ' · 人工标记</div><div class="list-row-sub">' + esc(it.mv ? friendlyMove(g, it.mv) : '开局状态') + '</div></div>' +
          '<span class="list-row-step">跳转 ›</span><button class="list-row-del" data-del="' + it.step + '" title="删除这条人工标记">×</button></div>';
      }
      return '<div class="list-row kt-row" data-step="' + it.step + '"><span class="badge ' + it.cls + '">' + (it.kind === 'good' ? '好棋' : '失误') + ' · ' + esc(it.type) + '</span>' +
        '<div class="list-row-main"><div class="list-row-title">第 ' + it.step + ' 步 · ' + SEAT_NAME[it.seat] + '</div><div class="list-row-sub">' + esc(it.detail) + '</div><div class="list-row-sub">' + esc(it.mv ? friendlyMove(g, it.mv) : '') + '</div></div>' +
        '<span class="list-row-step">跳转 ›</span></div>';
    }).join('');
  }
  function openKeyTurnsModal(tab) {
    if (!S.game) return;
    ensureHints();
    if (tab) app.ktTab = tab;
    if (!app.ktTab) app.ktTab = 'all';
    updateKtTabs();
    renderKeyTurnsList();
    openModal('keyTurnsModal');
  }
  function openKeysModal() { openKeyTurnsModal('all'); }

  // ---------------- 自动提示：失误 / 妙手 ----------------
  // ---------------- 标准四国棋盘拓扑（与烽火军棋 Board.build4p 完全同源） ----------------
  function boardModel() {
    if (app.boardModel) return app.boardModel;
    var fb = (window.JQ && JQ.Board && JQ.Board.build4p) ? JQ.Board.build4p() : null;
    if (!fb) throw new Error('烽火棋盘拓扑未加载');
    var nodes = new Map(), campKeys = new Set(), hqKeys = new Set(), centerKeys = new Set();
    function addNode(r, c, fi) {
      var k = r * 17 + c;
      if (!nodes.has(k)) nodes.set(k, { r: r, c: c, roads: new Set(), rails: new Set(), camp: false, hq: false, fi: fi });
      return nodes.get(k);
    }
    // 1) 烽火 129 个标准点位 → 我方 17×17 坐标
    var coordToF = {};
    for (var i = 0; i < fb.cells.length; i++) {
      var fc0 = fb.cells[i];
      var rr = fc0.y - 1, cc = fc0.x - 1, k0 = rr * 17 + cc;
      var nd = addNode(rr, cc, i);
      coordToF[k0] = i;
      if (fc0.owner < 0) { centerKeys.add(k0); nd.center = true; }
    }
    // 2) 行营 / 大本营（按我方座位本地坐标提取，和棋子落点一致）
    for (var seat = 0; seat < 4; seat++) {
      var cl = J.CELLS[seat];
      for (var ci = 0; ci < 30; ci++) addNode(cl[ci][0], cl[ci][1], coordToF[cl[ci][0] * 17 + cl[ci][1]]);
      J.CAMPS.forEach(function (rc) {
        var a = cl[rc[0] * 5 + rc[1]], k = a[0] * 17 + a[1];
        campKeys.add(k); nodes.get(k).camp = true;
      });
      [[5, 1], [5, 3]].forEach(function (rc) {
        var a = cl[rc[0] * 5 + rc[1]], k = a[0] * 17 + a[1];
        hqKeys.add(k); nodes.get(k).hq = true;
      });
    }
    // 3) 边：完全采用烽火标准边表（铁路/公路已区分，含 4 条直线切角与 4 条中路铁路）
    function nk(k) { return nodes.get(k); }
    function addEdge(kind, ka, kb) {
      var A = nk(ka), B = nk(kb); if (!A || !B) return;
      var pair = ka + '|' + kb;
      if (kind === 'rail') { A.roads.delete(kb); B.roads.delete(ka); A.rails.add(kb); B.rails.add(ka); }
      else { A.rails.delete(kb); B.rails.delete(ka); A.roads.add(kb); B.roads.add(ka); }
    }
    fb.edges.forEach(function (e) {
      var ca = fb.cells[fb.idx[e.a]], cb = fb.cells[fb.idx[e.b]];
      var ka = (ca.y - 1) * 17 + (ca.x - 1), kb = (cb.y - 1) * 17 + (cb.x - 1);
      addEdge(e.kind === 'rail' ? 'rail' : 'road', ka, kb);
    });
    app.boardModel = {
      nodes: nodes, campKeys: campKeys, hqKeys: hqKeys, centerKeys: centerKeys,
      turns: fb.turns, fbIdx: coordToF
    };
    return app.boardModel;
  }
  function legalTargets(st, seat, fr, fc) {
    var model = boardModel(), nodes = model.nodes, hqKeys = model.hqKeys;
    var fromK = fr * 17 + fc;
    if (hqKeys.has(fromK)) return [];
    if (st.grid[fromK] === undefined) return [];
    var srcP = st.byId[st.grid[fromK]];
    if (!srcP || srcP.seat !== seat || srcP.dead) return [];
    if (srcP.type === 11 || srcP.type === 12) return []; // 地雷、军旗不可移动
    var orig = nodes.get(fromK); if (!orig) return [];
    var isGB = srcP.type === 9;
    var out = new Map();
    function canLand(k) {
      var tid = st.grid[k];
      if (tid === undefined) return { ok: true, capId: undefined };
      var tp = st.byId[tid]; if (!tp || tp.seat === seat) return { ok: false };
      var nn = nodes.get(k); if (nn && nn.camp) return { ok: false };
      return { ok: true, capId: tid };
    }
    function addIf(k) { var l = canLand(k); if (l.ok) out.set(k, l.capId); return l.ok; }
    // ① 单步：相邻公路 + 相邻铁路各一格（所有可动棋子）
    var adj = new Set();
    orig.roads.forEach(function (k) { adj.add(k); });
    orig.rails.forEach(function (k) { adj.add(k); });
    adj.forEach(addIf);
    // ② 铁路多步：普通棋子只能直行（遇直角转弯点必须停）；工兵可在任意铁路节点转弯
    var seenPath = new Set();
    function railDfs(curK, prevK) {
      var cur = nodes.get(curK); if (!cur || !cur.rails.size) return;
      cur.rails.forEach(function (nbK) {
        if (nbK === prevK) return;
        if (prevK >= 0) {
          var t = model.turns[cur.fi], cls = 'str';
          if (t) { var v = t.get(nodes.get(prevK).fi + ',' + nodes.get(nbK).fi); cls = (v === undefined) ? 'rt' : v; }
          if (cls === 'rt' && !isGB) return;
        }
        var land = canLand(nbK); if (!land.ok) return;
        var tid = st.grid[nbK];
        out.set(nbK, tid);
        if (tid !== undefined) return;       // 铁路遇子即停，不可穿越
        var pathKey = prevK + '>' + curK + '>' + nbK;
        if (seenPath.has(pathKey)) return;
        seenPath.add(pathKey);
        // 工兵在铁路上任意一点都可“下车”：再走一格相邻公路/铁路并停下（或吃子）
        if (isGB) {
          var nbn = nodes.get(nbK);
          var nbAdj = new Set(); nbn.roads.forEach(function (x) { nbAdj.add(x); }); nbn.rails.forEach(function (x) { nbAdj.add(x); });
          nbAdj.forEach(function (x) { if (x !== curK) addIf(x); });
        }
        railDfs(nbK, curK);
      });
    }
    if (orig.rails.size) railDfs(fromK, -1);
    var res = [];
    out.forEach(function (capId, k) { res.push({ r: Math.floor(k / 17), c: k % 17, capId: capId }); });
    return res;
  }
  function aliveMineCount(st, seat) {
    var n = 0;
    for (var i = 0; i < st.pieces.length; i++) {
      var p = st.pieces[i];
      if (p && p.alive && !p.dead && p.seat === seat && p.type === 11) n++;
    }
    return n;
  }
  function battleOutcome(srcType, tgtType, tgtSeat) {
    if (tgtType === null || tgtType === undefined) return { code: 0, def: null };
    if (tgtType === 12) return { code: 6, def: { seat: tgtSeat, type: 12 } };
    if (srcType === 10 || tgtType === 10) return { code: 3, def: { seat: tgtSeat, type: tgtType } };
    if (tgtType === 11) return srcType === 9 ? { code: 4, def: { seat: tgtSeat, type: 11 } } : { code: 5, def: { seat: tgtSeat, type: 11 } };
    var P = { 1: 9, 2: 8, 3: 7, 4: 6, 5: 5, 6: 4, 7: 3, 8: 2, 9: 0 };
    var pa = P[srcType] || 0, pb = P[tgtType] || 0;
    if (pa > pb) return { code: 1, def: { seat: tgtSeat, type: tgtType } };
    if (pa < pb) return { code: 2, def: { seat: tgtSeat, type: tgtType } };
    return { code: 3, def: { seat: tgtSeat, type: tgtType } };
  }
  function allLegalForSeat(st, seat) {
    var res = [];
    for (var i = 0; i < st.pieces.length; i++) {
      var p = st.pieces[i]; if (!p.alive || p.dead || p.seat !== seat || p.type === 11 || p.type === 12) continue;
      var tg = legalTargets(st, seat, p.r, p.c);
      for (var j = 0; j < tg.length; j++) res.push({ p: p, to: tg[j] });
    }
    return res;
  }
  function analyzeGame(g) {
    var out = [], n = g.moves.length; if (!n) return out;
    var model = boardModel(), campKeys = model.campKeys;
    var states = [];
    for (var k = 0; k <= n; k++) states.push(J.computeState(g, k));
    function add(step, kind, type, seat, detail) {
      for (var i = 0; i < out.length; i++) if (out[i].step === step && out[i].kind === kind && out[i].type === type) return;
      out.push({ step: step, kind: kind, type: type, seat: seat, detail: detail });
    }
    function isEnemy(a, b) { return a !== b && (a + 2) % 4 !== b; }
    for (var i = 0; i < n; i++) {
      var m = g.moves[i], step = i + 1, before = states[i], after = states[i + 1];
      var pid = before.grid[m.fy * 17 + m.fx]; var mover = before.byId[pid]; if (!mover) continue;
      var tkey = m.ty * 17 + m.tx, tid = before.grid[tkey], target = tid !== undefined ? before.byId[tid] : null;
      var origKey = m.fy * 17 + m.fx, fromCamp = campKeys.has(origKey);
      var nextM = i + 1 < n ? g.moves[i + 1] : null;
      var helper = (m.seat + 2) % 4;

      // ---- 明显失误 ----
      var miss = null;
      if (mover.type >= 1 && mover.type <= 3 && m.code === 2 && m.def && m.def.type >= 4 && m.def.type <= 9) {
        miss = { type: '大子白送', detail: SEAT_NAME[m.seat] + UNI_NAME[mover.type] + '主动被' + SEAT_NAME[m.def.seat] + UNI_NAME[m.def.type] + '吃掉，没有换回等价子' };
      }
      if (!miss && mover.type === 10 && m.code === 3 && m.def && (m.def.type >= 5 || m.def.type === 11)) {
        miss = { type: '炸弹浪费', detail: '炸弹只炸掉' + SEAT_NAME[m.def.seat] + UNI_NAME[m.def.type] + '，交换明显吃亏' };
      }
      if (mover.type <= 3 && ((m.code === 5 && m.def && m.def.type === 11) || (m.code === 3 && m.def && m.def.type === 10))) {
        miss = { type: '大子踩雷、撞弹', detail: UNI_NAME[mover.type] + (m.code === 5 ? '主动踩地雷阵亡' : '主动撞炸弹同归于尽') };
      }
      if (!miss && mover.type === 9 && m.code === 2) {
        miss = { type: '关键子白丢', detail: '工兵无谓被吃，损失排雷与偷旗的关键子' };
      }
      if (!miss && m.code === 2) {
        var movable = 0, hasFlag = false;
        for (var pi = 0; pi < before.pieces.length; pi++) {
          var px = before.pieces[pi]; if (!px.alive || px.dead || px.seat !== m.seat) continue;
          if (px.type === 12) hasFlag = true;
          if (px.type !== 11 && px.type !== 12) movable++;
        }
        if (hasFlag && movable <= 1) miss = { type: '关键子白丢', detail: '最后能守旗的' + UNI_NAME[mover.type] + '阵亡，己方已无子可动' };
      }
      if (!miss && fromCamp && m.code === 2) miss = { type: '走出安全格', detail: '主动离开行营，马上被' + SEAT_NAME[m.def.seat] + UNI_NAME[m.def.type] + '吃掉' };
      if (!miss && fromCamp && m.code === 0 && nextM && nextM.seat !== m.seat && nextM.ty === m.ty && nextM.tx === m.tx &&
        (nextM.code === 1 || nextM.code === 3 || nextM.code === 4 || nextM.code === 6)) {
        miss = { type: '走出安全格', detail: '主动离开行营，下一步马上被' + SEAT_NAME[nextM.seat] + '吃掉' };
      }
      if (!miss && m.code === 6 && m.def && m.def.type === 12) {
        var how = mover.type === 9 ? '工兵偷旗' : (mover.type <= 3 ? '大子偷旗' : '被扛旗');
        miss = { type: '军旗失守', detail: '没防住' + SEAT_NAME[m.seat] + UNI_NAME[mover.type] + '，' + how + '成功' };
      }
      if (!miss && m.code === 4 && m.def && m.def.type === 11) {
        var defSeat = m.def.seat;
        for (var jj = i + 1; jj < Math.min(n, i + 7); jj++) {
          var mj = g.moves[jj];
          if (mj.code === 6 && mj.def && mj.def.seat === defSeat && (mj.seat === m.seat || (mj.seat + 2) % 4 === m.seat)) {
            miss = { type: '军旗失守', detail: '地雷被排掉后没有补防，' + (jj - i) + ' 步后军旗被扛' };
            break;
          }
        }
      }
      if (!miss) {
        var opps = allLegalForSeat(before, m.seat);
        var flagMove = null, bestBig = null;
        for (var oi = 0; oi < opps.length; oi++) {
          var lv = opps[oi]; if (lv.to.capId === undefined) continue;
          var tp = before.byId[lv.to.capId]; if (!tp || tp.seat === m.seat) continue;
          var bo = battleOutcome(lv.p.type, tp.type, tp.seat);
          var wins = bo.code === 1 || bo.code === 4 || bo.code === 6 || (bo.code === 3 && lv.p.type === 10);
          if (!wins) continue;
          // 地雷未清完时，真实规则不允许扛旗；不能把碰旗/无效路线当成“本可扛旗”。
          if (tp.type === 12 && aliveMineCount(before, tp.seat) === 0) { if (!flagMove) flagMove = { p: lv.p, seat: tp.seat }; }
          else if (tp.type >= 1 && tp.type <= 3) {
            if (!bestBig || tp.type < bestBig.type) bestBig = { p: lv.p, seat: tp.seat, type: tp.type };
          }
        }
        var nextHarm = false, nextFlagMate = false;
        if (nextM) {
          if (nextM.code === 6 && nextM.def && nextM.def.seat === helper) nextFlagMate = true;
          if (nextM.def && (nextM.def.seat === m.seat || nextM.def.seat === helper) &&
            (nextM.def.type === 12 || nextM.def.type <= 4) && (nextM.code === 1 || nextM.code === 3 || nextM.code === 4 || nextM.code === 6)) nextHarm = true;
        }
        if (flagMove && m.code !== 6) {
          miss = { type: '错过关键一步', detail: '本可用' + UNI_NAME[flagMove.p.type] + '扛' + SEAT_NAME[flagMove.seat] + '军旗，却走了别的步' };
        }
        if (!miss && nextFlagMate && nextM) {
          var originK = nextM.fy * 17 + nextM.fx, attacker = before.byId[before.grid[originK]];
          if (attacker) {
            var canSt = false;
            for (var ci2 = 0; ci2 < opps.length; ci2++) {
              var lv2 = opps[ci2];
              if (lv2.to.r === nextM.fy && lv2.to.c === nextM.fx && lv2.to.capId !== undefined) {
                var bo2 = battleOutcome(lv2.p.type, attacker.type, attacker.seat);
                if (bo2.code === 1 || bo2.code === 3 || bo2.code === 4 || bo2.code === 6) { canSt = true; break; }
              }
            }
            if (canSt) miss = { type: '错过关键一步', detail: '本可拦截对方' + UNI_NAME[attacker.type] + '，避免对家军旗失守' };
          }
        }
        if (!miss && bestBig && nextHarm) {
          var actualGotBig = (m.code === 1 || m.code === 3 || m.code === 4 || m.code === 6) && m.def && m.def.type >= 1 && m.def.type <= 3 && m.def.type <= bestBig.type;
          if (!actualGotBig) miss = { type: '错过关键一步', detail: '本可吃对方' + SEAT_NAME[bestBig.seat] + UNI_NAME[bestBig.type] + '，下一步己方明显吃亏' };
        }
      }
      if (miss) add(step, 'miss', miss.type, m.seat, miss.detail);

      // ---- 好棋妙手 ----
      var good = null;
      if (mover.type === 10 && m.code === 3 && m.def && (m.def.type === 1 || m.def.type === 2)) {
        good = { type: '炸弹换大子', detail: '一枚炸弹换掉' + SEAT_NAME[m.def.seat] + UNI_NAME[m.def.type] + '，交换明显赚' };
      }
      if (!good && mover.type === 9 && (m.code === 4 || m.code === 6)) {
        if (m.code === 4) {
          var flagSoon = false, fseat = m.def.seat;
          for (var fj = i + 1; fj < Math.min(n, i + 7); fj++) {
            var fm = g.moves[fj];
            if (fm.code === 6 && fm.def && fm.def.seat === fseat && (fm.seat === m.seat || (fm.seat + 2) % 4 === m.seat)) { flagSoon = true; break; }
          }
          good = { type: '工兵立功', detail: '排掉' + SEAT_NAME[fseat] + '地雷' + (flagSoon ? '，打开旗路' : '') };
        } else good = { type: '工兵立功', detail: '工兵扛旗成功' };
      }
      if (!good && m.code === 0 && mover.type >= 5 && nextM && nextM.def && nextM.def.seat === m.seat &&
        nextM.ty === m.ty && nextM.tx === m.tx && (nextM.code === 1 || nextM.code === 4 || nextM.code === 6) && nextM.type <= 3 && i + 2 < n) {
        var n2 = g.moves[i + 2];
        if ((n2.seat === m.seat || n2.seat === helper) && n2.ty === nextM.ty && n2.tx === nextM.tx) {
          var bo3 = battleOutcome(n2.type, nextM.type, nextM.seat);
          if (bo3.code === 1 || bo3.code === 3 || bo3.code === 4 || bo3.code === 6) {
            good = { type: '弃子诱敌', detail: '故意送' + UNI_NAME[mover.type] + '，引对方' + UNI_NAME[nextM.type] + '进入埋伏，第' + (i + 3) + '步反吃' };
          }
        }
      }
      if (!good && i > 0) {
        var pm = g.moves[i - 1];
        if (pm.seat !== m.seat && pm.type <= 3 && (pm.code === 1 || pm.code === 4 || pm.code === 6) && m.ty === pm.ty && m.tx === pm.tx) {
          var bo4 = battleOutcome(mover.type, pm.type, pm.seat);
          if (bo4.code === 1 || bo4.code === 3 || bo4.code === 4 || bo4.code === 6) {
            good = { type: '反吃截杀', detail: '对方' + UNI_NAME[pm.type] + '刚吃子，立刻用' + UNI_NAME[mover.type] + '反吃' };
          }
        }
      }
      if (!good && i > 0) {
        var pm2 = g.moves[i - 1], pdef = pm2.def;
        if (pm2.seat !== m.seat && pdef && (pdef.seat === m.seat || pdef.seat === helper) && pm2.ty === m.ty && pm2.tx === m.tx &&
          (pm2.code === 4 || (pm2.code === 1 && pdef.type <= 4) || pdef.type === 12)) {
          var bo5 = battleOutcome(mover.type, pm2.type, pm2.seat);
          if (bo5.code === 1 || bo5.code === 3 || bo5.code === 4 || bo5.code === 6) {
            good = { type: '关键防守', detail: (pdef.seat === m.seat ? '及时回防，吃掉' : '为对家拦住') + SEAT_NAME[pm2.seat] + UNI_NAME[pm2.type] };
          }
        }
      }
      if (!good && mover.type <= 3 && m.code === 6 && m.def) {
        good = { type: '大子突破', detail: UNI_NAME[mover.type] + '直取' + SEAT_NAME[m.def.seat] + '军旗' };
      }
      if (!good && mover.type <= 3 && m.code === 1) {
        for (var nx = i + 1; nx < Math.min(n, i + 5); nx++) {
          var nmv = g.moves[nx];
          if (nmv.seat === m.seat && nmv.type === mover.type && nmv.fy === m.ty && nmv.fx === m.tx && (nmv.code === 1 || nmv.code === 4 || nmv.code === 6)) {
            good = { type: '大子突破', detail: UNI_NAME[mover.type] + '连续吃子，撕开防线' }; break;
          }
        }
      }
      if (!good) {
        if (mover.type <= 3 && fromCamp && (m.code === 1 || m.code === 6 || m.code === 4)) {
          good = { type: '铁路、行营奇袭', detail: '行营藏' + UNI_NAME[mover.type] + '，突然出击' };
        } else if (mover.type === 9 && Math.abs(m.ty - m.fy) > 1 && Math.abs(m.tx - m.fx) > 1 && Math.abs(m.ty - m.fy) !== Math.abs(m.tx - m.fx)) {
          good = { type: '铁路、行营奇袭', detail: '工兵在铁路上拐弯奇袭' };
        }
      }
      if (!good) {
        for (var ss = 0; ss < 4; ss++) {
          if (ss === m.seat || ss === helper) continue;
          if (before.status[ss] === 'alive' && after.status[ss] === 'stuck') { good = { type: '双威胁、困毙', detail: '把' + SEAT_NAME[ss] + '封死到无子可动' }; break; }
        }
      }
      if (!good) {
        var ftg = legalTargets(after, m.seat, m.ty, m.tx);
        var flagThreats = {}, bigThreats = {}, otherThreats = 0, threatSeats = {};
        for (var ti = 0; ti < ftg.length; ti++) {
          var tv = ftg[ti]; if (tv.capId === undefined) continue;
          var tpx = after.byId[tv.capId]; if (!tpx || !isEnemy(m.seat, tpx.seat)) continue;
          var tb = battleOutcome(mover.type, tpx.type, tpx.seat);
          var tw = tb.code === 1 || tb.code === 4 || tb.code === 6 || (tb.code === 3 && (mover.type === 10 || tpx.type === 10));
          if (!tw) continue;
          if (tpx.type === 12) flagThreats[tpx.seat] = 1;
          else if (tpx.type >= 1 && tpx.type <= 3) { bigThreats[tpx.seat] = 1; threatSeats[tpx.seat] = 1; }
          else otherThreats++;
        }
        var flagN = Object.keys(flagThreats).length, bigN = Object.keys(bigThreats).length;
        if (flagN && (bigN || otherThreats || flagN > 1 || Object.keys(threatSeats).length + flagN > 1)) {
          good = { type: '双威胁、困毙', detail: '同时威胁' + (flagN ? '军旗' : '') + (flagN && bigN ? '与主力' : '') + '，对手顾不过来' };
        } else if (bigN >= 2) {
          good = { type: '双威胁、困毙', detail: '同时威胁两家主力，形成双杀' };
        }
      }
      if (good) add(step, 'good', good.type, m.seat, good.detail);
    }
    out.sort(function (a, b) { return a.step - b.step || (a.kind === 'miss' ? -1 : 1); });
    return out;
  }

  function scheduleHints() {
    var g = S.game; clearTimeout(app.hintTimer);
    if (!g) return;
    g._hints = null; app.hintComputing = true;
    updateKeymarkUI();
    app.hintTimer = setTimeout(function () {
      if (S.game !== g) return;
      try { g._hints = analyzeGame(g); } catch (e) { console.warn('自动提示分析失败', e); g._hints = []; }
      app.hintComputing = false;
      if (S.game !== g) return;
      if (app.var && app.var.active) { renderVarBarOnly(); }
      else { updateKeymarkUI(); renderAutoHintUI(); }
      if (!$('keyTurnsModal').classList.contains('hidden')) renderKeyTurnsList();
    }, 70);
  }
  function ensureHints() {
    var g = S.game; if (!g) return [];
    if (!g._hints) { app.hintComputing = true; try { g._hints = analyzeGame(g); } catch (e) { g._hints = []; } app.hintComputing = false; updateKeymarkUI(); renderAutoHintUI(); }
    return g._hints || [];
  }
  function renderAutoHintUI() {
    var g = S.game, el = $('autoHintLine'); if (!el) return;
    if (!g || !g._hints || !g._hints.length || (app.var && app.var.active)) { el.style.display = 'none'; return; }
    var hs = g._hints.filter(function (h) { return h.step === S.k; });
    if (!hs.length) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.innerHTML = '✦ 自动提示：' + hs.map(function (h) { return '<b>' + (h.kind === 'good' ? '好棋 · ' : '失误 · ') + esc(h.type) + '</b>'; }).join('　');
    el.onclick = function () { openKeyTurnsModal('all'); };
  }
  function openHintsModal() { openKeyTurnsModal('all'); }
  function renderHintsList() { if (!$('keyTurnsModal').classList.contains('hidden')) renderKeyTurnsList(); }

  // ---------------- 变着推演 ----------------
  function varBarOnly() {
    var v = app.var;
    if (!v || !v.active) return;
    $('varBaseStep').textContent = v.baseStep; $('varMoveCount').textContent = v.moves.length;
    var autoOn = !!v.autoRunning;
    var human = S.rot % 4;
    var waitingHuman = autoOn && !v.thinking && !v.ended && v.nextSeat === human;
    if (v.ended) $('varTurn').textContent = '已终局';
    else if (v.thinking && autoOn) $('varTurn').textContent = '当前：' + SEAT_NAME[v.nextSeat] + ' · 辅助推演思考中…';
    else if (v.thinking) $('varTurn').textContent = '当前：' + SEAT_NAME[v.nextSeat] + ' · 思考中…';
    else if (waitingHuman) $('varTurn').textContent = '当前：' + SEAT_NAME[v.nextSeat] + '（主视角）· 等待你手动走棋';
    else $('varTurn').textContent = '当前：' + SEAT_NAME[v.nextSeat] + (v.nextSeat === human ? '（主视角）' : '');
    $('varUndo').disabled = !v.moves.length || !!v.thinking || autoOn;
    $('varSave').disabled = !v.moves.length || !!v.thinking || autoOn;
    $('varCancel').disabled = !!v.thinking || autoOn;
    var go = $('varEngineMove');
    if (go) { go.disabled = !!v.ended || !!v.thinking || autoOn; go.textContent = '走一步'; }
    var auto = $('varAuto');
    if (auto) {
      auto.disabled = !!v.ended || (!!v.thinking && !autoOn) || (!!v.autoStop && autoOn);
      auto.textContent = autoOn ? (v.autoStop ? '正在停止…' : '停止推演') : '辅助推演';
      auto.classList.toggle('stop', autoOn);
      auto.title = autoOn ? '停止辅助推演（正在思考时，当前这一手走完后停下）' : 'AI 连续自动替其余三方落子；轮到主视角（棋盘下方）会自动停下，等你手动走棋后再继续';
    }
    if ($('varEngine')) $('varEngine').disabled = !!v.thinking;
  }
  function renderVarBarOnly() { varBarOnly(); var g = S.game; if (g && $('keyTurnCount')) $('keyTurnCount').textContent = String(Object.keys(g.keymarks || {}).length + (g._hints ? g._hints.length : 0)); }
  function varGameObj() {
    var g = S.game, v = app.var;
    var prefix = g.moves.slice(0, v.baseStep);
    var posts = (g.posts || []).slice(0, v.baseStep + 1).map(function (x) { return x || []; });
    while (posts.length < prefix.length + 1) posts.push([]);
    var moves = prefix.concat(v.moves);
    var posts2 = posts.concat(v.moves.map(function () { return []; }));
    return Object.assign({}, g, { moves: moves, posts: posts2 });
  }
  function computeVarState() { var v = app.var; return J.computeState(varGameObj(), v.baseStep + v.moves.length); }
  function nextAliveSeat(seat, st) {
    for (var d = 1; d <= 4; d++) { var s = (seat + d) % 4; if (st.status[s] === 'alive') return s; }
    return seat;
  }
  // ---------------- 烽火 / 星火 / 燎原 引擎适配（复盘全明牌 → 烽火四国对局状态） ----------------
  var F_SEAT = [0, 3, 2, 1];            // 我方座位（下/右/上/左）→ 烽火座位（南/东/北/西）
  var KIND_BY_TYPE = ['', 'siling', 'junzhang', 'shizhang', 'lvzhang', 'tuanzhang', 'yingzhang', 'lianzhang', 'paizhang', 'gongbing', 'zhadan', 'dilei', 'junqi'];
  function detectFourMode(g) {
    if (g._fourMode) return g._fourMode;
    var chaos = false;
    for (var i = 0; i < g.moves.length; i++) {
      var m = g.moves[i];
      if (m.def && ((m.seat + 2) % 4) === m.def.seat) { chaos = true; break; }
    }
    g._fourMode = chaos ? 'chaos' : 'allies';
    return g._fourMode;
  }
  function buildFenghuoGame(st, ourSeat) {
    var C = JQ.C, mode = detectFourMode(S.game);
    var sw = Object.assign({}, C.defaultSwitches(), {
      revealLevel: (C.REVEAL && C.REVEAL.ALL) || 3,
      onlyGongbingCarryFlag: false,
      flagNeedMinesCleared: false,
      flagRevealOnCommanderDeath: false,
      bombCanKillFlag: true,
      gongbingRailTurn: true,
      gongbingSurviveMine: true,
      hqCapturable: true,
      allyEnterCamps: false,
      drawNoCaptureMoves: 0,
      stuckLose: false
    });
    var fg = new JQ.Game.Game({ mode: C.MODE.PVE4, fourMode: mode, sw: sw });
    var cellByRC = {}, rcByCellId = {};
    for (var i = 0; i < fg.board.cells.length; i++) {
      var c = fg.board.cells[i], r = c.y - 1, cc = c.x - 1;
      cellByRC[r * 17 + cc] = c.id;
      rcByCellId[c.id] = { r: r, c: cc };
    }
    fg.phase = 'play';
    fg.turnSeat = F_SEAT[ourSeat];
    fg.moveNo = app.var ? (app.var.baseStep + app.var.moves.length) : S.k;
    fg.noCapture = 0; fg.history = []; fg.events = []; fg.result = null;
    fg.pieces = []; fg.pieceById = {}; fg.occ = new Array(fg.board.N).fill(null);
    var flagCellBySide = {};
    st.pieces.forEach(function (p) {
      var fs = F_SEAT[p.seat], kind = KIND_BY_TYPE[p.type];
      var cell = cellByRC[p.r * 17 + p.c];
      if (!cell || !kind) return;
      var alive = !p.dead;
      var fp = { id: 'p' + p.id, side: fs, kind: kind, cell: cell, alive: alive, hasMoved: true };
      fg.pieces.push(fp); fg.pieceById[fp.id] = fp;
      if (alive) fg.occ[fg.board.idx[cell]] = fp;
      if (kind === 'junqi') flagCellBySide[fs] = cell;
    });
    for (var s = 0; s < 4; s++) {
      var kn = fg.knowledge[s];
      fg.pieces.forEach(function (fp) { kn.known[fp.id] = fp.kind; });
      Object.keys(flagCellBySide).forEach(function (sd) { kn.flagCells[sd] = flagCellBySide[sd]; });
    }
    for (var os = 0; os < 4; os++) {
      var fs2 = F_SEAT[os];
      var aliveSeat = (st.status[os] === 'alive') && st.pieces.some(function (p) { return p.seat === os && !p.dead; });
      fg.eliminated[fs2] = !aliveSeat;
    }
    fg.eliminated[fg.turnSeat] = false; // 当前行棋方一定可行动
    return { fg: fg, cellByRC: cellByRC, rcByCellId: rcByCellId, fs: F_SEAT[ourSeat], mode: mode };
  }
  function fMoveToOurs(res, ctx) {
    if (!res) return null;
    var f = res.from, t = res.to;
    if (res.move) { f = res.move.from; t = res.move.to; }
    if (f === undefined || t === undefined || f === null || t === null) return null;
    var a = ctx.rcByCellId[f], b = ctx.rcByCellId[t];
    if (!a || !b) return null;
    return { from: { r: a.r, c: a.c }, to: { r: b.r, c: b.c } };
  }
  function isOurMoveLegal(st, seat, mv) {
    if (!mv || !mv.from || !mv.to) return false;
    var pid = st.grid[mv.from.r * 17 + mv.from.c];
    if (pid === undefined) return false;
    var p = st.byId[pid];
    if (!p || p.dead || p.seat !== seat) return false;
    var legal = legalTargets(st, seat, mv.from.r, mv.from.c);
    for (var i = 0; i < legal.length; i++) if (legal[i].r === mv.to.r && legal[i].c === mv.to.c) return true;
    return false;
  }
  function engineFenghuo(ctx) {
    return new Promise(function (resolve, reject) {
      var agent = new JQ.AIAgent.AIAgent({
        observe: function () { return ctx.fg.observe(ctx.fs); },
        eventsSince: function (cursor) { return { events: ctx.fg.eventsSince(ctx.fs, cursor), cursor: ctx.fg.events.length }; },
        board: ctx.fg.board, seat: ctx.fs, tierKey: 'commander',
        persona: (JQ.Persona && JQ.Persona.pick) ? JQ.Persona.pick(Math.random) : null,
        rng: Math.random
      });
      agent.params.budgetMs = 420;
      if (agent.params.budgetMs4p !== undefined) agent.params.budgetMs4p = 420;
      var gen, start = Date.now(), guard = start + 2600, first = true;
      try { gen = agent.think(); } catch (e) { reject(e); return; }
      (function pump() {
        try {
          var chunkEnd = Date.now() + 16;
          while (Date.now() < chunkEnd) {
            var r = gen.next();
            if (r.done) { resolve(r.value || null); return; }
            if (Date.now() > guard) { resolve(null); return; }
          }
          setTimeout(pump, 0);
        } catch (e) { reject(e); }
      })();
    });
  }
  async function engineXinghuo(ctx) {
    var agent = new JQ.Xinghuo.FourAgent({
      observe: function () { return ctx.fg.observe(ctx.fs); },
      eventsSince: function (cursor) { return ctx.fg.eventsSince(ctx.fs, cursor); },
      seat: ctx.fs, rng: Math.random, sw: ctx.fg.sw,
      budgetMs: 420, worlds: 6, depth: 6, rootK: 10, rootK2: 5, qdepth: 1, risk: 0.2
    });
    return await agent.think();
  }
  function engineLiaoyuan(ctx) {
    try { if (JQ.Liaoyuan && JQ.Liaoyuan.init) JQ.Liaoyuan.init({ C: JQ.C, Rules: JQ.Rules }); } catch (_) { }
    return JQ.Liaoyuan.choose(ctx.fg, ctx.fs, { budgetMs: 360, depth: 6, qdepth: 1 });
  }
  async function chooseEngineMove(seat, st, engineKey) {
    if (engineKey === 'acg') throw new Error('ACG 内核仅支持二人 60 格，不能用于四国 129 格棋盘');
    if (engineKey === 'qianchen') throw new Error('前尘内核仅支持二人 60 格，不能用于四国 129 格棋盘');
    var ctx = buildFenghuoGame(st, seat);
    function setLabel(mv, label) { if (mv) mv.engine = label; return mv; }
    if (engineKey === 'fenghuo') {
      var rf = await engineFenghuo(ctx);
      return setLabel(fMoveToOurs(rf, ctx), '烽火');
    }
    if (engineKey === 'xinghuo') {
      var rx = await engineXinghuo(ctx);
      return setLabel(fMoveToOurs(rx, ctx), '星火');
    }
    if (engineKey === 'liaoyuan') {
      var rl = await new Promise(function (res, rej) { setTimeout(function () { try { res(engineLiaoyuan(ctx)); } catch (e) { rej(e); } }, 0); });
      return setLabel(fMoveToOurs(rl, ctx), '燎原');
    }
    // 三军（key 仍为 council）：并发计算，合法走法投票；票数相同按 烽火 → 星火 → 燎原 取先
    var jobs = [
      { key: 'fenghuo', label: '烽火', p: engineFenghuo(ctx) },
      { key: 'xinghuo', label: '星火', p: engineXinghuo(ctx) },
      { key: 'liaoyuan', label: '燎原', p: new Promise(function (res, rej) { setTimeout(function () { try { res(engineLiaoyuan(ctx)); } catch (e) { rej(e); } }, 0); }) }
    ];
    var settled = await Promise.all(jobs.map(function (j) { return j.p.then(function (v) { return { j: j, v: v }; }, function (e) { return { j: j, err: e }; }); }));
    var votes = {}, order = [];
    settled.forEach(function (o) {
      if (!o || o.err) return;
      var mv = fMoveToOurs(o.v, ctx);
      if (!mv || !isOurMoveLegal(st, seat, mv)) return;
      var key = mv.from.r + ',' + mv.from.c + '>' + mv.to.r + ',' + mv.to.c;
      if (!votes[key]) { votes[key] = { mv: mv, n: 0, labels: [] }; order.push(key); }
      votes[key].n++; votes[key].labels.push(o.j.label);
    });
    if (!order.length) return null;
    order.sort(function (a, b) { return votes[b].n - votes[a].n; });
    var pick = votes[order[0]];
    pick.mv.engine = pick.n > 1 ? ('三军 · ' + pick.labels.join('/') + ' ' + pick.n + '票一致') : ('三军 · ' + pick.labels[0]);
    return pick.mv;
  }
  function commitEngineMove(v, seat, mv, st) {
    if (!mv) throw new Error('引擎没有给出可用走法');
    if (!isOurMoveLegal(st, seat, mv)) throw new Error('引擎返回的走法不符合当前盘面规则');
    v.selected = { r: mv.from.r, c: mv.from.c };
    v.legal = legalTargets(st, seat, mv.from.r, mv.from.c);
    if (!applyVarMove(mv.from, mv.to)) throw new Error('走法应用失败');
    return v.moves[v.moves.length - 1];
  }
  async function runVarEngineMove() {
    var v = app.var; if (!v || !v.active || v.ended || v.thinking) return;
    if (v.autoRunning) return;
    var st = computeVarState(), seat = v.nextSeat;
    var engineKey = ($('varEngine') && $('varEngine').value) || 'council';
    v.thinking = true; renderVarBarOnly();
    try {
      var mv = await chooseEngineMove(seat, st, engineKey);
      if (!app.var || app.var !== v || !v.active) return;
      var last = commitEngineMove(v, seat, mv, st);
      v.thinking = false; renderVarBarOnly();
      toast((mv.engine || '引擎') + ' 已走：' + friendlyMove(S.game, last));
    } catch (e) {
      if (app.var === v) {
        v.thinking = false; v.autoRunning = false; v.autoStop = false; v.selected = null; v.legal = [];
        renderVarRight(computeVarState()); drawVarLayer(computeVarState()); renderVarBarOnly();
        toast('引擎推演失败：' + (e && e.message ? e.message : e));
      }
    }
  }
  // 辅助推演 v4.0.4：连续自动替除主视角（当前屏幕下方 = S.rot%4）以外的三方落子；
  // 轮到主视角自动暂停等待人工走棋，人工走完后自动继续；点击「停止推演」立即停止（思考中则当前这手走完后停）
  function autoloopSleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function autoLoop(v) {
    var engineKey = ($('varEngine') && $('varEngine').value) || 'council';
    var moved = 0;
    try {
      while (app.var === v && v.active && !v.ended && !v.autoStop) {
        var human = S.rot % 4; v.humanSeat = human;
        if (v.nextSeat === human) break;
        var st = computeVarState(), seat = v.nextSeat;
        v.thinking = true; v.selected = null; v.legal = []; drawVarLayer(st); renderVarBarOnly();
        var mv = await chooseEngineMove(seat, st, engineKey);
        if (app.var !== v || !v.active) return;
        var last = commitEngineMove(v, seat, mv, st);
        moved++; v.autoMoved = (v.autoMoved || 0) + 1;
        if (app.var === v && v.active) {
          renderVarBarOnly();
          toast((mv.engine || '引擎') + ' 已走一步：' + friendlyMove(S.game, last));
        }
        await autoloopSleep(180);
      }
      if (app.var === v && v.active) {
        var stopped = !!v.autoStop, ended = !!v.ended;
        v.thinking = false; v.autoStop = false; v.selected = null; v.legal = [];
        var human2 = S.rot % 4; v.humanSeat = human2;
        if (ended || stopped) { v.autoRunning = false; }
        else if (v.nextSeat === human2) { v.autoRunning = true; }
        else { v.autoRunning = false; }
        drawVarLayer(computeVarState()); renderVarBarOnly();
        if (ended) toast('辅助推演结束：已终局（本次共 ' + moved + ' 手）');
        else if (stopped) toast('已停止辅助推演：本次共走了 ' + moved + ' 手');
        else if (v.nextSeat === human2) toast('辅助推演已走 ' + moved + ' 手，轮到你（' + SEAT_NAME[human2] + '）走棋，走完自动继续');
        else toast('辅助推演暂停：本次走了 ' + moved + ' 手');
      }
    } catch (e) {
      if (app.var === v) {
        v.thinking = false; v.autoRunning = false; v.autoStop = false; v.selected = null; v.legal = [];
        renderVarRight(computeVarState()); drawVarLayer(computeVarState()); renderVarBarOnly();
        toast('辅助推演失败：' + (e && e.message ? e.message : e));
      }
    }
  }
  async function runVarAuto() {
    var v = app.var; if (!v || !v.active) return;
    if (v.autoRunning) {
      if (v.thinking) { v.autoStop = true; renderVarBarOnly(); toast('正在停止辅助推演：当前这一手走完后停下'); }
      else { v.autoRunning = false; v.autoStop = false; v.thinking = false; renderVarBarOnly(); toast('已停止辅助推演：本次共走了 ' + (v.autoMoved || 0) + ' 手'); }
      return;
    }
    if (v.thinking || v.ended) return;
    var human = S.rot % 4; v.humanSeat = human;
    var engineKey = ($('varEngine') && $('varEngine').value) || 'council';
    v.autoRunning = true; v.autoStop = false; v.autoMoved = 0; v.thinking = false;
    v.selected = null; v.legal = []; drawVarLayer(computeVarState()); renderVarBarOnly();
    if (v.nextSeat === human) {
      toast('辅助推演：轮到你（' + SEAT_NAME[human] + '）走棋，走完自动替其余三方落子');
      return;
    }
    autoLoop(v);
  }
  // 主视角手动走完一步后，若辅助推演仍在等待，则自动继续替其余三方落子
  function continueAutoAfterManual() {
    var v = app.var; if (!v || !v.active) return;
    var human = S.rot % 4; v.humanSeat = human;
    if (!v.autoRunning || v.thinking || v.autoStop) return;
    if (v.ended) { v.autoRunning = false; renderVarBarOnly(); toast('辅助推演结束：已终局（本次共 ' + (v.autoMoved || 0) + ' 手）'); return; }
    if (v.nextSeat === human) { v.thinking = false; renderVarBarOnly(); return; }
    v.thinking = true; renderVarBarOnly();
    autoLoop(v);
  }
  // 推演途中旋转视角：主视角随“当前屏幕下方”改变
  function syncVarHumanAfterRotate() {
    var v = app.var; if (!v || !v.active) return;
    var human = S.rot % 4; v.humanSeat = human;
    if (v.autoRunning && !v.thinking && !v.autoStop && !v.ended) {
      if (v.nextSeat === human) {
        v.thinking = false; renderVarBarOnly();
        toast('主视角已切换为' + SEAT_NAME[human] + '：轮到你走棋');
      } else {
        v.thinking = true; renderVarBarOnly(); autoLoop(v);
      }
    } else {
      renderVarBarOnly();
    }
  }
  function clearVarLayer() { var el = $('varLayer'); if (el) { el.classList.remove('show'); el.innerHTML = ''; } }
  function drawVarLayer(st) {
    var el = $('varLayer'); if (!el) return;
    var v = app.var;
    if (!v || !v.active) { el.classList.remove('show'); el.innerHTML = ''; return; }
    el.classList.add('show');
    var h = '';
    if (v.selected) {
      var a = pieceXY(v.selected.r, v.selected.c, S.rot);
      h += '<circle cx="' + a.x.toFixed(1) + '" cy="' + a.y.toFixed(1) + '" r="15.5" fill="rgba(245,158,11,.16)" stroke="#d97706" stroke-width="2.6"/>';
    }
    v.legal.forEach(function (t) {
      var b = pieceXY(t.r, t.c, S.rot);
      var cap = t.capId !== undefined;
      h += '<circle cx="' + b.x.toFixed(1) + '" cy="' + b.y.toFixed(1) + '" r="' + (cap ? 14 : 11.5) + '" fill="' + (cap ? 'rgba(220,68,68,.14)' : 'rgba(22,163,74,.14)') + '" stroke="' + (cap ? '#dc2626' : '#16a34a') + '" stroke-width="2"/>';
      if (!cap) h += '<circle cx="' + b.x.toFixed(1) + '" cy="' + b.y.toFixed(1) + '" r="2.8" fill="#16a34a"/>';
    });
    el.innerHTML = h;
  }
  function renderVarRight(st) {
    var g = S.game, v = app.var, total = g.moves.length;
    var cur = v.baseStep + v.moves.length;
    $('recNow').textContent = cur; $('recTotal').textContent = total;
    $('recState').textContent = ' · 变着分支';
    $('subTitle').textContent = (g._title || g.filename) + ' · 变着推演 · 基准第 ' + v.baseStep + ' 步';
    $('subTitle').title = g.filename;
    $('phasePill').textContent = v.ended ? '变着·终局' : ('变着·第 ' + cur + ' 步');
    var range = $('rangeStep'); range.max = total; range.value = Math.min(S.k, total); range.disabled = true;
    var statusEl = $('statusLine'); statusEl.className = 'rp-status';
    if (v.ended) statusEl.textContent = '变着终局：' + (v.moves.length ? friendlyMove(g, v.moves[v.moves.length - 1]) : '');
    else if (!v.moves.length) statusEl.textContent = '变着推演：请点击' + SEAT_NAME[v.nextSeat] + '的棋子，再点击绿色/红色落点。';
    else statusEl.textContent = '变着第 ' + cur + ' 步 · ' + friendlyMove(g, v.moves[v.moves.length - 1]);
    var lines = [];
    var from = Math.max(0, v.moves.length - 2);
    v.moves.slice(from).forEach(function (mv, idx) {
      lines.push('<span class="' + (mv.code === 0 ? 'quiet' : 'battle') + '">变着#' + (v.baseStep + from + idx + 1) + '　' + esc(friendlyMove(g, mv)) + '</span>');
    });
    $('rawBox').innerHTML = lines.length ? lines.join('\n') : '—';
    renderHistory();
    $('manualLine').innerHTML = '';
    $('noteWrap').style.display = 'none'; $('noteBadge').style.display = 'none';
    $('autoHintLine').style.display = 'none';
    $('btnUndoAnn').disabled = true; $('btnRedoAnn').disabled = true;
    $('btnFirst').disabled = true; $('btnPrev').disabled = true; $('btnNext').disabled = true; $('btnLast').disabled = true;
    $('btnPlay').disabled = true;
    var btns = document.querySelectorAll('.km-btn'); for (var i = 0; i < btns.length; i++) { btns[i].disabled = true; btns[i].classList.remove('active'); }
    ['btnKeyTurns', 'btnVar'].forEach(function (id) { var el = $(id); if (el) el.disabled = true; });
    if ($('keyTurnCount')) $('keyTurnCount').textContent = String(Object.keys(g.keymarks || {}).length + (g._hints ? g._hints.length : 0));
    varBarOnly();
  }
  function renderVariationState(st) {
    S.state = st;
    renderBoard(st, false); renderLeft(st); renderCasualties(st); renderVarRight(st); drawVarLayer(st);
  }
  function startVariation(baseStep, branch) {
    var g = S.game; if (!g) return;
    closeModal('varModal'); stopPlay();
    if (app.var && app.var.active) exitVariation(false, true);
    baseStep = Math.max(0, Math.min(baseStep, g.moves.length));
    var cp = branch ? JSON.parse(JSON.stringify(branch.moves || [])) : [];
    app.var = { active: true, baseStep: baseStep, initialSeat: 0, nextSeat: 0, moves: cp, selected: null, legal: [], ended: false, thinking: false, branchId: branch ? branch.id : null };
    var st0 = J.computeState(g, baseStep);
    if (g.moves[baseStep]) app.var.initialSeat = g.moves[baseStep].seat;
    else if (baseStep > 0) app.var.initialSeat = nextAliveSeat(g.moves[baseStep - 1].seat, st0);
    else app.var.initialSeat = 0;
    app.var.nextSeat = app.var.initialSeat;
    if (branch) {
      app.var.ended = !!branch.ended;
      if (cp.length) var last = cp[cp.length - 1];
      var vst = computeVarState();
      app.var.nextSeat = cp.length ? nextAliveSeat(cp[cp.length - 1].seat, vst) : app.var.initialSeat;
      if (vst.status.every(function (s) { return s !== 'alive'; })) app.var.ended = true;
    }
    app.var.humanSeat = app.var.initialSeat; app.var.autoRunning = false; app.var.autoStop = false;
    $('varBar').classList.remove('hidden'); $('rightPanel').classList.add('var-mode');
    renderVariationState(computeVarState());
    toast('变着推演：点击' + SEAT_NAME[app.var.nextSeat] + '棋子选择走法');
  }
  function exitVariation(restore, silent) {
    if (!app.var || !app.var.active) return;
    app.var.active = false; app.var.selected = null; app.var.legal = [];
    $('varBar').classList.add('hidden'); $('rightPanel').classList.remove('var-mode');
    clearVarLayer();
    if (restore !== false && !silent && S.game) renderAll(false);
  }
  function applyVarMove(from, to) {
    var v = app.var; if (!v || !v.active || v.ended) return false;
    if (!v.legal.some(function (t) { return t.r === to.r && t.c === to.c; })) return false;
    var st = computeVarState();
    var pid = st.grid[from.r * 17 + from.c]; if (pid === undefined) return false;
    var src = st.byId[pid]; if (!src || src.seat !== v.nextSeat) return false;
    var tkey = to.r * 17 + to.c, tid = st.grid[tkey], tgt = tid !== undefined ? st.byId[tid] : null;
    if (tgt && tgt.seat === src.seat) return false;
    var bo = battleOutcome(src.type, tgt ? tgt.type : null, tgt ? tgt.seat : -1);
    var m = { rec: v.baseStep + v.moves.length, seat: v.nextSeat, type: src.type, fy: from.r, fx: from.c, ty: to.r, tx: to.c, code: bo.code, def: bo.def, var: true };
    v.moves.push(m); v.selected = null; v.legal = [];
    var nst = computeVarState();
    if (bo.code === 6) v.ended = true;
    else {
      v.nextSeat = nextAliveSeat(m.seat, nst);
      if (nst.status.every(function (s) { return s !== 'alive'; })) v.ended = true;
    }
    renderVariationState(nst);
    return true;
  }
  function undoVarMove() {
    var v = app.var; if (!v || !v.active || !v.moves.length) return;
    v.moves.pop(); v.selected = null; v.legal = []; v.ended = false;
    var st = computeVarState();
    if (v.moves.length) v.nextSeat = nextAliveSeat(v.moves[v.moves.length - 1].seat, st);
    else v.nextSeat = v.initialSeat;
    renderVariationState(st);
  }
  function saveVarBranch() {
    var g = S.game, v = app.var; if (!g || !v || !v.active) return;
    if (!v.moves.length) { toast('还没有走出变着，先走一步再保存'); return; }
    if (!g.variations) g.variations = [];
    var id = v.branchId || ('v' + Date.now() + Math.floor(Math.random() * 1000));
    var branch = { id: id, baseStep: v.baseStep, moves: JSON.parse(JSON.stringify(v.moves)), nextSeat: v.nextSeat, initialSeat: v.initialSeat, ended: v.ended, created: Date.now() };
    var idx = -1; for (var i = 0; i < g.variations.length; i++) if (g.variations[i].id === id) { idx = i; break; }
    if (idx >= 0) g.variations[idx] = branch; else g.variations.push(branch);
    v.branchId = id;
    persistCurrentGameMeta();
    toast('变着分支已保存（共 ' + g.variations.length + ' 条），可在「变着推演」中对比原谱');
  }
  function openVarModal() {
    var g = S.game; if (!g) return;
    var nextOrig = g.moves[S.k];
    $('varBaseInfo').innerHTML = '当前停在第 <b>' + S.k + '</b> 步' + (nextOrig ? ' · 原谱下一步：' + esc(friendlyMove(g, nextOrig)) : ' · 原谱已到末尾');
    $('varNewStep').textContent = S.k;
    var vs = g.variations || [];
    var host = $('varsList');
    if (!vs.length) host.innerHTML = '<div class="list-empty">还没有保存过变着分支。<br>点击上方「从第 ' + S.k + ' 步新建变着」，在棋盘上改走另一手试试。</div>';
    else {
      host.innerHTML = vs.map(function (b, bi) {
        var origLines = '';
        if (b.baseStep >= g.moves.length) origLines = '<div class="compare-line none">原谱已结束，没有后续走法</div>';
        else {
          for (var oi = 0; oi < 4 && b.baseStep + oi < g.moves.length; oi++) {
            var om = g.moves[b.baseStep + oi];
            origLines += '<div class="compare-line"><b>第 ' + (b.baseStep + oi + 1) + ' 步</b> · ' + esc(friendlyMove(g, om)) + '</div>';
          }
        }
        var brLines = '';
        b.moves.slice(0, 4).forEach(function (bm, mi) {
          brLines += '<div class="compare-line"><b>第 ' + (b.baseStep + mi + 1) + ' 步</b> · ' + esc(friendlyMove(g, bm)) + '</div>';
        });
        if (b.moves.length > 4) brLines += '<div class="compare-line none">…… 共 ' + b.moves.length + ' 手变着</div>';
        return '<div class="var-card"><div class="var-card-head"><span class="var-card-title">分支 ' + (bi + 1) + '</span>' +
          '<span class="var-card-meta">从第 ' + b.baseStep + ' 步起 · ' + b.moves.length + ' 手' + (b.ended ? ' · 已终局' : '') + '</span>' +
          '<span class="var-card-actions"><button class="var-mini-btn" data-var-orig="' + b.baseStep + '">棋盘看原谱</button><button class="var-mini-btn" data-var-view="' + bi + '">棋盘看变着</button><button class="var-mini-btn danger" data-var-del="' + bi + '">删除</button></span></div>' +
          '<div class="compare-grid"><div class="compare-col orig"><h4>原棋谱</h4>' + origLines + '</div><div class="compare-col branch"><h4>变着分支</h4>' + brLines + '</div></div></div>';
      }).join('');
    }
    openModal('varModal');
  }
  function handleBoardClickVar(e) {
    var v = app.var; if (!v || !v.active) return;
    if (e.target && e.target.closest && e.target.closest('.var-bar')) return;
    if (v.thinking) { toast('引擎思考中，请稍候…'); return; }
    if (v.autoRunning && v.nextSeat !== (S.rot % 4)) { toast('辅助推演进行中：轮到主视角（' + SEAT_NAME[S.rot % 4] + '）时再手动走棋'); return; }
    var inner = $('boardInner'), rect = inner.getBoundingClientRect(); if (!rect.width) return;
    var sc = rect.width / BW;
    var ux = (e.clientX - rect.left) / sc, uy = (e.clientY - rect.top) / sc;
    var p = rp(ux, uy, (4 - S.rot) % 4);
    var model = boardModel(), best = null, bestD = 1e9;
    model.nodes.forEach(function (nd) {
      var q = point(nd.r, nd.c); var d = (q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y);
      if (d < bestD) { bestD = d; best = nd; }
    });
    if (!best || bestD > 22 * 22) return;
    var st = computeVarState();
    if (v.ended) { toast('变着已终局，可以撤销或保存分支'); return; }
    var tid = st.grid[best.r * 17 + best.c], tp = tid !== undefined ? st.byId[tid] : null;
    if (v.selected) {
      if (applyVarMove(v.selected, { r: best.r, c: best.c })) { continueAutoAfterManual(); return; }
      if (tp && tp.seat === v.nextSeat) {
        v.selected = { r: best.r, c: best.c };
        v.legal = legalTargets(st, v.nextSeat, best.r, best.c);
        drawVarLayer(st);
        return;
      }
      toast('这一步走不到该位置，绿色/红色圆圈才是可走落点');
      return;
    }
    if (tp && tp.seat === v.nextSeat) {
      v.selected = { r: best.r, c: best.c };
      v.legal = legalTargets(st, v.nextSeat, best.r, best.c);
      if (!v.legal.length) toast('这个棋子当前没有可走的位置');
      drawVarLayer(st);
    } else if (v.autoRunning) toast('辅助推演等待主视角（' + SEAT_NAME[S.rot % 4] + '）手动走棋');
    else toast('请先选择' + SEAT_NAME[v.nextSeat] + '的己方棋子');
  }

  function rotateBy(delta) {
    if (!S.game) return;
    S.rot = (S.rot + delta + 4) % 4;
    buildSVG(S.rot);
    renderAll(false);
    if (app.var && app.var.active) syncVarHumanAfterRotate();
  }
  function rotateToSeat(seat) {
    if (!S.game || isNaN(seat)) return;
    if (S.rot === seat) { toast('当前已是' + SEAT_NAME[seat] + '视角'); return; }
    S.rot = seat;
    buildSVG(S.rot);
    renderAll(false);
    if (app.var && app.var.active) syncVarHumanAfterRotate();
    var pl = S.game.players && S.game.players[seat];
    toast('已旋转至 ' + SEAT_NAME[seat] + '视角' + (pl && pl.name ? '（' + pl.name + '）' : ''));
  }

  // ---------------- 伤亡棋子右键菜单 ----------------
  function deathStepOf(g, id) {
    if (!g._deathCache) g._deathCache = {};
    if (Object.prototype.hasOwnProperty.call(g._deathCache, id)) return g._deathCache[id];
    var ans = -1, total = g.moves.length;
    try {
      var st0 = J.computeState(g, 0), p0 = st0.byId[id];
      if (p0 && p0.dead) ans = 0;
      else {
        var lo = 1, hi = total;
        while (lo <= hi) {
          var mid = (lo + hi) >> 1, stm = J.computeState(g, mid), pm = stm.byId[id];
          if (pm && pm.dead) { ans = mid; hi = mid - 1; } else lo = mid + 1;
        }
      }
    } catch (_) { ans = -1; }
    g._deathCache[id] = ans;
    return ans;
  }
  function closeCtxMenu() { var m = $('ctxMenu'); if (m) m.classList.add('hidden'); app.ctx = null; }
  function openCasMenu(x, y, seat, id) {
    var g = S.game, menu = $('ctxMenu'); if (!g || !menu || !S.state) return;
    var p = S.state.byId[id]; if (!p) return;
    var ds = deathStepOf(g, id), man = g.manual.has(id), rev = !!g.reveal[seat];
    var rows = '';
    function item(act, ico, label, hint, cls, disabled) {
      return '<button type="button" class="ctx-item' + (cls ? ' ' + cls : '') + '" data-cact="' + act + '"' + (disabled ? ' disabled' : '') + '><span class="ctx-ico">' + ico + '</span><span class="ctx-label">' + label + '</span><span class="ctx-hint">' + (hint || '') + '</span></button>';
    }
    rows += item('manual', man ? '✓' : '○', man ? '取消人工标记' : '人工标记', '灰色划线', man ? 'on' : '');
    if (ds >= 0) {
      rows += item('death', '⌁', '跳到阵亡关键步', '第 ' + ds + ' 步');
      if (ds > 0) rows += item('before', '↩', '回看阵亡前一步', '第 ' + (ds - 1) + ' 步');
    } else rows += item('death', '⌁', '未找到阵亡步', '', '', true);
    rows += item('reveal', rev ? '◉' : '○', '切换' + SEAT_NAME[seat] + '明暗牌', rev ? '当前明牌' : '当前暗牌');
    rows += item('copy', '⧉', '复制棋子信息', '');
    var mvTxt = (ds > 0 && g.moves[ds - 1]) ? friendlyMove(g, g.moves[ds - 1]) : '';
    menu.innerHTML = '<div class="ctx-head"><span class="ctx-chip seat' + seat + '">' + CHAR[p.type] + '</span><div class="ctx-head-txt"><b>' + SEAT_NAME[seat] + ' · ' + UNI_NAME[p.type] + '</b><small>' + (ds >= 0 ? ('第 ' + ds + ' 步阵亡 · ') : '') + esc(p.how || '阵亡') + (man ? ' · 已人工标记' : '') + '</small></div></div>' +
      '<div class="ctx-items">' + rows + '</div>' +
      (mvTxt ? '<div class="ctx-foot" title="' + esc(mvTxt) + '">阵亡于：' + esc(mvTxt) + '</div>' : '');
    menu.classList.remove('hidden');
    menu.style.left = '0px'; menu.style.top = '0px';
    var mw = menu.offsetWidth || 218, mh = menu.offsetHeight || 230;
    menu.style.left = Math.max(8, Math.min(x, window.innerWidth - mw - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, window.innerHeight - mh - 8)) + 'px';
    app.ctx = { seat: seat, id: String(id) };
  }
  function copyText(txt) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).catch(function () { }); return; }
    } catch (_) { }
    try {
      var ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    } catch (_) { }
  }

  // ---------------- 切换棋谱（播放列表式弹层） ----------------
  function plRowHtml(e) {
    return '<div class="pl-row' + (e.active ? ' active' : '') + '" data-p-type="' + e.type + '" data-p-key="' + esc(e.key || '') + '" data-p-idx="' + (e.idx == null ? -1 : e.idx) + '">' +
      '<span class="pl-play">' + (e.active ? '▮▮' : '▶') + '</span>' +
      '<div class="pl-main"><div class="pl-title">' + esc(e.title) + '</div><div class="pl-sub">' + esc(e.sub) + '</div></div>' +
      (e.active ? '<span class="pl-now">当前</span>' : '<span class="pl-arrow">›</span>') + '</div>';
  }
  function renderPlaylist() {
    var host = $('playList'); if (!host) return;
    var q = (app.playlistQuery || '').trim().toLowerCase();
    function hit(txt) { return !q || String(txt || '').toLowerCase().indexOf(q) >= 0; }
    var html = '', n = 0;
    var sm = window.__SAMPLES__ || {}, srows = '';
    ['jgs', 'jqh'].forEach(function (k) {
      if (!sm[k]) return;
      var label = k === 'jqh' ? '示例 · 联众 JQH' : '示例 · QQ JGS';
      if (!hit(label + ' 示例 ' + k)) return;
      srows += plRowHtml({ type: 'sample', key: k, title: label, sub: '内置示例复盘 · 点击立即切换到这局', active: !!(S.game && S.game._sampleKey === k) });
      n++;
    });
    if (srows) html += '<div class="pl-section-title">内置示例</div>' + srows;
    if (S.games.length > 1) {
      var lrows = '';
      S.games.forEach(function (g, i) {
        if (g._sampleKey) return;
        var title = g._title || g.filename;
        if (!hit(title + ' ' + g.filename)) return;
        lrows += plRowHtml({ type: 'loaded', idx: i, key: '', title: title, sub: (g.formatLabel || (g.format === 'jqh' ? 'JQH' : 'JGS')) + ' · ' + g.moves.length + ' 步 · 本次会话已载入', active: g === S.game });
        n++;
      });
      if (lrows) html += '<div class="pl-section-title">本次已载入</div>' + lrows;
    }
    var all = Array.from(app.metas.values()).sort(function (a, b) {
      if (a.key === S.libraryKey) return -1; if (b.key === S.libraryKey) return 1;
      return (b.importedAt || 0) - (a.importedAt || 0);
    });
    var lrows2 = '', matched = 0, limit = q ? 200 : 300;
    for (var i = 0; i < all.length; i++) {
      var m = all[i];
      var hay = (m.title || '') + ' ' + (m.filename || '') + ' ' + (m.players || []).join(' ');
      if (!hit(hay)) continue;
      matched++;
      if (matched > limit) continue;
      var result = String(m.endText || '未终局'); if (result.length > 14) result = result.slice(0, 14) + '…';
      lrows2 += plRowHtml({ type: 'library', key: m.key, title: m.title || m.filename, sub: (m.formatLabel || (m.format === 'jqh' ? 'JQH' : 'JGS')) + ' · ' + (m.steps || 0) + ' 步 · ' + result + (m.date ? ' · ' + m.date : ''), active: m.key === S.libraryKey });
      n++;
    }
    if (lrows2) html += '<div class="pl-section-title">本地棋谱库 <span>' + matched + ' 局' + (matched > limit ? ' · 显示前 ' + limit + ' 局，可用搜索缩小范围' : '') + '</span></div>' + lrows2;
    if (!html) html = '<div class="list-empty">没有找到匹配的棋谱。<br>换个关键词，或点下方「打开棋谱库」查看全部。</div>';
    host.innerHTML = html;
    if ($('playCount')) $('playCount').textContent = n ? ('播放列表 · ' + n + ' 项') : '播放列表为空';
  }
  function openPlaylist() {
    app.playlistQuery = '';
    if ($('playSearch')) $('playSearch').value = '';
    renderPlaylist();
    openModal('playlistModal');
    setTimeout(function () { try { $('playSearch').focus(); } catch (_) { } }, 30);
  }

  function bindTools() {
    var closes = document.querySelectorAll('[data-close]');
    for (var i = 0; i < closes.length; i++) closes[i].addEventListener('click', function () { closeModal(this.getAttribute('data-close')); });
    var masks = document.querySelectorAll('.modal-mask');
    for (var j = 0; j < masks.length; j++) masks[j].addEventListener('click', function (e) { if (this.id === 'aboutModal') return; if (e.target === this) this.classList.add('hidden'); });

    // 标签
    $('tagCancel').onclick = function () { closeModal('tagModal'); };
    $('tagSave').onclick = saveTagModal;
    $('tagInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveTagModal(); } });
    $('tagQuick').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-tag]'); if (!b) return;
      var cur = parseTagInput($('tagInput').value), t = b.getAttribute('data-tag');
      if (cur.indexOf(t) < 0) cur.push(t);
      $('tagInput').value = cur.join(', '); renderTagQuick();
    });

    // 关键步 / 提示 / 变着按钮
    document.querySelectorAll('.km-btn').forEach(function (b) {
      b.addEventListener('click', function () { toggleKeymark(b.getAttribute('data-km')); });
    });
    $('btnKeyTurns').onclick = function () { openKeyTurnsModal('all'); };
    $('btnVar').onclick = function () {
      if (!S.game || (app.var && app.var.active)) return;
      startVariation(S.k, null);
    };
    if ($('btnVarLib')) $('btnVarLib').onclick = openVarModal;
    if ($('varEngineMove')) $('varEngineMove').onclick = runVarEngineMove;
    if ($('varAuto')) $('varAuto').onclick = runVarAuto;
    $('tagGameToggle').onclick = function () {
      if (S.libraryKey && app.metas.has(S.libraryKey)) openTagModal(S.libraryKey);
      else toast('当前棋谱尚未收入本地棋谱库，先导入棋谱库即可加标签');
    };
    $('ktTabs').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-ktab]'); if (!b) return;
      app.ktTab = b.getAttribute('data-ktab');
      updateKtTabs(); renderKeyTurnsList();
    });
    $('ktList').addEventListener('click', function (e) {
      var del = e.target.closest('[data-del]');
      if (del) {
        e.stopPropagation();
        var g = S.game, k = del.getAttribute('data-del'); if (!g) return;
        var before = snap(g); delete g.keymarks[k]; pushSnapshot(g, before);
        persistCurrentGameMeta(); renderRight(S.state); renderKeyTurnsList();
        toast('已删除第 ' + k + ' 步的人工标记');
        return;
      }
      var row = e.target.closest('[data-step]'); if (!row) return;
      var step = parseInt(row.getAttribute('data-step'), 10);
      closeModal('keyTurnsModal'); if (app.var && app.var.active) exitVariation(false, true); setStep(step, false);
    });

    // 变着弹层与工具条
    $('varNewBtn').onclick = function () { startVariation(S.k, null); };
    $('varsList').addEventListener('click', function (e) {
      var g = S.game; if (!g) return;
      var view = e.target.closest('[data-var-view]'), orig = e.target.closest('[data-var-orig]'), del = e.target.closest('[data-var-del]');
      if (view) {
        var b = (g.variations || [])[parseInt(view.getAttribute('data-var-view'), 10)];
        if (b) startVariation(b.baseStep, b);
      } else if (orig) {
        var bs = parseInt(orig.getAttribute('data-var-orig'), 10);
        closeModal('varModal'); exitVariation(false, true); setStep(bs, false);
      } else if (del) {
        var idx = parseInt(del.getAttribute('data-var-del'), 10);
        if (window.confirm('确定删除这条变着分支吗？')) {
          g.variations.splice(idx, 1); persistCurrentGameMeta(); openVarModal();
        }
      }
    });
    $('varUndo').onclick = undoVarMove;
    $('varSave').onclick = saveVarBranch;
    $('varCancel').onclick = function () { exitVariation(true); toast('已退出变着，回到原棋谱'); };
    $('board').addEventListener('click', handleBoardClickVar);

    // 统计
    $('statsPSearch').addEventListener('input', renderStatsPlayers);
    $('statsExport').onclick = statsExportCsv;

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var mid = anyModalOpen();
        if (mid) { closeModal(mid); e.preventDefault(); return; }
        if (app.var && app.var.active) { exitVariation(true); e.preventDefault(); }
      }
    });
  }

  // ---------------- 事件绑定 ----------------
  var lastLpMarkAt = 0, lpTimer = null, lpFired = false;

  function openRules() { $('rulesModal').classList.remove('hidden'); }
  function closeRules() { $('rulesModal').classList.add('hidden'); }
  var aboutOpenAt = 0;
  function openAbout() {
    var modal = $('aboutModal'); if (!modal) return;
    var verEl = $('aboutVersion');
    if (verEl && window.AndroidBridge && typeof window.AndroidBridge.getVersion === 'function') {
      try { var ver = window.AndroidBridge.getVersion(); if (ver) verEl.textContent = 'v' + ver; } catch (_) { }
    }
    aboutOpenAt = Date.now();
    modal.classList.remove('hidden');
  }
  function bindAbout() {
    var modal = $('aboutModal'), logo = $('brandLogo');
    if (!modal || !logo) return;
    // 长按打开时，手指抬起产生的合成点击会落在刚出现的遮罩上，需忽略这一下，避免“一松手就关掉”
    modal.addEventListener('click', function (e) { if (e.target === modal && Date.now() - aboutOpenAt > 400) closeModal('aboutModal'); });
    var holdTimer = null, lastType = 'mouse', openedByHold = false;
    function clearHold() { if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; } }
    logo.addEventListener('pointerdown', function (e) {
      lastType = e.pointerType || 'mouse';
      openedByHold = false;
      if (lastType === 'touch') {
        clearHold();
        holdTimer = setTimeout(function () { holdTimer = null; openedByHold = true; openAbout(); }, 500);
      }
    });
    logo.addEventListener('pointerup', clearHold);
    logo.addEventListener('pointercancel', clearHold);
    logo.addEventListener('pointerleave', clearHold);
    logo.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    logo.addEventListener('click', function (e) {
      if (lastType === 'touch') { if (openedByHold) { openedByHold = false; e.preventDefault(); } return; }
      openAbout();
    });
    logo.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAbout(); }
    });
  }

  function bind() {
    $('btnRevealAll').onclick = toggleRevealAll;
    $('rulesToggle').onclick = openRules;
    $('rulesClose').onclick = closeRules;
    $('rulesModal').addEventListener('click', function (e) { if (e.target === $('rulesModal')) closeRules(); });
    bindAbout();
    $('btnOpen').onclick = function () { $('fileInput').value = ''; $('fileInput').click(); };
    $('fileInput').onchange = function (e) { handleFiles(e.target.files); };
    $('btnSwitchGame').onclick = function () { openLibrary(); };
    function togglePanel(side) {
      var p = $(side === 'left' ? 'leftPanel' : 'rightPanel');
      setPanelCollapsed(side, !p.classList.contains('collapsed'), true);
    }
    $('leftCollapse').onclick = function () { togglePanel('left'); };
    $('rightCollapse').onclick = function () { togglePanel('right'); };
    if ($('leftExpand')) $('leftExpand').onclick = function (e) { e.stopPropagation(); setPanelCollapsed('left', false, true); };
    if ($('rightExpand')) $('rightExpand').onclick = function (e) { e.stopPropagation(); setPanelCollapsed('right', false, true); };
    $('leftRail').addEventListener('click', function () { if ($('leftPanel').classList.contains('collapsed')) setPanelCollapsed('left', false, true); });
    $('rightRail').addEventListener('click', function () { if ($('rightPanel').classList.contains('collapsed')) setPanelCollapsed('right', false, true); });
    $('histList').addEventListener('click', function (e) {
      var it = e.target.closest('.hist-item'); if (!it || !S.game) return;
      var stp = parseInt(it.getAttribute('data-step'), 10);
      if (isNaN(stp)) return;
      stopPlay(); setStep(stp, false);
    });

    $('rotateBtn').onclick = function () { rotateBy(1); };
    $('rotateCcwBtn').onclick = function () { rotateBy(-1); };

    var cardClickTimer = null;
    $('playerCards').addEventListener('click', function (e) {
      var card = e.target.closest('.pcard'); if (!card || !S.game) return;
      var seat = parseInt(card.getAttribute('data-seat'), 10), gNow = S.game;
      clearTimeout(cardClickTimer);
      cardClickTimer = setTimeout(function () {
        cardClickTimer = null;
        if (S.game !== gNow) return;
        gNow.reveal[seat] = !gNow.reveal[seat];
        renderBoard(S.state, false); renderLeft(S.state);
      }, 230);
    });
    $('playerCards').addEventListener('dblclick', function (e) {
      var card = e.target.closest('.pcard'); if (!card || !S.game) return;
      clearTimeout(cardClickTimer); cardClickTimer = null;
      var seat = parseInt(card.getAttribute('data-seat'), 10);
      rotateToSeat(seat);
    });

    $('piecesLayer').addEventListener('contextmenu', function (e) {
      var el = e.target.closest('.piece'); if (!el || !S.game) return;
      e.preventDefault();
      if (Date.now() - lastLpMarkAt < 850) return;
      lastLpMarkAt = Date.now();
      clearTimeout(lpTimer); lpTimer = null;
      toggleMark(el.dataset.id);
    });
    $('piecesLayer').addEventListener('pointerdown', function (e) {
      var el = e.target.closest('.piece'); if (!el || !S.game) return;
      lpFired = false;
      if (!(isCompact() || e.pointerType === 'touch')) return;
      clearTimeout(lpTimer);
      var id = el.dataset.id;
      lpTimer = setTimeout(function () {
        lpTimer = null;
        if (Date.now() - lastLpMarkAt < 850) return;
        lastLpMarkAt = Date.now(); lpFired = true;
        toggleMark(id);
        try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) { }
      }, 520);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (evn) {
      $('piecesLayer').addEventListener(evn, function () { clearTimeout(lpTimer); lpTimer = null; });
    });
    $('piecesLayer').addEventListener('pointermove', function (e) {
      if (lpTimer && e.pointerType === 'touch') {
        // 轻微移动不取消，移动过大由 pointerleave 处理
      }
    });
    $('piecesLayer').addEventListener('click', function (e) {
      if (lpFired) { lpFired = false; return; }
      if (app.var && app.var.active) return;
      var el = e.target.closest('.piece'); if (!el || !S.game) return;
      var p = S.state.byId[el.dataset.id]; if (!p) return;
      toast(SEAT_NAME[p.seat] + ' ' + (S.game.reveal[p.seat] ? UNI_NAME[p.type] : '暗牌') + (S.game.marks.has(el.dataset.id) ? ' · 已加记号' : ''));
    });

    var casLpTimer = null, casLpFired = false;
    function casSeatOf(tile) {
      var box = tile.closest('.cas-box'); if (!box) return -1;
      var disp = parseInt(String(box.id).replace('casBox', ''), 10);
      return isNaN(disp) ? -1 : ((disp + S.rot) % 4);
    }
    $('casLayer').addEventListener('contextmenu', function (e) {
      var tile = e.target.closest('.cas-tile'); if (!tile || !S.game) return;
      e.preventDefault();
      clearTimeout(casLpTimer); casLpTimer = null;
      openCasMenu(e.clientX, e.clientY, casSeatOf(tile), tile.dataset.id);
    });
    $('casLayer').addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch') return;
      var tile = e.target.closest('.cas-tile'); if (!tile || !S.game) return;
      casLpFired = false; clearTimeout(casLpTimer);
      var sx = e.clientX, sy = e.clientY;
      casLpTimer = setTimeout(function () {
        casLpTimer = null; casLpFired = true;
        openCasMenu(sx, sy, casSeatOf(tile), tile.dataset.id);
        try { if (navigator.vibrate) navigator.vibrate(14); } catch (_) { }
      }, 500);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (evn) {
      $('casLayer').addEventListener(evn, function () { clearTimeout(casLpTimer); casLpTimer = null; });
    });
    $('casLayer').addEventListener('click', function (e) {
      if (casLpFired) { casLpFired = false; return; }
      var tile = e.target.closest('.cas-tile'); if (!tile) return;
      closeCtxMenu();
      toggleManual(tile.dataset.id);
    });
    $('ctxMenu').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-cact]'); if (!b || b.disabled) return;
      var ctx = app.ctx, act = b.getAttribute('data-cact'); if (!ctx || !S.game) { closeCtxMenu(); return; }
      var g = S.game, id = ctx.id, seat = ctx.seat, ds = deathStepOf(g, id);
      var p = S.state && S.state.byId[id];
      closeCtxMenu();
      if (act === 'manual') {
        var was = g.manual.has(id); toggleManual(id);
        toast(was ? '已取消人工伤亡标记' : '已标记为人工伤亡');
      } else if (act === 'death' && ds >= 0) {
        if (app.var && app.var.active) exitVariation(false, true);
        setStep(ds, false); toast('已跳到第 ' + ds + ' 步（阵亡关键步）');
      } else if (act === 'before' && ds > 0) {
        if (app.var && app.var.active) exitVariation(false, true);
        setStep(ds - 1, false); toast('已回到阵亡前一步：第 ' + (ds - 1) + ' 步');
      } else if (act === 'reveal') {
        g.reveal[seat] = !g.reveal[seat]; renderBoard(S.state, false); renderLeft(S.state);
        toast(SEAT_NAME[seat] + (g.reveal[seat] ? ' 已翻为明牌' : ' 已改为暗牌'));
      } else if (act === 'copy') {
        var txt = (p ? (SEAT_NAME[seat] + ' ' + UNI_NAME[p.type]) : '') + (ds >= 0 ? (' · 第 ' + ds + ' 步阵亡') : '') + (p && p.how ? ('（' + p.how + '）') : '') + (S.game && S.game._title ? (' · ' + S.game._title) : '');
        copyText(txt); toast('已复制：' + txt);
      }
    });
    document.addEventListener('pointerdown', function (e) {
      if (!$('ctxMenu').classList.contains('hidden') && !e.target.closest('#ctxMenu')) closeCtxMenu();
    }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeCtxMenu(); });
    window.addEventListener('resize', closeCtxMenu);

    $('btnFirst').onclick = function () { stopPlay(); setStep(0, false); };
    $('btnPrev').onclick = function () { stopPlay(); setStep(S.k - 1, false); };
    $('btnNext').onclick = function () { stopPlay(); setStep(S.k + 1, true); };
    $('btnLast').onclick = function () { stopPlay(); setStep(S.game.moves.length, false); };
    $('btnPlay').onclick = togglePlay;
    $('rangeStep').oninput = function (e) { stopPlay(); setStep(parseInt(e.target.value, 10), false); };
    (function bindSpeedPicker() {
      var wrap = $('speedWrap'), btn = $('btnSpeed'), value = $('speedValue'), menu = $('speedMenu');
      if (!wrap || !btn || !value || !menu) return;
      var options = Array.prototype.slice.call(menu.querySelectorAll('.speed-option'));
      function setOpen(open) {
        wrap.classList.toggle('open', open);
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        menu.setAttribute('aria-hidden', open ? 'false' : 'true');
      }
      function setSpeed(sp, label) {
        if (!(sp > 0)) sp = 1;
        S.speedFactor = sp;
        S.speed = Math.max(60, Math.round(650 / sp));
        value.textContent = label || (sp + '×');
        options.forEach(function (opt) {
          var active = parseFloat(opt.dataset.value) === sp;
          opt.classList.toggle('active', active);
          opt.setAttribute('aria-selected', active ? 'true' : 'false');
        });
      }
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(!wrap.classList.contains('open'));
      });
      menu.addEventListener('click', function (e) {
        var opt = e.target.closest ? e.target.closest('.speed-option') : null;
        if (!opt) return;
        e.stopPropagation();
        setSpeed(parseFloat(opt.dataset.value, 10), opt.dataset.label);
        setOpen(false);
      });
      document.addEventListener('pointerdown', function (e) {
        if (wrap.classList.contains('open') && !wrap.contains(e.target)) setOpen(false);
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && wrap.classList.contains('open')) { e.stopPropagation(); setOpen(false); }
      });
      setSpeed(1, '1×');
    })();

    $('noteToggle').onclick = function () {
      S.noteOpen = !S.noteOpen;
      $('noteWrap').style.display = S.noteOpen ? '' : 'none';
      if (S.noteOpen) { $('annInput').focus(); noteFocus(); }
      else commitNote();
    };
    $('annInput').addEventListener('focus', noteFocus);
    $('annInput').addEventListener('input', noteInput);
    $('annInput').addEventListener('change', function () { commitNote(); renderRight(S.state); });
    $('annInput').addEventListener('blur', commitNote);
    $('btnUndoAnn').onclick = annUndo;
    $('btnRedoAnn').onclick = annRedo;

    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
      if (!$('rulesModal').classList.contains('hidden')) {
        if (e.key === 'Escape') { e.preventDefault(); closeRules(); }
        return;
      }
      if (anyModalOpen()) return;
      if (app.var && app.var.active) return;
      if (!$('library').classList.contains('hidden')) {
        if (e.key === 'Escape') { closeLibrary(); }
        return;
      }
      if (!S.game) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); stopPlay(); setStep(S.k + 1, true); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); stopPlay(); setStep(S.k - 1, false); }
      else if (e.key === 'Home') { e.preventDefault(); stopPlay(); setStep(0, false); }
      else if (e.key === 'End') { e.preventDefault(); stopPlay(); setStep(S.game.moves.length, false); }
      else if (e.key === ' ') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); $('rotateBtn').click(); }
      else if (e.key === 'v' || e.key === 'V') { e.preventDefault(); toggleRevealAll(); }
    });

    var mask = $('dropMask');
    document.addEventListener('dragenter', function (e) { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.types && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) mask.classList.add('show'); });
    document.addEventListener('dragover', function (e) { e.preventDefault(); });
    document.addEventListener('dragleave', function (e) { if (!e.relatedTarget) mask.classList.remove('show'); });
    document.addEventListener('drop', function (e) {
      e.preventDefault(); mask.classList.remove('show');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
    });

    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', function () { setTimeout(fit, 180); });

    bindLibrary();
    bindTools();
  }

  function bindLibrary() {
    if ($('btnLibrary')) $('btnLibrary').onclick = openLibrary;
    $('libClose').onclick = closeLibrary;
    if ($('library')) $('library').addEventListener('mousedown', function (e) { if (e.target === $('library')) closeLibrary(); });
    if ($('libViewToggle')) $('libViewToggle').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-view]'); if (!b) return;
      var v = b.getAttribute('data-view'); if (v === app.libViewMode) return;
      app.libViewMode = v;
      try { localStorage.setItem('junqi_lib_view', v); } catch (_) { }
      $('libList').scrollTop = 0;
      renderLibrary();
    });
    $('libImport').onclick = $('libEmptyImport').onclick = function () { $('fileInput').value = ''; $('fileInput').click(); };
    function schedFilterRender() {
      clearTimeout(app.libSearchTimer);
      app.libSearchTimer = setTimeout(function () {
        var l = $('libList'); if (l) l.scrollTop = 0;
        renderLibrary();
      }, 110);
    }
    $('libSearch').addEventListener('input', schedFilterRender);
    ['libFPlayer', 'libFTag'].forEach(function (id) { $(id).addEventListener('input', schedFilterRender); });
    ['libFSteps', 'libFEnd', 'libFWin', 'libFDateFrom', 'libFDateTo'].forEach(function (id) {
      $(id).addEventListener('change', function () { var l = $('libList'); if (l) l.scrollTop = 0; renderLibrary(); });
    });
    $('libFFav').onclick = function () {
      app.filtersFav = !app.filtersFav;
      $('libFFav').classList.toggle('on', app.filtersFav);
      $('libList').scrollTop = 0; renderLibrary();
    };
    $('libFReset').onclick = resetFilters;
    $('libStats').onclick = openStats;
    $('libSort').onchange = function () { $('libList').scrollTop = 0; renderLibrary(); };
    $('libList').addEventListener('scroll', function () {
      if (app.libView.scrollRaf) return;
      app.libView.scrollRaf = requestAnimationFrame(function () {
        app.libView.scrollRaf = 0;
        renderVisibleRows(false);
      });
    }, { passive: true });
    $('libList').addEventListener('click', function (e) {
      var row = e.target.closest('.lib-row, .lib-card'); if (!row) return;
      var key = row.dataset.key;
      var act = e.target.closest('[data-act]');
      if (act) {
        e.stopPropagation();
        var m = app.metas.get(key); if (!m) return;
        if (act.getAttribute('data-act') === 'fav') {
          saveMetaPatch(key, { fav: !m.fav }); renderLibrary();
          toast(m.fav ? '已加入收藏' : '已取消收藏');
        } else if (act.getAttribute('data-act') === 'tag') openTagModal(key);
        return;
      }
      openLibraryGame(key);
    });
    $('libClear').onclick = async function () {
      if (!app.metas.size) { toast('棋谱库已经是空的'); return; }
      if (!window.confirm('确定清空棋谱库中的全部 ' + app.metas.size + ' 局棋谱吗？此操作不可撤销。')) return;
      await idbClearAll();
      app.metas.clear(); app.blobs.clear(); app.openKey = null; imp.pendingSave = [];
      updateLibraryBadge(); renderLibrary();
      toast('棋谱库已清空');
    };
    // 安卓原生文件夹 / ZIP 导入入口
    if (window.AndroidBridge) {
      if (typeof window.AndroidBridge.importFolder === 'function') {
        var fb = $('libFolder');
        fb.style.display = '';
        fb.title = '选择手机里的文件夹，自动递归导入其中全部 .jqh / .jgs / .zip 棋谱';
        fb.onclick = function () { try { window.AndroidBridge.importFolder(); } catch (e) { toast('无法打开文件夹选择器'); } };
      }
      var fi = $('fileInput');
      if (fi) fi.setAttribute('accept', '.jqh,.jgs,.json,.zip,.JQH,.JGS,.JSON,.ZIP');
      if ($('btnOpen')) $('btnOpen').title = '选择 .jqh / .jgs / .json 棋谱，或直接选择 ZIP 压缩包自动解压导入（可多选）';
      if ($('libImport')) $('libImport').title = '选择棋谱文件或 ZIP 压缩包（可多选）';
      var emptyD = document.querySelector('.lib-empty-d');
      if (emptyD) emptyD.innerHTML = '点击「＋ 导入」选择 .jqh / .jgs / .json 棋谱或 ZIP 压缩包；<br>安卓版也可以点「导入文件夹」整包导入，ZIP 会自动解压识别。';
    }
  }

  // 本地棋谱库为空且未载入棋谱时的空状态
  function renderEmptyState() {
    S.game = null; S.state = null; S.k = 0; S.gi = -1;
    var layer = $('piecesLayer'); if (layer) layer.innerHTML = '';
    buildSVG(S.rot || 0);
    $('subTitle').textContent = '尚未载入棋谱 · 点击「切换棋谱」导入本地 .jqh / .jgs 文件';
    $('subTitle').title = '';
    $('phasePill').textContent = '未载入';
    $('recNow').textContent = '0'; $('recTotal').textContent = '0'; $('recState').textContent = '';
    var range = $('rangeStep'); range.max = 0; range.value = 0; range.disabled = true;
    var statusEl = $('statusLine'); statusEl.className = 'rp-status';
    statusEl.textContent = '本地棋谱库为空：请点击顶栏「切换棋谱」→「＋ 导入」，一次选择一局或多局棋谱。';
    $('rawBox').innerHTML = '—';
    $('manualLine').innerHTML = '';
    if ($('noteWrap')) $('noteWrap').style.display = 'none';
    if ($('noteBadge')) $('noteBadge').style.display = 'none';
    if ($('autoHintLine')) $('autoHintLine').style.display = 'none';
    ['btnPrev', 'btnNext', 'btnFirst', 'btnLast', 'btnPlay', 'btnUndoAnn', 'btnRedoAnn', 'btnVar', 'btnKeyTurns'].forEach(function (id) { var el = $(id); if (el) el.disabled = true; });
    var btns = document.querySelectorAll('.km-btn'); for (var i = 0; i < btns.length; i++) { btns[i].disabled = true; btns[i].classList.remove('active'); }
    if ($('keyTurnCount')) $('keyTurnCount').textContent = '0';
    $('bottomNow').textContent = '当前下方：' + SEAT_NAME[S.rot % 4];
    $('playerCards').innerHTML = '<div class="empty-left"><div class="empty-left-t">还没有载入棋谱</div><div class="empty-left-d">从本地选择 .jqh / .jgs 棋谱开始复盘</div><button id="emptyImport" class="empty-import-btn" type="button">＋ 导入本地棋谱</button></div>';
    if ($('emptyImport')) $('emptyImport').onclick = openLibrary;
    for (var disp = 0; disp < 4; disp++) {
      var box = $('casBox' + disp); if (!box) continue;
      var seat = (disp + S.rot) % 4;
      box.className = 'cas-box seat' + seat;
      box.style.left = OFFSET_X[disp] + 'px'; box.style.top = OFFSET_Y[disp] + 'px';
      box.style.width = BOX_W[disp] + 'px'; box.style.height = BOX_H[disp] + 'px';
      box.innerHTML = '<div class="cas-title">' + SEAT_NAME[seat] + '伤亡</div><div class="cas-empty">暂无伤亡</div>';
    }
    renderHistory();
    syncRevealBtn();
    refreshGameSelect();
  }

  // ---------------- 启动 ----------------
  // 供“下棋功能页”在终局后把导出的棋谱直接载入复盘页（不跳页，同一 HTML 内切换覆盖层）
  window.__fhReplayImport = function (g) {
    try {
      closeLibrary();
      addGame(g);
      var n = (g && g.moves) ? g.moves.length : 0;
      if (S.game && n > 0) setStep(n, false);
      refreshGameSelect();
      toast('已载入对局棋谱，共 ' + n + ' 手');
      return true;
    } catch (e) {
      console.error(e);
      toast('棋谱载入失败：' + (e && e.message ? e.message : e));
      return false;
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    initCasBoxes();
    initPanelState();
    try { if (localStorage.getItem('junqi_lib_view') === 'grid') app.libViewMode = 'grid'; } catch (_) { }
    bind();
    fit();
    (async function boot() {
      try { await idbLoadLibrary(); } catch (e) { }
      updateLibraryBadge();
      renderLibrary();
      buildSVG(0); buildPieces();
      if (app.metas.size > 0) {
        // 没有内置示例：启动时自动打开本地棋谱库中最近导入的一局
        var newest = null, newestAt = -1;
        app.metas.forEach(function (m, k) { var t = m.importedAt || 0; if (t > newestAt) { newestAt = t; newest = k; } });
        if (newest) { try { await openLibraryGame(newest); } catch (e) { console.error(e); } }
        if (!S.game) renderEmptyState();
      } else {
        renderEmptyState();
        openLibrary();
      }
      setTimeout(function () { ensureWorker(); }, 350);
    })();
  });
})();