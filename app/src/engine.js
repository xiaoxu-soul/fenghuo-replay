/* 四国军棋复盘 · 解码与回放引擎（纯 JS，无依赖，浏览器 / Node 通用）
 * 支持：联众 .jqh、QQ .jgs
 * 坐标：17×17 交叉点，行 0=上→16=下，列 0=左→16=右；四家子区：
 *   底(seat0) 行11-16 列6-10；右(seat1) 行6-10 列11-16；上(seat2) 行0-5 列6-10；左(seat3) 行6-10 列0-5
 * seat（界面方位）：0=下(橙) 1=右(紫) 2=上(绿) 3=左(蓝)
 * 统一兵种码：1司令 2军长 3师长 4旅长 5团长 6营长 7连长 8排长 9工兵 10炸弹 11地雷 12军旗
 */
(function (root) {
  'use strict';

  var UNI_NAME = { 1: '司令', 2: '军长', 3: '师长', 4: '旅长', 5: '团长', 6: '营长', 7: '连长', 8: '排长', 9: '工兵', 10: '炸弹', 11: '地雷', 12: '军旗' };
  var UNI_CHAR = { 1: '令', 2: '军', 3: '师', 4: '旅', 5: '团', 6: '营', 7: '连', 8: '排', 9: '兵', 10: '炸', 11: '雷', 12: '旗' };
  var SEAT_NAME = ['橙方', '紫方', '绿方', '蓝方'];
  var SEAT_POS = ['下方', '右方', '上方', '左方'];
  var SEAT_COLOR = ['#e8853a', '#8a5fc4', '#3ea268', '#3b78c9'];
  var RES_NAME = ['走', '吃', '被吃', '同归于尽', '工兵排雷', '攻雷阵亡', '扛旗'];
  var JQH_T2U = { 10: 1, 1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 7, 7: 8, 8: 9, 12: 10, 11: 11, 9: 12 };
  var QQ_T2U = { 5: 1, 6: 2, 7: 3, 8: 4, 9: 5, 10: 6, 11: 7, 12: 8, 13: 9, 4: 10, 3: 11, 2: 12 };
  // 统一兵种码下的战斗力：司令 9 > 军长 8 > … > 工兵 0（炸弹/地雷/军旗另行判定）
  var JQH_POWER = { 1: 9, 2: 8, 3: 7, 4: 6, 5: 5, 6: 4, 7: 3, 8: 2, 9: 0, 10: 9 };

  // ---------------- 工具 ----------------
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function i32(b, o) { return b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24); }
  var GBK = null;
  function decodeGBK(bytes) {
    // 截到第一个 0
    var n = bytes.length;
    for (var i = 0; i < bytes.length; i++) { if (bytes[i] === 0) { n = i; break; } }
    var sub = bytes.subarray(0, n);
    try {
      if (!GBK) GBK = new TextDecoder('gbk');
      return GBK.decode(sub).trim();
    } catch (e) {
      var s = '';
      for (var j = 0; j < sub.length; j++) s += String.fromCharCode(sub[j]);
      return s.trim();
    }
  }
  // 格点坐标旋转：T(r,c) = (c, 16-r)，即 底(seat0) → 左(seat3) 方向；用于 jgs 布阵摆放 & 界面旋转
  function rot(r, c, k) { k = ((k % 4) + 4) % 4; for (var i = 0; i < k; i++) { var t = r; r = c; c = 16 - t; } return [r, c]; }
  // 每家 30 格 布局下标 i(0..29，6行×5列行优先) → 全局 (r,c)。与 jgs_full.py 的 CELLS 完全一致
  function buildCells(seat) {
    var k = (4 - seat) % 4, out = [];
    for (var i = 0; i < 30; i++) {
      var ir = Math.floor(i / 5), ic = i % 5;
      var p = rot(ir + 11, 10 - ic, k);
      out.push([p[0], p[1]]);
    }
    return out;
  }
  var CELLS = [buildCells(0), buildCells(1), buildCells(2), buildCells(3)];
  // 每家在本地 6行×5列 方阵里的 5 个行营（r,c 局部）
  var CAMPS = [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]];

  // ---------------- 联众 .jqh ----------------
  function parseJQH(bytes, filename) {
    var raw = bytes;
    if (raw.length < 5368) {
      // 也允许稍短文件（只要够到布阵头），但少于 4212 无法读布阵
      if (raw.length < 4212 + 1156) { /* 继续尝试 */ }
    }
    var magic = String.fromCharCode(raw[0], raw[1]);
    if (magic !== 'GL') throw new Error('不是联众 .jqh 文件（文件头不是 GL）');
    // 解密
    var d = new Uint8Array(raw.length);
    d[0] = raw[0];
    for (var j = 1; j <= 100 && j < raw.length; j++) d[j] = raw[j];
    for (var j2 = 101; j2 < raw.length; j2++) d[j2] = ((raw[j2] ^ 0x13) - raw[j2 - 1]) & 0xFF;

    function cstr(off, len, enc) {
      var sub = d.subarray(off, Math.min(off + len, d.length));
      var n = sub.length; for (var i = 0; i < sub.length; i++) { if (sub[i] === 0) { n = i; break; } }
      sub = sub.subarray(0, n);
      if (enc === 'gbk') return decodeGBK(sub);
      var s = ''; for (var k = 0; k < sub.length; k++) s += String.fromCharCode(sub[k]);
      return s.trim();
    }
    var date = cstr(8, 26, 'ascii');
    var note = cstr(36, 64, 'gbk');
    var namesByJqhColor = [];
    for (var ni = 0; ni < 4; ni++) namesByJqhColor.push(decodeGBK(d.subarray(100 + 20 * ni, 100 + 20 * ni + 20)));
    var hdr = [];
    for (var hi = 0; hi < 6; hi++) hdr.push(u32(d, 180 + 4 * hi));
    var step = u32(d, 0xC8);
    var rawMoves = [];
    for (var mi = 0; mi < step; mi++) {
      var off = 0xCC + 4 * mi;
      if (off + 4 > d.length) break;
      rawMoves.push([d[off], d[off + 1], d[off + 2], d[off + 3]]);
    }
    // jqh 颜色(0下1左2上3右) → seat(0下1右2上3左)
    function c2s(c) { return c === 0 ? 0 : 4 - c; }
    var cur = new Int16Array(289); // 值 = jqhColor*16 + uniType
    var boardTop = 0x1074;
    for (var y = 0; y < 17; y++) {
      for (var x = 0; x < 17; x++) {
        var off2 = boardTop + 4 * (y * 17 + x);
        if (off2 + 4 > d.length) continue;
        var v = i32(d, off2);
        if (v) {
          var c = Math.floor(v / 100), t = v % 100;
          var uni = JQH_T2U[t];
          if (uni !== undefined) cur[y * 17 + x] = c * 16 + uni;
        }
      }
    }
    var movable = [0, 0, 0, 0];
    for (var q = 0; q < 289; q++) {
      var vv = cur[q];
      if (vv) { var cc = Math.floor(vv / 16), tt = vv % 16; if (tt !== 11 && tt !== 12) movable[cc]++; }
    }
    var init = [];
    for (var y2 = 0; y2 < 17; y2++) for (var x2 = 0; x2 < 17; x2++) {
      var v2 = cur[y2 * 17 + x2];
      if (v2) { var c2 = Math.floor(v2 / 16), t2 = v2 % 16; init.push({ id: init.length, seat: c2s(c2), type: t2, r: y2, c: x2 }); }
    }

    var moves = [], posts = [[]], events = [], warnings = [];
    var order = null, ptr = 0, endInfo = { kind: 'end' }, stopped = false;
    for (var i = 0; i < rawMoves.length && !stopped; i++) {
      var rec = rawMoves[i];
      if (rec[0] >= 254) {
        if (order) {
          var colq = order[ptr];
          if (rec[0] === 255) {
            events.push([i, 255, colq]);
            posts[moves.length].push({ typ: 'skip', seat: c2s(colq), rec: i });
            ptr = (ptr + 1) % order.length;
          } else {
            events.push([i, 254, colq]);
            posts[moves.length].push({ typ: 'quit', seat: c2s(colq), rec: i });
            order.splice(ptr, 1);
            if (order.length) ptr %= order.length;
          }
        }
        continue;
      }
      var fx = rec[0], fy = rec[1], tx = rec[2], ty = rec[3];
      if (fx > 16 || fy > 16 || tx > 16 || ty > 16) { warnings.push('第' + i + '条坐标越界'); stopped = true; break; }
      var vv2 = cur[fy * 17 + fx];
      if (vv2 === 0) { warnings.push('第' + i + '条起点无子，已停止'); endInfo = { kind: 'partial', reason: '起点无子', at: i }; stopped = true; break; }
      var col = Math.floor(vv2 / 16), t = vv2 % 16;
      if (order === null) { order = [col, (col + 1) % 4, (col + 2) % 4, (col + 3) % 4]; ptr = 0; }
      var guard = 0;
      while (order.length && movable[order[ptr]] === 0) { ptr = (ptr + 1) % order.length; guard++; if (guard > 8) break; }
      if (col !== order[ptr]) { warnings.push('第' + i + '条行动方与轮转不符，已停止'); endInfo = { kind: 'partial', reason: '轮转不符', at: i }; stopped = true; break; }
      var dval = cur[ty * 17 + tx];
      var code = 0, def = null;
      if (dval) {
        var dc = Math.floor(dval / 16), dt = dval % 16;
        if (dc === col) { warnings.push('第' + i + '条吃己方棋子，已停止'); endInfo = { kind: 'partial', reason: '吃己方棋子', at: i }; stopped = true; break; }
        def = { seat: c2s(dc), type: dt };
        if (dt === 12) { // 扛旗
          cur[ty * 17 + tx] = vv2; cur[fy * 17 + fx] = 0; code = 6;
          moves.push({ rec: i, seat: c2s(col), type: t, fy: fy, fx: fx, ty: ty, tx: tx, code: 6, def: def });
          posts.push([]);
          var ws = c2s(col);
          endInfo = { kind: 'flag', flagSeat: c2s(dc), winnerSeat: ws, winners: [ws, (ws + 2) % 4].sort() };
          events.push([i, 0, col]);
          stopped = true; break;
        } else if (t === 10 || dt === 10) { // 炸弹
          cur[ty * 17 + tx] = 0; cur[fy * 17 + fx] = 0; movable[col] -= 1;
          if (dt !== 11 && dt !== 12) movable[dc] -= 1;
          code = 3;
        } else if (dt === 11) { // 地雷
          if (t === 9) { cur[ty * 17 + tx] = vv2; cur[fy * 17 + fx] = 0; code = 4; }
          else { cur[fy * 17 + fx] = 0; movable[col] -= 1; code = 5; }
        } else {
          var pa = JQH_POWER[t], pd = JQH_POWER[dt];
          if (pa > pd) { cur[ty * 17 + tx] = vv2; cur[fy * 17 + fx] = 0; movable[dc] -= 1; code = 1; }
          else if (pa < pd) { cur[fy * 17 + fx] = 0; movable[col] -= 1; code = 2; }
          else { cur[ty * 17 + tx] = 0; cur[fy * 17 + fx] = 0; movable[col] -= 1; movable[dc] -= 1; code = 3; }
        }
      } else {
        cur[ty * 17 + tx] = vv2; cur[fy * 17 + fx] = 0; code = 0;
      }
      moves.push({ rec: i, seat: c2s(col), type: t, fy: fy, fx: fx, ty: ty, tx: tx, code: code, def: def });
      posts.push([]);
      ptr = (ptr + 1) % order.length;
    }
    var players = [];
    for (var s = 0; s < 4; s++) {
      // 昵称按 jqh 颜色顺序：c=0下→s0, c=1左→s3, c=2上→s2, c=3右→s1
      var cOfS = s === 0 ? 0 : 4 - s;
      players.push({ seat: s, name: namesByJqhColor[cOfS] || ('玩家' + s), recorder: c2s(hdr[1]) === s, first: c2s(hdr[2]) === s });
    }
    return {
      format: 'jqh', formatLabel: '联众 JQH', filename: filename,
      date: date, note: note, players: players,
      recordTotal: step, moveTotal: moves.length, init: init, moves: moves, posts: posts, events: events,
      recorderSeat: c2s(hdr[1]), firstSeat: c2s(hdr[2]),
      end: endInfo, warnings: warnings,
      extraLine: 'JQH 标记 0x' + (hdr[0] || 0).toString(16).toUpperCase().padStart(2, '0')
    };
  }

  // ---------------- QQ .jgs ----------------
  function parseJGS(bytes, filename) {
    var b = bytes;
    var magic = '';
    for (var i = 0; i < 10 && i < b.length; i++) magic += String.fromCharCode(b[i]);
    if (magic !== 'QQGame JQS') throw new Error('不是 QQ .jgs 文件（文件头不是 QQGame JQS）');
    var steps = u16(b, 26);
    var selfColor = b[15];
    var blocks = [];
    for (var p = 0; p < 4; p++) {
      var off = 32 + 88 * p;
      blocks.push({
        color: b[off],
        name: decodeGBK(b.subarray(off + 8, off + 28)),
        layout: Array.prototype.slice.call(b.subarray(off + 28, off + 58)),
        qq: u32(b, off + 60)
      });
    }
    // 文件里顺序一般就是 0,1,2,3；按 color 对齐（color 0..3 即 seat 0..3：下/右/上/左）
    var byColor = {}; blocks.forEach(function (bl) { byColor[bl.color] = bl; });
    var occ = {}; // key "y,x" -> {seat,type}
    var init = [];
    for (var s = 0; s < 4; s++) {
      var blk = byColor[s];
      if (!blk) continue;
      for (var k = 0; k < 30; k++) {
        var qt = blk.layout[k];
        if (!qt) continue;
        var uni = QQ_T2U[qt];
        if (uni === undefined) continue;
        var cell = CELLS[s][k];
        occ[cell[0] + ',' + cell[1]] = { seat: s, type: uni };
        init.push({ id: init.length, seat: s, type: uni, r: cell[0], c: cell[1] });
      }
    }
    var moves = [], posts = [[]], events = [], warnings = [];
    var deadOrder = [], quits = [], go = null, base = 412, stopped = false;
    for (var ei = 0; ei < steps; ei++) {
      var o = base + 10 * ei;
      if (o + 10 > b.length) break;
      var typ = b[o];
      if (typ === 0x5F) {
        var res = b[o + 1] & 3;
        var fr = [b[o + 2], b[o + 3]], to = [b[o + 4], b[o + 5]];
        var src = occ[fr[0] + ',' + fr[1]];
        var tgt = occ[to[0] + ',' + to[1]];
        if (!src) { warnings.push('记录' + ei + '起点无子，已停止'); stopped = true; break; }
        var seat = src.seat, t1 = src.type, code = 0, def = null;
        if (res === 0) {
          delete occ[fr[0] + ',' + fr[1]]; occ[to[0] + ',' + to[1]] = src; code = 0;
        } else {
          if (!tgt || tgt.seat === seat) { warnings.push('记录' + ei + '交战目标异常，已停止'); stopped = true; break; }
          var t2 = tgt.type; def = { seat: tgt.seat, type: t2 };
          if (res === 1) {
            code = t2 === 12 ? 6 : (t2 === 11 ? 4 : 1);
            delete occ[fr[0] + ',' + fr[1]]; occ[to[0] + ',' + to[1]] = src;
          } else if (res === 2) {
            code = t2 === 11 ? 5 : 2;
            delete occ[fr[0] + ',' + fr[1]];
          } else {
            code = 3; delete occ[fr[0] + ',' + fr[1]]; delete occ[to[0] + ',' + to[1]];
          }
        }
        moves.push({ rec: ei, seat: seat, type: t1, fy: fr[0], fx: fr[1], ty: to[0], tx: to[1], code: code, def: def });
        posts.push([]);
      } else if (typ === 0xF5) {
        var info = b[o + 1], color = b[o + 2], sub = b[o + 3];
        if (info === 3) {
          // 阵亡：清掉该家剩余棋子
          Object.keys(occ).forEach(function (kk) { if (occ[kk].seat === color) delete occ[kk]; });
          deadOrder.push(color);
          posts[moves.length].push({ typ: 'dead', seat: color, rec: ei });
        } else if (info === 4) {
          quits.push(color);
          posts[moves.length].push({ typ: 'quit', seat: color, rec: ei });
        } else if (info === 5) {
          go = sub;
          posts[moves.length].push({ typ: 'gameover', sub: sub, rec: ei });
        } else if (info === 2) {
          posts[moves.length].push({ typ: 'timeout', seat: color, rec: ei });
        }
        events.push({ rec: ei, info: info, color: color, sub: sub });
      }
    }
    // 终局
    var endInfo = { kind: 'unknown' }, TEAMS = [[0, 2], [1, 3]];
    function otherTeam(seat) { return seat === 0 || seat === 2 ? [1, 3] : [0, 2]; }
    if (go === 4) {
      endInfo = { kind: 'normal' };
      for (var ti = 0; ti < 2; ti++) {
        var team = TEAMS[ti];
        if (team.every(function (c) { return deadOrder.indexOf(c) >= 0; })) endInfo.winners = TEAMS[1 - ti].slice().sort();
      }
    } else if (go === 2) { endInfo = { kind: 'draw' }; }
    else if (go === 6) { endInfo = { kind: 'forcequit' }; }
    else if (go === 7 || go === 8) {
      endInfo = { kind: go === 7 ? 'reqquit' : 'quit8' };
      if (quits.length) { var qq2 = quits[quits.length - 1]; endInfo.quitSeat = qq2; endInfo.winners = otherTeam(qq2); }
    } else if (go !== null) { endInfo = { kind: 'unknown', sub: go }; }
    var players = [];
    for (var s2 = 0; s2 < 4; s2++) {
      var blk2 = byColor[s2] || { name: '', qq: 0 };
      players.push({ seat: s2, name: blk2.name || ('玩家' + s2), qq: blk2.qq || 0, recorder: selfColor === s2 });
    }
    return {
      format: 'jgs', formatLabel: 'QQ JGS', filename: filename,
      date: '', note: '', players: players,
      recordTotal: steps, moveTotal: moves.length, init: init, moves: moves, posts: posts, events: events,
      recorderSeat: selfColor, firstSeat: moves.length ? moves[0].seat : -1,
      end: endInfo, warnings: warnings, deadOrder: deadOrder, quits: quits,
      extraLine: 'JGS 标记 0x01 · 本机座位 ' + selfColor
    };
  }

  // ---------------- 统一回放：算到第 k 步（已走 k 步）时的棋盘与阵亡 ----------------
  function computeState(game, k) {
    k = Math.max(0, Math.min(k, game.moves.length));
    var pieces = [], byId = {}, occ = {};
    game.init.forEach(function (p) {
      var x = { id: p.id, seat: p.seat, type: p.type, r: p.r, c: p.c, alive: true, dead: false, how: '' };
      pieces.push(x); byId[p.id] = x; occ[p.r * 17 + p.c] = p.id;
    });
    var status = ['alive', 'alive', 'alive', 'alive']; // alive | dead(阵亡) | quit(认输) | stuck(困毙)
    var cas = [[], [], [], []]; // 阵亡棋子列表（按死亡先后）
    var last = null, warnings = [], endedByFlag = null;

    function kill(pid, how) {
      var p = byId[pid];
      if (!p || p.dead) return;
      p.dead = true; p.how = how;
      cas[p.seat].push({ type: p.type, how: how, id: p.id });
    }
    function killSeat(seat, how) {
      pieces.forEach(function (p) { if (p.alive && !p.dead && p.seat === seat) kill(p.id, how); });
    }
    // 初始 posts[0]
    function applyPost(ev, idx) {
      if (ev.typ === 'dead') {
        status[ev.seat] = 'dead'; killSeat(ev.seat, '阵亡');
      } else if (ev.typ === 'quit') {
        if (status[ev.seat] === 'alive') status[ev.seat] = 'quit';
        // 认输/退出只标状态，不把剩余棋子算作伤亡（棋子仍留在盘上）
      }
    }
    (game.posts[0] || []).forEach(function (ev) { applyPost(ev, 0); });

    for (var i = 0; i < k; i++) {
      var m = game.moves[i];
      var fkey = m.fy * 17 + m.fx, tkey = m.ty * 17 + m.tx;
      var pid = occ[fkey];
      if (pid === undefined) { warnings.push('第' + (i + 1) + '步起点无子'); break; }
      var p = byId[pid];
      if (p.dead) { warnings.push('第' + (i + 1) + '步起点棋子已阵亡'); break; }
      var tid = occ[tkey];
      var d = tid !== undefined ? byId[tid] : null;
      switch (m.code) {
        case 0:
          delete occ[fkey]; p.r = m.ty; p.c = m.tx; occ[tkey] = pid; break;
        case 1: // 吃
          if (d) kill(d.id, '被吃'); delete occ[fkey]; p.r = m.ty; p.c = m.tx; occ[tkey] = pid; break;
        case 4: // 工兵排雷
          if (d) kill(d.id, '被排雷'); delete occ[fkey]; p.r = m.ty; p.c = m.tx; occ[tkey] = pid; break;
        case 6: // 扛旗
          if (d) kill(d.id, '被扛旗'); delete occ[fkey]; p.r = m.ty; p.c = m.tx; occ[tkey] = pid;
          endedByFlag = { bySeat: m.seat, flagSeat: d ? d.seat : -1 };
          if (game.format === 'jqh' && d) {
            status[d.seat] = 'dead'; killSeat(d.seat, '阵亡');
          }
          break;
        case 2: // 被吃（攻方阵亡）
          kill(p.id, (m.def && m.def.type === 11) ? '攻雷阵亡' : '被吃'); delete occ[fkey]; break;
        case 5: // 攻雷阵亡
          kill(p.id, '攻雷阵亡'); delete occ[fkey]; break;
        case 3: // 同归于尽
          kill(p.id, '同归于尽'); if (d) kill(d.id, '同归于尽');
          delete occ[fkey]; delete occ[tkey]; break;
        default:
          warnings.push('第' + (i + 1) + '步未知结果码');
      }
      last = { move: m, index: i };
      var evs = game.posts[i + 1] || [];
      evs.forEach(function (ev) {
        if (ev.typ === 'dead') {
          status[ev.seat] = 'dead'; killSeat(ev.seat, '阵亡');
        } else if (ev.typ === 'quit') {
          if (status[ev.seat] === 'alive') status[ev.seat] = 'quit';
        }
      });
    }
    // 困毙判定（只对仍在局的玩家；有子但全是地雷/军旗）
    for (var s = 0; s < 4; s++) {
      if (status[s] !== 'alive') continue;
      var aliveCnt = 0, movableCnt = 0;
      pieces.forEach(function (p) { if (p.alive && p.seat === s && !p.dead) { aliveCnt++; if (p.type !== 11 && p.type !== 12) movableCnt++; } });
      if (aliveCnt > 0 && movableCnt === 0) status[s] = 'stuck';
    }
    // 棋盘占用（按位置给 UI 用）
    var grid = {};
    pieces.forEach(function (p) { if (p.alive && !p.dead) { grid[p.r * 17 + p.c] = p.id; } });
    return { pieces: pieces, byId: byId, status: status, cas: cas, last: last, endedByFlag: endedByFlag, warnings: warnings, step: k, grid: grid };
  }

  function describeMove(game, m) {
    if (!m) return '';
    var s = SEAT_NAME[m.seat] + ' ' + UNI_NAME[m.type] + ' (' + m.fy + ',' + m.fx + ')→(' + m.ty + ',' + m.tx + ')';
    var r = RES_NAME[m.code] || '走';
    if (m.def) s += '　' + r + '：' + SEAT_NAME[m.def.seat] + ' ' + UNI_NAME[m.def.type];
    else s += '　' + r;
    return s;
  }

  function endText(game) {
    var e = game.end || {}, w = e.winners;
    function wn() { return w && w.length ? w.map(function (s) { return SEAT_NAME[s]; }).join(' + ') + ' 胜' : ''; }
    switch (e.kind) {
      case 'flag': return '扛旗终局：' + SEAT_NAME[e.winnerSeat] + ' 扛旗，' + wn();
      case 'normal': return '常规结束' + (w ? '：' + wn() : '');
      case 'draw': return '和棋';
      case 'forcequit': return '强退';
      case 'reqquit': return '请求退出' + (e.quitSeat !== undefined ? '（' + SEAT_NAME[e.quitSeat] + '）' : '') + (w ? '，' + wn() : '');
      case 'quit8': return '退出判负' + (e.quitSeat !== undefined ? '（' + SEAT_NAME[e.quitSeat] + '）' : '') + (w ? '，' + wn() : '');
      case 'partial': return '部分解析（第' + e.at + '条：' + e.reason + '）';
      case 'end': return '记录走完（未见明确终局事件）';
      default: return '无终局事件';
    }
  }

  // 烽火下棋页导出的内部 JSON 棋谱（含未终局诊断棋谱）
  function parseFhJson(text, filename) {
    var g = JSON.parse(text);
    if (!g || !Array.isArray(g.init) || !Array.isArray(g.moves)) {
      throw new Error('不是有效的烽火 JSON 棋谱');
    }
    g.format = g.format || 'jgs';
    g.formatLabel = g.formatLabel || '烽火JSON';
    g.filename = filename || g.filename || '烽火棋谱.json';
    g.posts = Array.isArray(g.posts) ? g.posts : [[]];
    while (g.posts.length < g.moves.length + 1) g.posts.push([]);
    g.players = Array.isArray(g.players) ? g.players : [];
    g.warnings = Array.isArray(g.warnings) ? g.warnings : [];
    g.variations = Array.isArray(g.variations) ? g.variations : [];
    return g;
  }

  // 根据文件头自动识别
  function parseAuto(bytes, filename) {
    var n = filename || '';
    if (/\.json$/i.test(n)) {
      return parseFhJson(new TextDecoder('utf-8').decode(bytes), n);
    }
    if (bytes.length >= 1 && bytes[0] === 0x7b) {
      try { return parseFhJson(new TextDecoder('utf-8').decode(bytes), n); } catch (e) { /* 不是 JSON 棋谱时继续走二进制解析 */ }
    }
    if (bytes.length >= 10) {
      var m = '';
      for (var i = 0; i < 10; i++) m += String.fromCharCode(bytes[i]);
      if (m === 'QQGame JQS') return parseJGS(bytes, filename);
    }
    if (bytes.length >= 2 && bytes[0] === 0x47 && bytes[1] === 0x4C) return parseJQH(bytes, filename);
    if (/\.jgs$/i.test(n)) return parseJGS(bytes, filename);
    if (/\.jqh$/i.test(n)) return parseJQH(bytes, filename);
    throw new Error('无法识别的文件格式（只支持联众 .jqh 与 QQ .jgs）');
  }

  var api = {
    UNI_NAME: UNI_NAME, UNI_CHAR: UNI_CHAR, SEAT_NAME: SEAT_NAME, SEAT_POS: SEAT_POS, SEAT_COLOR: SEAT_COLOR,
    RES_NAME: RES_NAME, CELLS: CELLS, CAMPS: CAMPS, rot: rot,
    parseJQH: parseJQH, parseJGS: parseJGS, parseAuto: parseAuto,
    computeState: computeState, describeMove: describeMove, endText: endText
  };
  root.JunqiEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);