use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

pub const UNI_NAME: [&str; 13] = ["", "司令", "军长", "师长", "旅长", "团长", "营长", "连长", "排长", "工兵", "炸弹", "地雷", "军旗"];
pub const UNI_CHAR: [&str; 13] = ["", "令", "军", "师", "旅", "团", "营", "连", "排", "兵", "炸", "雷", "旗"];
pub const SEAT_NAME: [&str; 4] = ["橙方", "紫方", "绿方", "蓝方"];
pub const SEAT_POS: [&str; 4] = ["下方", "右方", "上方", "左方"];
pub const SEAT_COLOR: [u32; 4] = [0xd9822b, 0x7a5cb8, 0x3f8a63, 0x416fb8];
pub const SEAT_TINT: [u32; 4] = [0xfbeee0, 0xf2ecfa, 0xe9f3ec, 0xe8eff9];
pub const RES_NAME: [&str; 7] = ["走", "吃", "被吃", "同归于尽", "工兵排雷", "攻雷阵亡", "扛旗"];

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct InitPiece { pub id: i32, pub seat: i32, pub typ: i32, pub r: i32, pub c: i32 }

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DefPiece { pub seat: i32, pub typ: i32 }

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Move {
    pub rec: i32, pub seat: i32, #[serde(rename = "type")] pub typ: i32,
    pub fy: i32, pub fx: i32, pub ty: i32, pub tx: i32,
    pub code: i32, pub def: Option<DefPiece>, #[serde(default)] pub var: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PostEv {
    pub typ: String, #[serde(default)] pub seat: Option<i32>,
    #[serde(default)] pub rec: i32, #[serde(default)] pub sub: Option<i32>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Player {
    pub seat: i32, pub name: String, #[serde(default)] pub qq: u32,
    #[serde(default)] pub recorder: bool, #[serde(default)] pub first: bool,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct EndInfo {
    pub kind: String, #[serde(default)] pub winners: Option<Vec<i32>>,
    #[serde(default)] pub winner_seat: Option<i32>, #[serde(default)] pub flag_seat: Option<i32>,
    #[serde(default)] pub at: Option<i32>, #[serde(default)] pub reason: Option<String>,
    #[serde(default)] pub quit_seat: Option<i32>, #[serde(default)] pub sub: Option<i32>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Game {
    pub key: String,
    pub filename: String,
    pub title: String,
    pub format: String,
    pub format_label: String,
    #[serde(default)] pub date: String,
    #[serde(default)] pub note: String,
    pub players: Vec<Player>,
    pub record_total: i32,
    pub move_total: i32,
    pub init: Vec<InitPiece>,
    pub moves: Vec<Move>,
    pub posts: Vec<Vec<PostEv>>,
    pub end: EndInfo,
    #[serde(default)] pub warnings: Vec<String>,
    #[serde(default)] pub extra_line: String,
    pub recorder_seat: i32,
    pub first_seat: i32,
    #[serde(default)] pub four_mode: String,
    #[serde(default)] pub variations: Vec<Branch>,
    #[serde(default)] pub user_tags: Vec<String>,
    #[serde(default)] pub user_note: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Branch {
    pub id: String, pub base_step: usize, pub moves: Vec<Move>,
    pub next_seat: i32, pub initial_seat: i32, #[serde(default)] pub ended: bool,
}

fn u16le(b: &[u8], o: usize) -> u16 { b[o] as u16 | ((b[o + 1] as u16) << 8) }
fn u32le(b: &[u8], o: usize) -> u32 {
    b[o] as u32 | ((b[o + 1] as u32) << 8) | ((b[o + 2] as u32) << 16) | ((b[o + 3] as u32) << 24)
}
fn i32le(b: &[u8], o: usize) -> i32 { u32le(b, o) as i32 }

fn cstr_raw(b: &[u8], off: usize, len: usize, gbk: bool) -> String {
    if off >= b.len() { return String::new(); }
    let end = (off + len).min(b.len());
    let sub = &b[off..end];
    let n = sub.iter().position(|&x| x == 0).unwrap_or(sub.len());
    let sub = &sub[..n];
    if gbk {
        encoding_rs::GBK.decode(sub).0.trim().to_string()
    } else {
        sub.iter().map(|&x| x as char).collect::<String>().trim().to_string()
    }
}

pub fn rot(mut r: i32, mut c: i32, k: i32) -> (i32, i32) {
    for _ in 0..k.rem_euclid(4) { let t = r; r = c; c = 16 - t; }
    (r, c)
}

pub fn build_cells(seat: usize) -> Vec<(i32, i32)> {
    let k = (4 - seat as i32) % 4;
    let mut out = Vec::with_capacity(30);
    for i in 0..30 { let ir = i / 5; let ic = i % 5; out.push(rot(ir + 11, 10 - ic, k)); }
    out
}

pub fn cells() -> &'static [Vec<(i32, i32)>; 4] {
    static C: OnceLock<[Vec<(i32, i32)>; 4]> = OnceLock::new();
    C.get_or_init(|| [build_cells(0), build_cells(1), build_cells(2), build_cells(3)])
}

fn c2s(c: i32) -> i32 { if c == 0 { 0 } else { 4 - c } }

pub fn parse_auto(bytes: &[u8], filename: &str, key: &str) -> Result<Game, String> {
    if bytes.len() >= 10 && &bytes[0..10] == b"QQGame JQS" { return parse_jgs(bytes, filename, key); }
    if bytes.len() >= 2 && bytes[0] == b'G' && bytes[1] == b'L' { return parse_jqh(bytes, filename, key); }
    let lower = filename.to_lowercase();
    if lower.ends_with(".jgs") { return parse_jgs(bytes, filename, key); }
    if lower.ends_with(".jqh") { return parse_jqh(bytes, filename, key); }
    Err("无法识别的文件格式（只支持联众 .jqh 与 QQ .jgs）".into())
}

pub fn parse_jqh(raw: &[u8], filename: &str, key: &str) -> Result<Game, String> {
    if raw.len() < 2 || &raw[0..2] != b"GL" { return Err("不是联众 .jqh 文件（文件头不是 GL）".into()); }
    let mut d = vec![0u8; raw.len()];
    d[0] = raw[0];
    let n1 = 101.min(raw.len());
    if n1 > 1 { d[1..n1].copy_from_slice(&raw[1..n1]); }
    for j in 101..raw.len() { d[j] = ((raw[j] ^ 0x13).wrapping_sub(raw[j - 1])) & 0xFF; }
    let date = cstr_raw(&d, 8, 26, false);
    let note = cstr_raw(&d, 36, 64, true);
    let mut names_by_color = Vec::new();
    for ni in 0..4 { names_by_color.push(cstr_raw(&d, 100 + 20 * ni, 20, true)); }
    let mut hdr = [0u32; 6];
    for hi in 0..6 { if 180 + 4 * hi + 4 <= d.len() { hdr[hi] = u32le(&d, 180 + 4 * hi); } }
    let step = if 0xC8 + 4 <= d.len() { u32le(&d, 0xC8) as usize } else { 0 };
    let mut raw_moves = Vec::new();
    for mi in 0..step {
        let off = 0xCC + 4 * mi;
        if off + 4 > d.len() { break; }
        raw_moves.push([d[off], d[off + 1], d[off + 2], d[off + 3]]);
    }
    let t2u = |t: i32| -> Option<i32> { match t { 10 => Some(1), 1 => Some(2), 2 => Some(3), 3 => Some(4), 4 => Some(5), 5 => Some(6), 6 => Some(7), 7 => Some(8), 8 => Some(9), 12 => Some(10), 11 => Some(11), 9 => Some(12), _ => None } };
    let mut cur = vec![0i32; 289];
    let board_top = 0x1074usize;
    for y in 0..17usize { for x in 0..17usize {
        let off = board_top + 4 * (y * 17 + x);
        if off + 4 > d.len() { continue; }
        let v = i32le(&d, off);
        if v != 0 {
            let c = v / 100; let t = v % 100;
            if let Some(uni) = t2u(t) { cur[y * 17 + x] = c * 16 + uni; }
        }
    }}
    let mut movable = [0i32; 4];
    for q in 0..289 { let vv = cur[q]; if vv != 0 { let cc = vv / 16; let tt = vv % 16; if tt != 11 && tt != 12 { movable[cc as usize] += 1; } } }
    let mut init = Vec::new();
    for y in 0..17 { for x in 0..17 { let v2 = cur[y * 17 + x]; if v2 != 0 {
        let c2 = v2 / 16; let t2 = v2 % 16;
        init.push(InitPiece { id: init.len() as i32, seat: c2s(c2), typ: t2, r: y as i32, c: x as i32 });
    }}}
    let mut moves: Vec<Move> = Vec::new();
    let mut posts: Vec<Vec<PostEv>> = vec![vec![]];
    let mut warnings = Vec::new();
    let mut order: Option<Vec<i32>> = None;
    let mut ptr: usize = 0;
    let mut end = EndInfo { kind: "end".into(), ..Default::default() };
    let mut stopped = false;
    for (i, rec) in raw_moves.iter().enumerate() {
        if rec[0] >= 254 {
            if let Some(ref mut ord) = order {
                if !ord.is_empty() {
                    let colq = ord[ptr];
                    if rec[0] == 255 {
                        posts.last_mut().unwrap().push(PostEv { typ: "skip".into(), seat: Some(c2s(colq)), rec: i as i32, sub: None });
                        ptr = (ptr + 1) % ord.len();
                    } else {
                        posts.last_mut().unwrap().push(PostEv { typ: "quit".into(), seat: Some(c2s(colq)), rec: i as i32, sub: None });
                        ord.remove(ptr); if !ord.is_empty() { ptr %= ord.len(); }
                    }
                }
            }
            continue;
        }
        let (fx, fy, tx, ty) = (rec[0] as usize, rec[1] as usize, rec[2] as usize, rec[3] as usize);
        if fx > 16 || fy > 16 || tx > 16 || ty > 16 { warnings.push(format!("第{}条坐标越界", i)); end = EndInfo { kind: "partial".into(), reason: Some("坐标越界".into()), at: Some(i as i32), ..Default::default() }; stopped = true; break; }
        let vv = cur[fy * 17 + fx];
        if vv == 0 { warnings.push(format!("第{}条起点无子，已停止", i)); end = EndInfo { kind: "partial".into(), reason: Some("起点无子".into()), at: Some(i as i32), ..Default::default() }; stopped = true; break; }
        let col = vv / 16; let t = vv % 16;
        if order.is_none() { order = Some(vec![col, (col + 1) % 4, (col + 2) % 4, (col + 3) % 4]); ptr = 0; }
        let ord = order.as_mut().unwrap();
        let mut guard = 0;
        while !ord.is_empty() && movable[ord[ptr] as usize] == 0 { ptr = (ptr + 1) % ord.len(); guard += 1; if guard > 8 { break; } }
        if ord.is_empty() || col != ord[ptr] { warnings.push(format!("第{}条行动方与轮转不符，已停止", i)); end = EndInfo { kind: "partial".into(), reason: Some("轮转不符".into()), at: Some(i as i32), ..Default::default() }; stopped = true; break; }
        let dval = cur[ty * 17 + tx];
        let mut code = 0; let mut def: Option<DefPiece> = None;
        if dval != 0 {
            let dc = dval / 16; let dt = dval % 16;
            if dc == col { warnings.push(format!("第{}条吃己方棋子，已停止", i)); end = EndInfo { kind: "partial".into(), reason: Some("吃己方棋子".into()), at: Some(i as i32), ..Default::default() }; stopped = true; break; }
            def = Some(DefPiece { seat: c2s(dc), typ: dt });
            if dt == 12 {
                cur[ty * 17 + tx] = vv; cur[fy * 17 + fx] = 0; code = 6;
                moves.push(Move { rec: i as i32, seat: c2s(col), typ: t, fy: fy as i32, fx: fx as i32, ty: ty as i32, tx: tx as i32, code, def, var: false });
                posts.push(vec![]);
                let ws = c2s(col);
                let mut winners = vec![ws, (ws + 2) % 4]; winners.sort();
                end = EndInfo { kind: "flag".into(), flag_seat: Some(c2s(dc)), winner_seat: Some(ws), winners: Some(winners), ..Default::default() };
                stopped = true; break;
            } else if t == 10 || dt == 10 {
                cur[ty * 17 + tx] = 0; cur[fy * 17 + fx] = 0; movable[col as usize] -= 1;
                if dt != 11 && dt != 12 { movable[dc as usize] -= 1; }
                code = 3;
            } else if dt == 11 {
                if t == 9 { cur[ty * 17 + tx] = vv; cur[fy * 17 + fx] = 0; code = 4; }
                else { cur[fy * 17 + fx] = 0; movable[col as usize] -= 1; code = 5; }
            } else {
                let power = |x: i32| -> i32 { match x { 1 => 9, 2 => 8, 3 => 7, 4 => 6, 5 => 5, 6 => 4, 7 => 3, 8 => 2, 9 => 0, 10 => 9, _ => -1 } };
                let pa = power(t); let pd = power(dt);
                if pa > pd { cur[ty * 17 + tx] = vv; cur[fy * 17 + fx] = 0; movable[dc as usize] -= 1; code = 1; }
                else if pa < pd { cur[fy * 17 + fx] = 0; movable[col as usize] -= 1; code = 2; }
                else { cur[ty * 17 + tx] = 0; cur[fy * 17 + fx] = 0; movable[col as usize] -= 1; movable[dc as usize] -= 1; code = 3; }
            }
        } else { cur[ty * 17 + tx] = vv; cur[fy * 17 + fx] = 0; code = 0; }
        moves.push(Move { rec: i as i32, seat: c2s(col), typ: t, fy: fy as i32, fx: fx as i32, ty: ty as i32, tx: tx as i32, code, def, var: false });
        posts.push(vec![]);
        if let Some(ref mut ord2) = order { if !ord2.is_empty() { ptr = (ptr + 1) % ord2.len(); } }
        let _ = stopped;
    }
    let mut players = Vec::new();
    for s in 0..4 {
        let c_of_s = if s == 0 { 0 } else { 4 - s } as usize;
        players.push(Player { seat: s, name: if names_by_color[c_of_s].is_empty() { format!("玩家{}", s) } else { names_by_color[c_of_s].clone() }, qq: 0, recorder: c2s(hdr[1] as i32) == s, first: c2s(hdr[2] as i32) == s });
    }
    let title = make_title(&players, &filename);
    Ok(Game {
        key: key.into(), filename: filename.into(), title, format: "jqh".into(), format_label: "联众 JQH".into(), date, note,
        players, record_total: step as i32, move_total: moves.len() as i32, init, moves, posts, end, warnings, extra_line: format!("JQH 标记 0x{:02X}", hdr[0]),
        recorder_seat: c2s(hdr[1] as i32), first_seat: c2s(hdr[2] as i32), four_mode: String::new(), variations: vec![], user_tags: vec![], user_note: String::new(),
    })
}

pub fn parse_jgs(b: &[u8], filename: &str, key: &str) -> Result<Game, String> {
    if b.len() < 32 || &b[0..10] != b"QQGame JQS" { return Err("不是 QQ .jgs 文件（文件头不是 QQGame JQS）".into()); }
    let steps = u16le(b, 26) as usize;
    let self_color = b[15] as i32;
    #[derive(Clone, Default)]
    struct Block { color: i32, name: String, layout: Vec<u8>, qq: u32 }
    let mut blocks: Vec<Block> = Vec::new();
    for p in 0..4 {
        let off = 32 + 88 * p;
        if off + 88 > b.len() { break; }
        blocks.push(Block { color: b[off] as i32, name: cstr_raw(b, off + 8, 20, true), layout: b[off + 28..off + 58].to_vec(), qq: u32le(b, off + 60) });
    }
    let mut by_color: HashMap<i32, Block> = HashMap::new();
    for bl in &blocks { by_color.insert(bl.color, bl.clone()); }
    let qq_t2u = |qt: i32| -> Option<i32> { match qt { 5 => Some(1), 6 => Some(2), 7 => Some(3), 8 => Some(4), 9 => Some(5), 10 => Some(6), 11 => Some(7), 12 => Some(8), 13 => Some(9), 4 => Some(10), 3 => Some(11), 2 => Some(12), _ => None } };
    let mut occ: HashMap<usize, (i32, i32)> = HashMap::new(); // key -> (seat,type)
    let mut init = Vec::new();
    let cl = cells();
    for s in 0..4usize {
        if let Some(blk) = by_color.get(&(s as i32)) {
            for k in 0..30usize {
                let qt = blk.layout.get(k).copied().unwrap_or(0) as i32;
                if qt == 0 { continue; }
                if let Some(uni) = qq_t2u(qt) {
                    let (r, c) = cl[s][k];
                    let kk = (r * 17 + c) as usize;
                    occ.insert(kk, (s as i32, uni));
                    init.push(InitPiece { id: init.len() as i32, seat: s as i32, typ: uni, r, c });
                }
            }
        }
    }
    let mut moves: Vec<Move> = Vec::new();
    let mut posts: Vec<Vec<PostEv>> = vec![vec![]];
    let mut dead_order = Vec::new(); let mut quits = Vec::new(); let mut go: Option<i32> = None;
    let base = 412usize; let mut warnings = Vec::new();
    for ei in 0..steps {
        let o = base + 10 * ei;
        if o + 10 > b.len() { break; }
        let typ = b[o];
        if typ == 0x5F {
            let res = b[o + 1] & 3;
            let fr = (b[o + 2] as i32, b[o + 3] as i32); let to = (b[o + 4] as i32, b[o + 5] as i32);
            let fk = (fr.0 * 17 + fr.1) as usize; let tk = (to.0 * 17 + to.1) as usize;
            let src = match occ.get(&fk).copied() { Some(x) => x, None => { warnings.push(format!("记录{}起点无子，已停止", ei)); break; } };
            let tgt = occ.get(&tk).copied();
            let (seat, t1) = src; let mut code = 0; let mut def = None;
            if res == 0 { occ.remove(&fk); occ.insert(tk, src); }
            else {
                let t2 = match tgt { Some(x) if x.0 != seat => x, _ => { warnings.push(format!("记录{}交战目标异常，已停止", ei)); break; } };
                let dt = t2.1; def = Some(DefPiece { seat: t2.0, typ: dt });
                if res == 1 { code = if dt == 12 { 6 } else if dt == 11 { 4 } else { 1 }; occ.remove(&fk); occ.insert(tk, src); }
                else if res == 2 { code = if dt == 11 { 5 } else { 2 }; occ.remove(&fk); }
                else { code = 3; occ.remove(&fk); occ.remove(&tk); }
            }
            moves.push(Move { rec: ei as i32, seat, typ: t1, fy: fr.0, fx: fr.1, ty: to.0, tx: to.1, code, def, var: false });
            posts.push(vec![]);
        } else if typ == 0xF5 {
            let info = b[o + 1] as i32; let color = b[o + 2] as i32; let sub = b[o + 3] as i32;
            if info == 3 {
                occ.retain(|_, v| v.0 != color); dead_order.push(color);
                posts.last_mut().unwrap().push(PostEv { typ: "dead".into(), seat: Some(color), rec: ei as i32, sub: None });
            } else if info == 4 { quits.push(color); posts.last_mut().unwrap().push(PostEv { typ: "quit".into(), seat: Some(color), rec: ei as i32, sub: None }); }
            else if info == 5 { go = Some(sub); posts.last_mut().unwrap().push(PostEv { typ: "gameover".into(), seat: None, rec: ei as i32, sub: Some(sub) }); }
            else if info == 2 { posts.last_mut().unwrap().push(PostEv { typ: "timeout".into(), seat: Some(color), rec: ei as i32, sub: None }); }
        }
    }
    let mut end = EndInfo { kind: "unknown".into(), ..Default::default() };
    let other_team = |seat: i32| -> Vec<i32> { if seat == 0 || seat == 2 { vec![1, 3] } else { vec![0, 2] } };
    if let Some(g) = go {
        if g == 4 {
            end.kind = "normal".into();
            for team in [[0i32, 2], [1, 3]] { if team.iter().all(|c| dead_order.contains(c)) { let mut w = if team[0] == 0 { vec![1, 3] } else { vec![0, 2] }; w.sort(); end.winners = Some(w); } }
        } else if g == 2 { end.kind = "draw".into(); }
        else if g == 6 { end.kind = "forcequit".into(); }
        else if g == 7 || g == 8 {
            end.kind = if g == 7 { "reqquit".into() } else { "quit8".into() };
            if let Some(&q) = quits.last() { end.quit_seat = Some(q); let mut w = other_team(q); w.sort(); end.winners = Some(w); }
        } else { end.kind = "unknown".into(); end.sub = Some(g); }
    }
    let mut players = Vec::new();
    for s in 0..4 {
        let blk = by_color.get(&(s as i32));
        let name = blk.map(|x| x.name.clone()).filter(|x| !x.is_empty()).unwrap_or_else(|| format!("玩家{}", s));
        players.push(Player { seat: s, name, qq: blk.map(|x| x.qq).unwrap_or(0), recorder: self_color == s, first: false });
    }
    let title = make_title(&players, filename);
    Ok(Game {
        key: key.into(), filename: filename.into(), title, format: "jgs".into(), format_label: "QQ JGS".into(), date: String::new(), note: String::new(),
        players, record_total: steps as i32, move_total: moves.len() as i32, init, moves, posts, end, warnings,
        extra_line: format!("JGS 标记 0x01 · 本机座位 {}", self_color), recorder_seat: self_color, first_seat: -1,
        four_mode: String::new(), variations: vec![], user_tags: vec![], user_note: String::new(),
    })
}

pub fn make_title(players: &[Player], filename: &str) -> String {
    let names: Vec<&str> = players.iter().map(|p| p.name.as_str()).filter(|n| !n.is_empty()).collect();
    if names.len() >= 2 {
        let mut uniq: Vec<&str> = Vec::new();
        for n in &names { if !uniq.contains(n) { uniq.push(n); } }
        if uniq.len() >= 2 { return format!("{} vs {}", uniq[0], uniq[1]); }
    }
    strip_ext(filename)
}
pub fn strip_ext(n: &str) -> String {
    match n.rfind('.') { Some(i) if i > 0 => n[..i].to_string(), _ => n.to_string() }
}
pub fn title_short(g: &Game) -> String { let _ = g; String::new() }

// ---------------- State ----------------
#[derive(Clone, Debug, Serialize)]
pub struct Cas { #[serde(rename = "type")] pub typ: i32, pub how: String, pub id: i32 }
#[derive(Clone, Debug, Serialize)]
pub struct PieceState { pub id: i32, pub seat: i32, #[serde(rename = "type")] pub typ: i32, pub r: i32, pub c: i32, pub alive: bool, pub dead: bool, pub how: String }
#[derive(Clone, Debug, Serialize)]
pub struct LastMove { pub index: usize, pub seat: i32, #[serde(rename = "type")] pub typ: i32, pub fy: i32, pub fx: i32, pub ty: i32, pub tx: i32, pub code: i32, pub def: Option<DefPiece> }
#[derive(Clone, Debug, Serialize)]
pub struct State {
    pub pieces: Vec<PieceState>,
    pub status: [String; 4],
    pub cas: [Vec<Cas>; 4],
    pub last: Option<LastMove>,
    pub warnings: Vec<String>,
    pub step: usize,
    pub grid: Vec<Option<usize>>,
    pub ended_by_flag: Option<(i32, i32)>,
}

pub fn compute_state(g: &Game, k: usize) -> State {
    let k = k.min(g.moves.len());
    let mut pieces: Vec<PieceState> = g.init.iter().map(|p| PieceState { id: p.id, seat: p.seat, typ: p.typ, r: p.r, c: p.c, alive: true, dead: false, how: String::new() }).collect();
    let mut occ: Vec<Option<usize>> = vec![None; 289];
    for p in &pieces { occ[(p.r * 17 + p.c) as usize] = Some(p.id as usize); }
    let mut status = ["alive".to_string(), "alive".to_string(), "alive".to_string(), "alive".to_string()];
    let mut cas: [Vec<Cas>; 4] = Default::default();
    let mut last = None; let mut warnings = Vec::new(); let mut ended_by_flag = None;
    fn kill(pid: usize, how: &str, pieces: &mut Vec<PieceState>, cas: &mut [Vec<Cas>; 4]) {
        if pid >= pieces.len() || pieces[pid].dead { return; }
        pieces[pid].dead = true; pieces[pid].how = how.to_string();
        let seat = pieces[pid].seat as usize;
        cas[seat].push(Cas { typ: pieces[pid].typ, how: how.to_string(), id: pieces[pid].id });
    }
    let mut apply_post = |ev: &PostEv, status: &mut [String; 4], pieces: &mut Vec<PieceState>, cas: &mut [Vec<Cas>; 4]| {
        if ev.typ == "dead" {
            if let Some(s) = ev.seat { if (0..4).contains(&s) { status[s as usize] = "dead".into(); for idx in 0..pieces.len() { if !pieces[idx].dead && pieces[idx].seat == s { kill(idx, "阵亡", pieces, cas); } } } }
        } else if ev.typ == "quit" {
            if let Some(s) = ev.seat { if (0..4).contains(&s) && status[s as usize] == "alive" { status[s as usize] = "quit".into(); } }
        }
    };
    if let Some(p0) = g.posts.first() { for ev in p0 { apply_post(ev, &mut status, &mut pieces, &mut cas); } }
    for i in 0..k {
        let m = &g.moves[i];
        let fkey = (m.fy * 17 + m.fx) as usize; let tkey = (m.ty * 17 + m.tx) as usize;
        let pid = match occ.get(fkey).copied().flatten() { Some(x) if x < pieces.len() => x, _ => { warnings.push(format!("第{}步起点无子", i + 1)); break; } };
        if pieces[pid].dead { warnings.push(format!("第{}步起点棋子已阵亡", i + 1)); break; }
        let tid = occ.get(tkey).copied().flatten();
        match m.code {
            0 => { occ[fkey] = None; pieces[pid].r = m.ty; pieces[pid].c = m.tx; occ[tkey] = Some(pid); }
            1 => { if let Some(d) = tid { kill(d, "被吃", &mut pieces, &mut cas); } occ[fkey] = None; pieces[pid].r = m.ty; pieces[pid].c = m.tx; occ[tkey] = Some(pid); }
            4 => { if let Some(d) = tid { kill(d, "被排雷", &mut pieces, &mut cas); } occ[fkey] = None; pieces[pid].r = m.ty; pieces[pid].c = m.tx; occ[tkey] = Some(pid); }
            6 => { if let Some(d) = tid { kill(d, "被扛旗", &mut pieces, &mut cas); } occ[fkey] = None; pieces[pid].r = m.ty; pieces[pid].c = m.tx; occ[tkey] = Some(pid);
                let flag_seat = tid.map(|d| pieces[d].seat).unwrap_or(-1);
                ended_by_flag = Some((m.seat, flag_seat));
                if g.format == "jqh" { if let Some(d) = tid {
                    let fs = pieces[d].seat;
                    status[fs as usize] = "dead".into();
                    for idx in 0..pieces.len() { if !pieces[idx].dead && pieces[idx].seat == fs { kill(idx, "阵亡", &mut pieces, &mut cas); } }
                }}
            }
            2 => { let how = if m.def.as_ref().map(|d| d.typ) == Some(11) { "攻雷阵亡" } else { "被吃" }; kill(pid, how, &mut pieces, &mut cas); occ[fkey] = None; }
            5 => { kill(pid, "攻雷阵亡", &mut pieces, &mut cas); occ[fkey] = None; }
            3 => { kill(pid, "同归于尽", &mut pieces, &mut cas); if let Some(d) = tid { kill(d, "同归于尽", &mut pieces, &mut cas); } occ[fkey] = None; occ[tkey] = None; }
            _ => warnings.push(format!("第{}步未知结果码", i + 1)),
        }
        last = Some(LastMove { index: i, seat: m.seat, typ: m.typ, fy: m.fy, fx: m.fx, ty: m.ty, tx: m.tx, code: m.code, def: m.def.clone() });
        if let Some(evs) = g.posts.get(i + 1) { for ev in evs { apply_post(ev, &mut status, &mut pieces, &mut cas); } }
    }
    for s in 0..4 {
        if status[s] != "alive" { continue; }
        let mut alive_cnt = 0; let mut movable_cnt = 0;
        for p in &pieces { if p.seat == s as i32 && !p.dead { alive_cnt += 1; if p.typ != 11 && p.typ != 12 { movable_cnt += 1; } } }
        if alive_cnt > 0 && movable_cnt == 0 { status[s] = "stuck".into(); }
    }
    let mut grid: Vec<Option<usize>> = vec![None; 289];
    for p in &pieces { if !p.dead { grid[(p.r * 17 + p.c) as usize] = Some(p.id as usize); } }
    let _ = last.as_ref();
    State { pieces, status, cas, last, warnings, step: k, grid, ended_by_flag }
}

pub fn describe_move(g: &Game, m: &Move) -> String {
    let mut s = format!("{} {} ({},{})→({},{})　{}", SEAT_NAME[m.seat as usize], UNI_NAME[m.typ as usize], m.fy, m.fx, m.ty, m.tx, RES_NAME.get(m.code as usize).unwrap_or(&"走"));
    if let Some(d) = &m.def { s.push_str(&format!("：{} {}", SEAT_NAME[d.seat as usize], UNI_NAME[d.typ as usize])); }
    let _ = g; s
}

pub fn friendly_move(g: &Game, m: &Move) -> String {
    let name = UNI_NAME[m.typ as usize];
    let res = RES_NAME.get(m.code as usize).unwrap_or(&"走");
    let dx = m.tx - m.fx; let dy = m.ty - m.fy;
    let dir = if dx == 0 && dy < 0 { "向上" } else if dx == 0 && dy > 0 { "向下" } else if dy == 0 && dx > 0 { "向右" } else if dy == 0 && dx < 0 { "向左" }
        else if dx > 0 && dy < 0 { "斜向上右" } else if dx > 0 && dy > 0 { "斜向下右" } else if dx < 0 && dy < 0 { "斜向上左" } else { "斜向下左" };
    let dist = dx.abs().max(dy.abs());
    let mut s = format!("{} {} · {}{} 格", SEAT_NAME[m.seat as usize], name, if m.code == 6 { "" } else { dir }, dist);
    if let Some(d) = &m.def { s.push_str(&format!(" · {}（{} {}）", res, SEAT_NAME[d.seat as usize], UNI_NAME[d.typ as usize])); }
    else if m.code != 0 { s.push_str(&format!(" · {}", res)); }
    let _ = g; s
}

pub fn end_text(g: &Game) -> String {
    let e = &g.end;
    let wn = || e.winners.as_ref().map(|w| w.iter().map(|&s| SEAT_NAME.get(s as usize).copied().unwrap_or("?")).collect::<Vec<_>>().join(" + ") + " 胜").unwrap_or_default();
    match e.kind.as_str() {
        "flag" => format!("扛旗终局：{} 扛旗，{}", e.winner_seat.map(|s| SEAT_NAME[s as usize]).unwrap_or("?"), wn()),
        "normal" => if e.winners.is_some() { format!("常规结束：{}", wn()) } else { "常规结束".into() },
        "draw" => "和棋".into(), "forcequit" => "强退".into(),
        "reqquit" => format!("请求退出{}{}", e.quit_seat.map(|s| format!("（{}）", SEAT_NAME[s as usize])).unwrap_or_default(), if e.winners.is_some() { format!("，{}", wn()) } else { String::new() }),
        "quit8" => format!("退出判负{}{}", e.quit_seat.map(|s| format!("（{}）", SEAT_NAME[s as usize])).unwrap_or_default(), if e.winners.is_some() { format!("，{}", wn()) } else { String::new() }),
        "partial" => format!("部分解析（第{}条：{}）", e.at.unwrap_or(0), e.reason.clone().unwrap_or_default()),
        "end" => "记录走完（未见明确终局事件）".into(),
        _ => "无终局事件".into(),
    }
}

// ---------------- Standard board topology ----------------
#[derive(Deserialize)]
struct RawCell { id: String, #[serde(rename = "type")] typ: String, owner: i32, x: i32, y: i32 }
#[derive(Deserialize)]
struct RawEdge { a: String, b: String, kind: String }
#[derive(Deserialize)]
struct RawBoard { cells: Vec<RawCell>, edges: Vec<RawEdge>, idx: HashMap<String, usize>, turns: HashMap<String, HashMap<String, String>> }

#[derive(Clone, Debug, Default)]
pub struct Node {
    pub r: i32, pub c: i32, pub roads: Vec<usize>, pub rails: Vec<usize>,
    pub camp: bool, pub hq: bool, pub center: bool, pub station: bool, pub fi: i32, pub kind: String,
}
pub struct BoardModel {
    pub nodes: Vec<Option<Node>>, // by key r*17+c
    pub camp_keys: HashSet<usize>, pub hq_keys: HashSet<usize>, pub center_keys: HashSet<usize>,
    pub turns: Vec<HashMap<String, String>>, pub fi_count: usize,
}

impl BoardModel {
    pub fn load() -> &'static BoardModel {
        static M: OnceLock<BoardModel> = OnceLock::new();
        M.get_or_init(|| {
            let raw: RawBoard = serde_json::from_str(include_str!("../assets/board4p.json")).expect("board4p.json");
            let mut nodes: Vec<Option<Node>> = vec![None; 289];
            let mut camp_keys = HashSet::new(); let mut hq_keys = HashSet::new(); let mut center_keys = HashSet::new();
            let mut fi_of_key = vec![usize::MAX; 289];
            for (i, c) in raw.cells.iter().enumerate() {
                let r = c.y - 1; let cc = c.x - 1; let k = (r * 17 + cc) as usize;
                let nd = nodes[k].get_or_insert_with(Node::default);
                nd.r = r; nd.c = cc; nd.fi = i as i32; nd.kind = c.typ.clone();
                if c.owner < 0 { nd.center = true; center_keys.insert(k); }
                if c.typ == "camp" { nd.camp = true; camp_keys.insert(k); }
                if c.typ == "hq" { nd.hq = true; hq_keys.insert(k); }
                if c.typ == "station" { nd.station = true; }
                fi_of_key[k] = i;
            }
            for e in &raw.edges {
                let ia = *raw.idx.get(&e.a).unwrap_or(&usize::MAX); let ib = *raw.idx.get(&e.b).unwrap_or(&usize::MAX);
                if ia == usize::MAX || ib == usize::MAX { continue; }
                let ca = &raw.cells[ia]; let cb = &raw.cells[ib];
                let ka = ((ca.y - 1) * 17 + (ca.x - 1)) as usize; let kb = ((cb.y - 1) * 17 + (cb.x - 1)) as usize;
                let is_rail = e.kind == "rail";
                for (x, y) in [(ka, kb), (kb, ka)] {
                    if let Some(nd) = nodes[x].as_mut() {
                        if is_rail { nd.roads.retain(|&z| z != y); if !nd.rails.contains(&y) { nd.rails.push(y); } }
                        else { nd.rails.retain(|&z| z != y); if !nd.roads.contains(&y) { nd.roads.push(y); } }
                    }
                }
            }
            let mut turns: Vec<HashMap<String, String>> = vec![HashMap::new(); raw.cells.len()];
            for (k, v) in &raw.turns { if let Ok(i) = k.parse::<usize>() { if i < turns.len() { turns[i] = v.clone(); } } }
            BoardModel { nodes, camp_keys, hq_keys, center_keys, turns, fi_count: raw.cells.len() }
        })
    }
    pub fn node(&self, k: usize) -> Option<&Node> { self.nodes.get(k).and_then(|x| x.as_ref()) }
}

#[derive(Clone, Debug, Serialize)]
pub struct Target { pub r: i32, pub c: i32, pub cap_id: Option<i32> }

pub fn legal_targets(st: &State, seat: i32, fr: i32, fc: i32) -> Vec<Target> {
    let model = BoardModel::load();
    let from_k = (fr * 17 + fc) as usize;
    if model.hq_keys.contains(&from_k) { return vec![]; }
    let pid = match st.grid.get(from_k).copied().flatten() { Some(x) => x, None => return vec![] };
    let src = &st.pieces[pid];
    if src.seat != seat || src.dead { return vec![]; }
    if src.typ == 11 || src.typ == 12 { return vec![]; }
    let orig = match model.node(from_k) { Some(n) => n, None => return vec![] };
    let is_gb = src.typ == 9;
    let mut out: HashMap<usize, Option<i32>> = HashMap::new();
    let can_land = |k: usize| -> Result<Option<i32>, ()> {
        match st.grid.get(k).copied().flatten() {
            None => Ok(None),
            Some(tid) => { let tp = &st.pieces[tid];
                if tp.seat == seat { return Err(()); }
                if model.node(k).map(|n| n.camp).unwrap_or(false) { return Err(()); }
                Ok(Some(tp.id))
            }
        }
    };
    let mut add_if = |k: usize, out: &mut HashMap<usize, Option<i32>>| {
        if let Ok(cap) = can_land(k) { out.insert(k, cap); }
    };
    let mut adj: HashSet<usize> = HashSet::new();
    for &k in &orig.roads { adj.insert(k); } for &k in &orig.rails { adj.insert(k); }
    for k in adj { add_if(k, &mut out); }
    let mut seen_path: HashSet<(usize, usize, usize)> = HashSet::new();
    fn rail_dfs(cur_k: usize, prev_k: Option<usize>, is_gb: bool, seat: i32, st: &State, model: &BoardModel, out: &mut HashMap<usize, Option<i32>>, seen: &mut HashSet<(usize, usize, usize)>) {
        let cur = match model.node(cur_k) { Some(n) => n, None => return };
        if cur.rails.is_empty() { return; }
        let neighbors = cur.rails.clone();
        for nb in neighbors {
            if Some(nb) == prev_k { continue; }
            if let Some(pk) = prev_k {
                // 铁路规则：非工兵只能沿直线继续前进（同一直线可走任意步），不能拐弯；
                // 工兵可在铁路上任意转弯。棋盘数据未提供拐点表，这里按前后两段是否共线判定直行。
                if !is_gb {
                    let straight = match (model.node(pk), model.node(nb)) {
                        (Some(p), Some(n)) => {
                            let (dr1, dc1) = (cur.r - p.r, cur.c - p.c);
                            let (dr2, dc2) = (n.r - cur.r, n.c - cur.c);
                            dr1 * dc2 == dc1 * dr2
                        }
                        _ => false,
                    };
                    if !straight { continue; }
                }
            }
            // can_land
            let land_cap = match st.grid.get(nb).copied().flatten() {
                None => Ok(None),
                Some(tid) => { let tp = &st.pieces[tid]; if tp.seat == seat { Err(()) } else if model.node(nb).map(|n| n.camp).unwrap_or(false) { Err(()) } else { Ok(Some(tp.id)) } }
            };
            if land_cap.is_err() { continue; }
            out.insert(nb, land_cap.ok().flatten());
            if land_cap.ok().flatten().is_some() { continue; }
            if !seen.insert((prev_k.unwrap_or(999), cur_k, nb)) { continue; }
            if is_gb {
                let land_node = match model.node(nb) { Some(n) => n, None => continue };
                let mut nb_adj: HashSet<usize> = HashSet::new();
                for &x in &land_node.roads { nb_adj.insert(x); } for &x in &land_node.rails { nb_adj.insert(x); }
                for x in nb_adj {
                    if x == cur_k { continue; }
                    let ok = match st.grid.get(x).copied().flatten() {
                        None => true,
                        Some(tid) => { let tp = &st.pieces[tid]; tp.seat != seat && !model.node(x).map(|n| n.camp).unwrap_or(false) }
                    };
                    if ok { out.entry(x).or_insert(st.grid.get(x).copied().flatten().map(|tid| st.pieces[tid].id)); }
                }
            }
            rail_dfs(nb, Some(cur_k), is_gb, seat, st, model, out, seen);
        }
    }
    if !orig.rails.is_empty() { rail_dfs(from_k, None, is_gb, seat, st, model, &mut out, &mut seen_path); }
    let mut res: Vec<Target> = out.into_iter().map(|(k, cap)| Target { r: (k / 17) as i32, c: (k % 17) as i32, cap_id: cap }).collect();
    res.sort_by_key(|t| (t.r, t.c));
    res
}

pub fn battle_outcome(src_type: i32, tgt_type: Option<i32>, tgt_seat: i32) -> (i32, Option<DefPiece>) {
    let tt = match tgt_type { None => return (0, None), Some(t) => t };
    if tt == 12 { return (6, Some(DefPiece { seat: tgt_seat, typ: 12 })); }
    if src_type == 10 || tt == 10 { return (3, Some(DefPiece { seat: tgt_seat, typ: tt })); }
    if tt == 11 { return (if src_type == 9 { 4 } else { 5 }, Some(DefPiece { seat: tgt_seat, typ: 11 })); }
    let power = |x: i32| -> i32 { match x { 1 => 9, 2 => 8, 3 => 7, 4 => 6, 5 => 5, 6 => 4, 7 => 3, 8 => 2, 9 => 0, _ => 0 } };
    let pa = power(src_type); let pb = power(tt);
    let code = if pa > pb { 1 } else if pa < pb { 2 } else { 3 };
    (code, Some(DefPiece { seat: tgt_seat, typ: tt }))
}

pub fn detect_four_mode(g: &Game) -> String {
    for m in &g.moves { if let Some(d) = &m.def { if (m.seat + 2) % 4 == d.seat { return "chaos".into(); } } }
    "allies".into()
}

pub fn next_alive_seat(seat: i32, st: &State) -> i32 {
    for d in 1..=4 { let s = (seat + d) % 4; if st.status[s as usize] == "alive" { return s; } }
    seat
}
