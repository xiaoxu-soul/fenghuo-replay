/* 四国军棋复盘 · 界面与交互（单文件离线版，1200×730 固定舞台） */
(function () {
  'use strict';
  var J = window.JunqiEngine;
  var CHAR = J.UNI_CHAR, SEAT_NAME = J.SEAT_NAME, UNI_NAME = J.UNI_NAME;
  var $ = function (id) { return document.getElementById(id); };

  // 棋盘逻辑坐标系：675 × 624，中心 (327.5, 315)
  var BW = 675, BH = 624, CX = 327.5, CY = 315;
  var OFFSET_X = [429, 428, 51, 51];   // 按显示方位 disp 0下 / 1右 / 2上 / 3左 的伤亡表左上角
  var OFFSET_Y = [427, 56, 56, 432];
  var BOX_W = [176, 177, 177, 177];
  var BOX_H = [150, 142, 143, 145];

  var S = {
    games: [], gi: -1, game: null, k: 0, state: null,
    rot: 0, playing: false, timer: null, speed: 520,
    elMap: {}, uid: 0, noteOpen: false
  };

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
    var tints = [
      { x: 238.5, y: 27.5, w: 178, h: 202, fill: '#e9f4ee' },   // 上（绿）
      { x: 238.5, y: 400.5, w: 178, h: 202, fill: '#fcf0e5' },  // 下（橙）
      { x: 34.5, y: 230.5, w: 212, h: 169, fill: '#e9f0fa' },   // 左（蓝）
      { x: 408.5, y: 230.5, w: 212, h: 169, fill: '#f1eafb' }   // 右（紫）
    ];
    var s = '';
    s += '<g transform="rotate(' + (rot * 90) + ' ' + CX + ' ' + CY + ')">';
    tints.forEach(function (t) {
      s += '<rect x="' + t.x + '" y="' + t.y + '" width="' + t.w + '" height="' + t.h + '" rx="10" fill="' + t.fill + '"/>';
    });

    // 每家本地 6行×5列：cell(lr,lc) → canonical
    var thin = new Map(), thick = new Map();
    function ek(a, b) { var k1 = a[0] * 17 + a[1], k2 = b[0] * 17 + b[1]; return k1 < k2 ? k1 + '-' + k2 : k2 + '-' + k1; }
    function add(map, a, b) { map.set(ek(a, b), [a, b]); }
    var campKeys = new Set();
    var seatCells = [], seatCamps = [];
    for (var st = 0; st < 4; st++) {
      var cl = J.CELLS[st];
      var cell = function (r, c) { return cl[r * 5 + c]; };
      seatCells.push(cell);
      var cs = new Set();
      J.CAMPS.forEach(function (rc) {
        var a = cell(rc[0], rc[1]);
        var key = a[0] * 17 + a[1];
        cs.add(key); campKeys.add(key);
      });
      seatCamps.push(cs);
    }
    for (var sd = 0; sd < 4; sd++) {
      var cell2 = seatCells[sd], cs2 = seatCamps[sd];
      for (var lr = 0; lr < 6; lr++) for (var lc = 0; lc < 5; lc++) {
        var a = cell2(lr, lc);
        if (lc < 4) { var b = cell2(lr, lc + 1); if (!cs2.has(a[0] * 17 + a[1]) && !cs2.has(b[0] * 17 + b[1])) add(thin, a, b); }
        if (lr < 5) { var b2 = cell2(lr + 1, lc); if (!cs2.has(a[0] * 17 + a[1]) && !cs2.has(b2[0] * 17 + b2[1])) add(thin, a, b2); }
      }
      // 穿过行营的斜线
      J.CAMPS.forEach(function (rc) {
        var ca = cell2(rc[0], rc[1]);
        [-1, 1].forEach(function (dr) { [-1, 1].forEach(function (dc) {
          var nr = rc[0] + dr, nc = rc[1] + dc;
          if (nr >= 0 && nr < 6 && nc >= 0 && nc < 5) add(thin, ca, cell2(nr, nc));
        }); });
      });
      // 铁路：前沿一整行 + 两侧边线
      for (var q = 0; q < 4; q++) add(thick, cell2(0, q), cell2(0, q + 1));
      for (var q2 = 0; q2 < 5; q2++) { add(thick, cell2(q2, 0), cell2(q2 + 1, 0)); add(thick, cell2(q2, 4), cell2(q2 + 1, 4)); }
    }

    function seg(a, b) { var p = rp(point(a[0], a[1]).x, point(a[0], a[1]).y, 0); var q = rp(point(b[0], b[1]).x, point(b[0], b[1]).y, 0); return 'x1="' + f1(p.x) + '" y1="' + f1(p.y) + '" x2="' + f1(q.x) + '" y2="' + f1(q.y) + '"'; }
    s += '<g stroke="#c7cdd2" stroke-width="1.15" fill="none" stroke-linecap="round">';
    thin.forEach(function (e) { s += '<line ' + seg(e[0], e[1]) + '/>'; });
    s += '</g>';

    // 铁路：四家粗线 + 中央田字格 + 四个圆角弧
    s += '<g stroke="#494d50" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round">';
    thick.forEach(function (e) { s += '<line ' + seg(e[0], e[1]) + '/>'; });
    var vxs = [260, 327.5, 395], hys = [247, 315, 383];
    vxs.forEach(function (x) { s += '<line x1="' + x + '" y1="213" x2="' + x + '" y2="417"/>'; });
    hys.forEach(function (y) { s += '<line x1="225" y1="' + y + '" x2="430" y2="' + y + '"/>'; });
    s += '<path d="M 260 213 A 34 34 0 0 0 226 247"/>';
    s += '<path d="M 395 213 A 34 34 0 0 1 429 247"/>';
    s += '<path d="M 226 383 A 34 34 0 0 0 260 417"/>';
    s += '<path d="M 429 383 A 34 34 0 0 1 395 417"/>';
    s += '</g>';

    // 行营：白圆圈
    s += '<g fill="#ffffff" stroke="#a9b0b6" stroke-width="1.3">';
    for (var s2 = 0; s2 < 4; s2++) {
      J.CAMPS.forEach(function (rc) {
        var c2 = J.CELLS[s2][rc[0] * 5 + rc[1]];
        var p2 = point(c2[0], c2[1]);
        s += '<circle cx="' + f1(p2.x) + '" cy="' + f1(p2.y) + '" r="7.2"/>';
      });
    }
    s += '</g>';

    // 中央 9 个交点小白圆
    s += '<g fill="#ffffff" stroke="#343a3f" stroke-width="1.4">';
    vxs.forEach(function (x) { hys.forEach(function (y) { s += '<circle cx="' + x + '" cy="' + y + '" r="4.8"/>'; }); });
    s += '</g>';
    s += '</g>';
    $('boardSvg').innerHTML = s;
  }

  // ---------------- 加载 / 切换 ----------------
  function prepareGame(g) {
    g.uid = ++S.uid;
    g.reveal = [true, false, false, false];   // 默认下方（橙方）明牌
    g.annots = {}; g.marks = new Set(); g.manual = new Set();
    g.undoStack = []; g.redoStack = [];
    return g;
  }
  function refreshGameSelect() {
    var sel = $('selGame');
    sel.innerHTML = '';
    S.games.forEach(function (x, i) {
      var o = document.createElement('option');
      o.value = i;
      o.textContent = (i + 1) + '. ' + x.filename + '（' + x.formatLabel + ' · ' + x.moves.length + '步）';
      sel.appendChild(o);
    });
    sel.style.display = S.games.length > 1 ? '' : 'none';
  }
  function addGame(g) {
    prepareGame(g); S.games.push(g); refreshGameSelect(); selectGame(S.games.length - 1);
  }
  function selectGame(idx) {
    stopPlay();
    S.gi = idx; S.game = S.games[idx]; S.k = 0; S.rot = 0; S.state = null; S.noteOpen = false;
    $('selGame').value = idx;
    buildPieces();
    buildSVG(0);
    renderAll(false);
  }
  function b64ToBytes(b64) {
    var bin = atob(b64), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function toast(msg) {
    var el = document.createElement('div'); el.className = 'toast'; el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 3600);
  }
  function loadBytes(bytes, name) {
    var g = J.parseAuto(bytes, name);
    addGame(g);
  }
  function handleFiles(list) {
    var all = Array.prototype.slice.call(list);
    var files = all.filter(function (f) { return /\.(jqh|jgs)$/i.test(f.name); });
    if (!files.length) { toast('请选择 .jqh（联众）或 .jgs（QQ）格式的复盘文件'); return; }
    files.forEach(function (f) {
      var reader = new FileReader();
      reader.onload = function () {
        try { loadBytes(new Uint8Array(reader.result), f.name); }
        catch (e) { toast('无法载入「' + f.name + '」：' + e.message); }
      };
      reader.onerror = function () { toast('读取失败：' + f.name); };
      reader.readAsArrayBuffer(f);
    });
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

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
    refresh(J.computeState(S.game, S.k), !!animate);
  }

  function renderBoard(st, animate) {
    var g = S.game; if (!g) return;
    var layer = $('piecesLayer');
    var allow = !!animate && $('chkAnim').checked;
    if (!allow) layer.classList.add('noanim');
    var lastMove = (st.last && S.k > 0) ? st.last.move : null;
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
      el.textContent = (alive && rev) ? UNI_NAME[p.type] : '';
      el.classList.toggle('revealed', alive && rev);
      el.classList.toggle('marked', g.marks.has(String(p.id)));
      el.classList.toggle('lastmove', alive && destId !== undefined && destId === p.id);
      el.title = alive ? (SEAT_NAME[p.seat] + ' ' + (rev ? UNI_NAME[p.type] : '暗牌') + ' · 右键添加/取消记号') : '';
    });
    if (!allow) {
      void layer.offsetWidth;
      layer.classList.remove('noanim');
    }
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
          var tip = SEAT_NAME[seat] + ' ' + UNI_NAME[c.type] + ' · ' + (c.how || '阵亡') + (man ? ' · 人工标记' : ' · 点击切换人工标记');
          html += '<div class="cas-tile' + (gray ? ' gray' : '') + '" data-id="' + id + '" title="' + esc(tip) + '">' + CHAR[c.type] + '</div>';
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
    var nextSeat = S.k < g.moves.length ? g.moves[S.k].seat : -1;
    var atEnd = S.k >= g.moves.length;
    var html = '';
    for (var pos = 0; pos < 4; pos++) {
      var seat = (pos + S.rot) % 4;
      var pl = g.players[seat] || { name: '玩家' + seat };
      var rev = !!g.reveal[seat];
      var stat = st.status[seat];
      var tail = (nextSeat === seat) ? '下一行动方' : (STATUS_TEXT[stat] || stat);
      var seatNo = (4 - pos) % 4;
      var win = atEnd && g.end && g.end.winners && g.end.winners.indexOf(seat) >= 0;
      html += '<div class="pcard" data-seat="' + seat + '" title="双击切换明牌 / 暗牌">' +
        '<div class="pname">' + SEAT_NAME[seat] + '·' + J.SEAT_POS[pos] + '<span class="win-tag" style="display:' + (win ? '' : 'none') + '">胜</span></div>' +
        '<div class="pnick">' + esc(pl.name || '（空位）') + '</div>' +
        '<div class="pmeta">座位 ' + seatNo + ' · ' + (rev ? '明牌' : '暗牌') + ' · ' + tail + '</div>' +
        '</div>';
    }
    $('playerCards').innerHTML = html;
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
  function snap(g) { return JSON.stringify({ annots: g.annots, marks: Array.from(g.marks), manual: Array.from(g.manual) }); }
  function applySnap(g, s) { var o = JSON.parse(s); g.annots = o.annots || {}; g.marks = new Set(o.marks || []); g.manual = new Set(o.manual || []); }
  function pushSnapshot(g, before) { g.undoStack.push(before); if (g.undoStack.length > 300) g.undoStack.shift(); g.redoStack = []; }

  function renderRight(st) {
    var g = S.game; if (!g) return;
    var total = g.moves.length;
    $('brandPrefix').textContent = g.format === 'jqh' ? '联众' : 'QQ';
    $('recNow').textContent = S.k; $('recTotal').textContent = total;
    $('recState').textContent = S.k === 0 ? ' · 初始状态' : (S.k >= total ? ' · 终局' : ' · 行棋中');
    $('subTitle').textContent = g.filename + ' · ' + g.extraLine + ' · ' + g.recordTotal + ' 条记录';
    $('phasePill').textContent = S.k === 0 ? '初始布局' : (S.k >= total ? '已终局' : ('第 ' + S.k + ' 步'));

    var range = $('rangeStep'); range.max = total; range.value = S.k;

    var statusEl = $('statusLine');
    if (S.k === 0) {
      statusEl.className = 'rp-status';
      statusEl.textContent = '已载入复盘“' + g.filename + '”，当前为初始布局。';
    } else {
      var m = g.moves[S.k - 1];
      statusEl.className = 'rp-status';
      if (S.k >= total && g.warnings && g.warnings.length) statusEl.innerHTML = '<span class="warn">' + esc(J.endText(g)) + '（⚠ ' + esc(g.warnings[0]) + '）</span>';
      else statusEl.textContent = '第 ' + S.k + ' 步 · ' + J.describeMove(g, m);
    }
    // 原始记录
    var lines = [];
    if (S.k > 0) {
      var mv = g.moves[S.k - 1];
      lines.push('<span class="' + (mv.code === 0 ? 'quiet' : 'battle') + '">#' + mv.rec + '　' + esc(J.describeMove(g, mv)) + '</span>');
    }
    ((g.posts && g.posts[S.k]) || []).forEach(function (ev) {
      lines.push('<span class="ev">#' + ev.rec + '　' + esc(evText(ev)) + '</span>');
    });
    $('rawBox').innerHTML = lines.length ? lines.join('\n') : '—';

    // 帮助文字按格式替换 JGS/JQH
    var fmt = g.format === 'jqh' ? 'JQH' : 'JGS';
    $('helpText').textContent = '单击“下一步”或按 → 播放起点到终点的行棋动画；上一步、首末步和拖动时间轴会即时跳转。' + fmt + ' 只提供棋步两端，动画不代表文件未记录的中间铁路路线。战斗结果以文件记录为准。右键暗牌棋子添加记号；单击各阵营伤亡表记录人工伤亡。';

    // 人工伤亡说明行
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

    // 备注（本步标注）
    var key = String(S.k);
    var ann = g.annots[key] || '';
    if ($('annInput').value !== ann) $('annInput').value = ann;
    $('noteBadge').style.display = ann ? '' : 'none';
    $('noteWrap').style.display = S.noteOpen ? '' : 'none';

    // 按钮状态
    $('btnUndoAnn').disabled = !g.undoStack.length;
    $('btnRedoAnn').disabled = !g.redoStack.length;
    $('btnFirst').disabled = $('btnPrev').disabled = S.k === 0;
    $('btnNext').disabled = $('btnLast').disabled = S.k >= total;
    $('btnPlay').disabled = total === 0;
  }

  // ---------------- 步进 / 播放 ----------------
  function setStep(k, animate) {
    var g = S.game; if (!g) return;
    k = Math.max(0, Math.min(k, g.moves.length));
    var prev = S.k; S.k = k;
    var st = J.computeState(g, k);
    refresh(st, !!animate && Math.abs(k - prev) === 1);
  }
  function stopPlay() {
    if (S.timer) { clearTimeout(S.timer); S.timer = null; }
    S.playing = false;
    var b = $('btnPlay'); if (b) { b.textContent = '▶'; b.title = '播放 / 暂停（空格）'; }
  }
  function startPlay() {
    var g = S.game; if (!g || !g.moves.length) return;
    if (S.k >= g.moves.length) setStep(0, false);
    S.playing = true; $('btnPlay').textContent = '⏸'; $('btnPlay').title = '暂停（空格）';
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

  // ---------------- 标注：记号 / 人工伤亡 / 备注 ----------------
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

  // ---------------- 尺寸自适应 ----------------
  function fit() {
    var s = Math.min(window.innerWidth / 1200, window.innerHeight / 730);
    if (!isFinite(s) || s <= 0) s = 1;
    $('stage').style.transform = 'scale(' + s + ')';
  }

  // ---------------- 事件绑定 ----------------
  function bind() {
    $('btnOpen').onclick = function () { $('fileInput').value = ''; $('fileInput').click(); };
    $('fileInput').onchange = function (e) { handleFiles(e.target.files); };
    $('selGame').onchange = function (e) { selectGame(parseInt(e.target.value, 10)); };
    $('selSample').onchange = function (e) {
      var v = e.target.value; e.target.value = '';
      if (!v) return;
      try {
        var s = window.__SAMPLES__ && window.__SAMPLES__[v];
        if (!s) return toast('内置示例缺失');
        loadBytes(b64ToBytes(s.b64), s.name);
      } catch (err) { toast('示例载入失败：' + err.message); }
    };

    $('rotateBtn').onclick = function () {
      S.rot = (S.rot + 1) % 4;
      buildSVG(S.rot);
      renderAll(false);
    };

    $('playerCards').addEventListener('dblclick', function (e) {
      var card = e.target.closest('.pcard'); if (!card || !S.game) return;
      var seat = parseInt(card.getAttribute('data-seat'), 10);
      S.game.reveal[seat] = !S.game.reveal[seat];
      renderBoard(S.state, false); renderLeft(S.state);
    });

    $('piecesLayer').addEventListener('contextmenu', function (e) {
      var el = e.target.closest('.piece'); if (!el || !S.game) return;
      e.preventDefault();
      toggleMark(el.dataset.id);
    });
    $('piecesLayer').addEventListener('click', function (e) {
      var el = e.target.closest('.piece'); if (!el || !S.game) return;
      var p = S.state.byId[el.dataset.id]; if (!p) return;
      toast(SEAT_NAME[p.seat] + ' ' + (S.game.reveal[p.seat] ? UNI_NAME[p.type] : '暗牌') + (S.game.marks.has(el.dataset.id) ? ' · 已加记号' : ''));
    });

    $('casLayer').addEventListener('click', function (e) {
      var tile = e.target.closest('.cas-tile'); if (!tile) return;
      toggleManual(tile.dataset.id);
    });

    $('btnFirst').onclick = function () { stopPlay(); setStep(0, false); };
    $('btnPrev').onclick = function () { stopPlay(); setStep(S.k - 1, false); };
    $('btnNext').onclick = function () { stopPlay(); setStep(S.k + 1, true); };
    $('btnLast').onclick = function () { stopPlay(); setStep(S.game.moves.length, false); };
    $('btnPlay').onclick = togglePlay;
    $('rangeStep').oninput = function (e) { stopPlay(); setStep(parseInt(e.target.value, 10), false); };
    $('selSpeed').onchange = function (e) { S.speed = parseInt(e.target.value, 10); };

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
      if (!S.game) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); stopPlay(); setStep(S.k + 1, true); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); stopPlay(); setStep(S.k - 1, false); }
      else if (e.key === 'Home') { e.preventDefault(); stopPlay(); setStep(0, false); }
      else if (e.key === 'End') { e.preventDefault(); stopPlay(); setStep(S.game.moves.length, false); }
      else if (e.key === ' ') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); $('rotateBtn').click(); }
    });

    // 拖拽载入
    var mask = $('dropMask');
    document.addEventListener('dragenter', function (e) { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.types && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) mask.classList.add('show'); });
    document.addEventListener('dragover', function (e) { e.preventDefault(); });
    document.addEventListener('dragleave', function (e) { if (!e.relatedTarget) mask.classList.remove('show'); });
    document.addEventListener('drop', function (e) {
      e.preventDefault(); mask.classList.remove('show');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
    });

    window.addEventListener('resize', fit);
  }

  // ---------------- 启动 ----------------
  document.addEventListener('DOMContentLoaded', function () {
    initCasBoxes();
    bind();
    fit();
    var sm = window.__SAMPLES__;
    if (sm && sm.jgs) {
      try { loadBytes(b64ToBytes(sm.jgs.b64), sm.jgs.name); } catch (e) { console.error(e); }
    }
  });
})();

