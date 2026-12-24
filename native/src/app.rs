use crate::engine_host::{EngineHost, EngineResult};
use crate::model::*;
use eframe::egui::{self, Align, Align2, Color32, CornerRadius, FontId, Frame, Layout, Margin, Pos2, Rect, RichText, ScrollArea, Sense, Stroke, StrokeKind, TextureHandle, TextureOptions, Ui, UiBuilder, Vec2};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

// ---------------- palette ----------------
pub const C_BG: Color32 = Color32::from_rgb(0xf1, 0xed, 0xe4);
pub const C_TOP: Color32 = Color32::from_rgb(0xf6, 0xf2, 0xe9);
pub const C_PANEL: Color32 = Color32::from_rgb(255, 253, 248);
pub const C_INK: Color32 = Color32::from_rgb(34, 40, 52);
pub const C_MUTED: Color32 = Color32::from_rgb(124, 131, 144);
pub const C_FAINT: Color32 = Color32::from_rgb(166, 169, 175);
pub const C_LINE: Color32 = Color32::from_rgb(224, 217, 203);
pub const C_SOFT: Color32 = Color32::from_rgb(247, 243, 235);
pub const C_NAVY: Color32 = Color32::from_rgb(27, 35, 51);
pub const C_NAVY2: Color32 = Color32::from_rgb(43, 52, 70);
pub const C_GOLD: Color32 = Color32::from_rgb(226, 176, 85);
pub const C_GOLD_LIGHT: Color32 = Color32::from_rgb(250, 236, 207);
pub const C_GOLD_DARK: Color32 = Color32::from_rgb(138, 92, 25);
pub const C_ORANGE: Color32 = Color32::from_rgb(222, 130, 45);
pub const C_GREEN: Color32 = Color32::from_rgb(51, 138, 98);
pub const C_BLUE: Color32 = Color32::from_rgb(54, 105, 178);
pub const C_RED: Color32 = Color32::from_rgb(196, 68, 54);

fn seat_color(seat: i32) -> Color32 {
    let v = SEAT_COLOR[seat.clamp(0, 3) as usize];
    Color32::from_rgb(((v >> 16) & 255) as u8, ((v >> 8) & 255) as u8, (v & 255) as u8)
}
fn seat_tint(seat: i32) -> Color32 {
    let v = SEAT_TINT[seat.clamp(0, 3) as usize];
    Color32::from_rgb(((v >> 16) & 255) as u8, ((v >> 8) & 255) as u8, (v & 255) as u8)
}
fn cas_bg(seat: i32) -> Color32 { match seat { 0 => Color32::from_rgb(255, 238, 228), 1 => Color32::from_rgb(243, 236, 252), 2 => Color32::from_rgb(233, 245, 239), _ => Color32::from_rgb(235, 240, 250) } }
fn cas_border(seat: i32) -> Color32 { match seat { 0 => Color32::from_rgb(224, 182, 140), 1 => Color32::from_rgb(192, 174, 222), 2 => Color32::from_rgb(169, 203, 185), _ => Color32::from_rgb(168, 190, 223) } }
fn cas_text(seat: i32) -> Color32 { match seat { 0 => Color32::from_rgb(178, 90, 30), 1 => Color32::from_rgb(91, 59, 143), 2 => Color32::from_rgb(44, 107, 82), _ => Color32::from_rgb(47, 93, 158) } }

// ---------------- persistence ----------------
#[derive(Serialize, Deserialize, Default, Clone)]
struct GameMeta { #[serde(default)] tags: Vec<String>, #[serde(default)] note: String, #[serde(default)] variations: Vec<Branch>, #[serde(default)] marks: Vec<i32> }

pub fn data_dir() -> PathBuf {
    #[cfg(windows)]
    {
        let base = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("."));
        base.join("FenghuoReplay").join("v4")
    }
    #[cfg(not(windows))]
    {
        let base = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("."));
        base.join(".local/share/FenghuoReplay/v4")
    }
}
fn lib_dir() -> PathBuf { data_dir().join("library") }
fn meta_dir() -> PathBuf { data_dir().join("meta") }
fn ensure_dirs() { let _ = std::fs::create_dir_all(lib_dir()); let _ = std::fs::create_dir_all(meta_dir()); }
fn fnv_key(bytes: &[u8], name: &str) -> String {
    let mut h: u64 = 0xcbf29ce484222325;
    for &b in bytes.iter().step_by((bytes.len() / 4096).max(1)) { h ^= b as u64; h = h.wrapping_mul(0x100000001b3); }
    for b in name.as_bytes() { h ^= *b as u64; h = h.wrapping_mul(0x100000001b3); }
    format!("{:016x}", h)
}
fn meta_path(key: &str) -> PathBuf { meta_dir().join(format!("{}.json", key)) }
fn load_meta(key: &str) -> GameMeta { std::fs::read_to_string(meta_path(key)).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default() }
fn save_meta(key: &str, meta: &GameMeta) { ensure_dirs(); if let Ok(s) = serde_json::to_string_pretty(meta) { let _ = std::fs::write(meta_path(key), s); } }

fn open_file_dialog(multi: bool) -> Vec<PathBuf> {
    #[cfg(windows)]
    {
        let d = rfd::FileDialog::new().add_filter("军棋棋谱 (*.jqh, *.jgs)", &["jqh", "jgs", "JQH", "JGS"]).set_title("选择军棋棋谱");
        let r = if multi { d.pick_files() } else { d.pick_file().map(|p| vec![p]) };
        return r.unwrap_or_default();
    }
    #[cfg(not(windows))]
    { let _ = multi; vec![] }
}

// ---------------- variation & engine jobs ----------------
#[derive(Clone, Debug)]
struct Variation {
    active: bool,
    base_step: usize,
    initial_seat: i32,
    next_seat: i32,
    human_seat: i32,
    moves: Vec<Move>,
    ended: bool,
    selected: Option<(i32, i32)>,
    legal: Vec<Target>,
    thinking: bool,
    auto_running: bool,
    auto_stop: bool,
    auto_moved: usize,
    branch_id: Option<String>,
    created: bool,
    notice: String,
}
#[derive(Clone, Debug)]
struct PendingJob {
    request_id: u64,
    seat: i32,
    auto_mode: bool,
}
#[derive(Clone, Copy, PartialEq, Eq)]
enum Modal { None, Switch, KeyTurns, Note, Help, About }
#[derive(Clone, Copy, PartialEq, Eq)]
enum FilterEnd { All, Finished, Partial }

#[derive(Clone, Debug)]
struct MoveAnim {
    step: usize, from: (i32, i32), to: (i32, i32), seat: i32, typ: i32, code: i32,
    def: Option<DefPiece>, started: Instant, dur_ms: f32,
}

#[derive(Clone, Debug)]
struct Hint { step: usize, kind: u8, typ: String, seat: i32, detail: String }

#[derive(Clone, Copy, Debug)]
struct CasHit { seat: i32, id: i32, typ: i32 }

#[derive(Clone, Debug)]
struct CasMenu { pos: Pos2, hit: CasHit, death_step: usize, var_mode: bool, opened: Instant }

fn is_enemy_seat(a: i32, b: i32) -> bool { a != b && (a + 2) % 4 != b }

fn analyze_hints(g: &Game) -> Vec<Hint> {
    let n = g.moves.len(); if n == 0 { return vec![]; }
    let model = BoardModel::load();
    let mut states: Vec<State> = Vec::with_capacity(n + 1);
    for k in 0..=n { states.push(compute_state(g, k)); }
    let mut out: Vec<Hint> = Vec::new();
    fn add_hint(out: &mut Vec<Hint>, step: usize, kind: u8, typ: &str, seat: i32, detail: String) {
        if !out.iter().any(|h| h.step == step && h.kind == kind && h.typ == typ) {
            out.push(Hint { step, kind, typ: typ.to_string(), seat, detail });
        }
    }
    for i in 0..n {
        let m = &g.moves[i]; let step = i + 1; let before = &states[i]; let after = &states[i + 1];
        let pid = match before.grid.get((m.fy * 17 + m.fx) as usize).copied().flatten() { Some(x) => x, None => continue };
        let mover = &before.pieces[pid]; if mover.dead { continue; }
        let tkey = (m.ty * 17 + m.tx) as usize;
        let tid = before.grid.get(tkey).copied().flatten();
        let target = tid.map(|t| &before.pieces[t]);
        let from_camp = model.camp_keys.contains(&((m.fy * 17 + m.fx) as usize));
        let next_m = if i + 1 < n { Some(&g.moves[i + 1]) } else { None };
        let helper = (m.seat + 2) % 4;
        let def = m.def.as_ref();

        // ---------- 失误 / 漏着 ----------
        let mut miss: Option<(&str, String)> = None;
        if mover.typ >= 1 && mover.typ <= 3 && m.code == 2 && def.map(|d| d.typ >= 4 && d.typ <= 9).unwrap_or(false) {
            let d = def.unwrap();
            miss = Some(("大子白送", format!("{}{}主动被{}{}吃掉，没有换回等价子", SEAT_NAME[m.seat as usize], UNI_NAME[mover.typ as usize], SEAT_NAME[d.seat as usize], UNI_NAME[d.typ as usize])));
        }
        if miss.is_none() && mover.typ == 10 && m.code == 3 && def.map(|d| d.typ >= 5 || d.typ == 11).unwrap_or(false) {
            let d = def.unwrap();
            miss = Some(("炸弹浪费", format!("炸弹只炸掉{}{}，交换明显吃亏", SEAT_NAME[d.seat as usize], UNI_NAME[d.typ as usize])));
        }
        if mover.typ <= 3 && ((m.code == 5 && def.map(|d| d.typ == 11).unwrap_or(false)) || (m.code == 3 && def.map(|d| d.typ == 10).unwrap_or(false))) {
            miss = Some(("大子踩雷撞弹", format!("{}{}", UNI_NAME[mover.typ as usize], if m.code == 5 { "主动踩地雷阵亡" } else { "主动撞炸弹同归于尽" })));
        }
        if miss.is_none() && mover.typ == 9 && m.code == 2 {
            miss = Some(("关键子白丢", "工兵无谓被吃，损失排雷与偷旗的关键子".to_string()));
        }
        if miss.is_none() && m.code == 2 {
            let mut movable = 0; let mut has_flag = false;
            for p in &before.pieces { if !p.alive || p.dead || p.seat != m.seat { continue; } if p.typ == 12 { has_flag = true; } if p.typ != 11 && p.typ != 12 { movable += 1; } }
            if has_flag && movable <= 1 { miss = Some(("关键子白丢", format!("最后能守旗的{}阵亡，己方已无子可动", UNI_NAME[mover.typ as usize]))); }
        }
        if miss.is_none() && from_camp && m.code == 2 {
            if let Some(d) = def { miss = Some(("走出安全格", format!("主动离开行营，马上被{}{}吃掉", SEAT_NAME[d.seat as usize], UNI_NAME[d.typ as usize]))); }
        }
        if miss.is_none() && from_camp && m.code == 0 {
            if let Some(nm) = next_m {
                if nm.seat != m.seat && nm.ty == m.ty && nm.tx == m.tx && (nm.code == 1 || nm.code == 3 || nm.code == 4 || nm.code == 6) {
                    miss = Some(("走出安全格", format!("主动离开行营，下一步马上被{}吃掉", SEAT_NAME[nm.seat as usize])));
                }
            }
        }
        if miss.is_none() && m.code == 6 && def.map(|d| d.typ == 12).unwrap_or(false) {
            let how = if mover.typ == 9 { "工兵偷旗" } else if mover.typ <= 3 { "大子偷旗" } else { "被扛旗" };
            miss = Some(("军旗失守", format!("没防住{}{}，{}成功", SEAT_NAME[m.seat as usize], UNI_NAME[mover.typ as usize], how)));
        }
        if miss.is_none() && m.code == 4 && def.map(|d| d.typ == 11).unwrap_or(false) {
            let def_seat = def.unwrap().seat;
            for jj in i + 1..n.min(i + 7) {
                let mj = &g.moves[jj];
                if mj.code == 6 && mj.def.as_ref().map(|d| d.seat == def_seat).unwrap_or(false) && (mj.seat == m.seat || (mj.seat + 2) % 4 == m.seat) {
                    miss = Some(("军旗失守", format!("地雷被排掉后没有补防，{} 步后军旗被扛", jj - i))); break;
                }
            }
        }
        if let Some((t, d)) = miss { add_hint(&mut out, step, 2, t, m.seat, d); }

        // ---------- 妙手 / 好棋 ----------
        let mut good: Option<(&str, String)> = None;
        if mover.typ == 10 && m.code == 3 && def.map(|d| d.typ == 1 || d.typ == 2).unwrap_or(false) {
            let d = def.unwrap();
            good = Some(("炸弹换大子", format!("一枚炸弹换掉{}{}，交换明显赚", SEAT_NAME[d.seat as usize], UNI_NAME[d.typ as usize])));
        }
        if good.is_none() && mover.typ == 9 && (m.code == 4 || m.code == 6) {
            if m.code == 4 {
                let fseat = def.map(|d| d.seat).unwrap_or(-1); let mut flag_soon = false;
                for fj in i + 1..n.min(i + 7) {
                    let fm = &g.moves[fj];
                    if fm.code == 6 && fm.def.as_ref().map(|d| d.seat == fseat).unwrap_or(false) && (fm.seat == m.seat || (fm.seat + 2) % 4 == m.seat) { flag_soon = true; break; }
                }
                good = Some(("工兵立功", format!("排掉{}地雷{}", SEAT_NAME[fseat as usize], if flag_soon { "，打开旗路" } else { "" })));
            } else { good = Some(("工兵立功", "工兵扛旗成功".to_string())); }
        }
        if good.is_none() && m.code == 0 && mover.typ >= 5 && i + 2 < n {
            if let Some(nm) = next_m {
                let same_place = nm.ty == m.ty && nm.tx == m.tx;
                let loses_to_someone = nm.def.as_ref().map(|d| d.seat == m.seat).unwrap_or(false) && same_place && (nm.code == 1 || nm.code == 4 || nm.code == 6) && nm.typ <= 3;
                if loses_to_someone {
                    let n2 = &g.moves[i + 2];
                    if (n2.seat == m.seat || n2.seat == helper) && n2.ty == nm.ty && n2.tx == nm.tx {
                        let (c3, _) = battle_outcome(n2.typ, Some(nm.typ), nm.seat);
                        if c3 == 1 || c3 == 3 || c3 == 4 || c3 == 6 {
                            good = Some(("弃子诱敌", format!("故意送{}，引对方{}进入埋伏，第{}步反吃", UNI_NAME[mover.typ as usize], UNI_NAME[nm.typ as usize], i + 3)));
                        }
                    }
                }
            }
        }
        if good.is_none() && i > 0 {
            let pm = &g.moves[i - 1];
            if pm.seat != m.seat && pm.typ <= 3 && (pm.code == 1 || pm.code == 4 || pm.code == 6) && m.ty == pm.ty && m.tx == pm.tx {
                let (c4, _) = battle_outcome(mover.typ, Some(pm.typ), pm.seat);
                if c4 == 1 || c4 == 3 || c4 == 4 || c4 == 6 { good = Some(("反吃截杀", format!("对方{}刚吃子，立刻用{}反吃", UNI_NAME[pm.typ as usize], UNI_NAME[mover.typ as usize]))); }
            }
        }
        if good.is_none() && i > 0 {
            let pm2 = &g.moves[i - 1];
            if let Some(pdef) = pm2.def.as_ref() {
                if pm2.seat != m.seat && (pdef.seat == m.seat || pdef.seat == helper) && pm2.ty == m.ty && pm2.tx == m.tx && (pm2.code == 4 || (pm2.code == 1 && pdef.typ <= 4) || pdef.typ == 12) {
                    let (c5, _) = battle_outcome(mover.typ, Some(pm2.typ), pm2.seat);
                    if c5 == 1 || c5 == 3 || c5 == 4 || c5 == 6 {
                        good = Some(("关键防守", format!("{}{}{}", if pdef.seat == m.seat { "及时回防，吃掉" } else { "为对家拦住" }, SEAT_NAME[pm2.seat as usize], UNI_NAME[pm2.typ as usize])));
                    }
                }
            }
        }
        if good.is_none() && mover.typ <= 3 && m.code == 6 && def.is_some() {
            let d = def.unwrap(); good = Some(("大子突破", format!("{}直取{}军旗", UNI_NAME[mover.typ as usize], SEAT_NAME[d.seat as usize])));
        }
        if good.is_none() && mover.typ <= 3 && m.code == 1 {
            for nx in i + 1..n.min(i + 5) {
                let nmv = &g.moves[nx];
                if nmv.seat == m.seat && nmv.typ == mover.typ && nmv.fy == m.ty && nmv.fx == m.tx && (nmv.code == 1 || nmv.code == 4 || nmv.code == 6) {
                    good = Some(("大子突破", format!("{}连续吃子，撕开防线", UNI_NAME[mover.typ as usize]))); break;
                }
            }
        }
        if good.is_none() {
            if mover.typ <= 3 && from_camp && (m.code == 1 || m.code == 6 || m.code == 4) {
                good = Some(("铁路、行营奇袭", format!("行营藏{}，突然出击", UNI_NAME[mover.typ as usize])));
            } else if mover.typ == 9 && (m.ty - m.fy).abs() > 1 && (m.tx - m.fx).abs() > 1 && (m.ty - m.fy).abs() != (m.tx - m.fx).abs() {
                good = Some(("铁路、行营奇袭", "工兵在铁路上拐弯奇袭".to_string()));
            }
        }
        if good.is_none() {
            for ss in 0..4usize {
                if ss as i32 == m.seat || ss as i32 == helper { continue; }
                if before.status[ss] == "alive" && after.status[ss] == "stuck" { good = Some(("双威胁、困毙", format!("把{}封死到无子可动", SEAT_NAME[ss]))); break; }
            }
        }
        if good.is_none() {
            let ftg = legal_targets(after, m.seat, m.ty, m.tx);
            let mut flag_n = 0; let mut threat_seats: HashSet<i32> = HashSet::new(); let mut other = 0;
            let mut flag_threat: HashSet<i32> = HashSet::new();
            for tv in &ftg {
                let Some(cid) = tv.cap_id else { continue };
                let tpx = &after.pieces[cid as usize];
                if tpx.dead || !is_enemy_seat(m.seat, tpx.seat) { continue; }
                let (tb, _) = battle_outcome(mover.typ, Some(tpx.typ), tpx.seat);
                let win = tb == 1 || tb == 4 || tb == 6 || (tb == 3 && (mover.typ == 10 || tpx.typ == 10));
                if !win { continue; }
                if tpx.typ == 12 { flag_threat.insert(tpx.seat); }
                else if tpx.typ >= 1 && tpx.typ <= 3 { threat_seats.insert(tpx.seat); }
                else { other += 1; }
            }
            flag_n = flag_threat.len();
            let big_n = threat_seats.len();
            if flag_n > 0 && (big_n > 0 || other > 0 || flag_n > 1 || big_n + flag_n > 1) {
                good = Some(("双威胁、困毙", "同时威胁军旗与主力，对手顾不过来".to_string()));
            } else if big_n >= 2 {
                good = Some(("双威胁、困毙", "同时威胁两家主力，形成双杀".to_string()));
            }
        }
        if let Some((t, d)) = good { add_hint(&mut out, step, 1, t, m.seat, d); }
    }
    out.sort_by(|a, b| a.step.cmp(&b.step).then(if a.kind == 2 { std::cmp::Ordering::Less } else { std::cmp::Ordering::Greater }));
    out
}

pub struct ReplayApp {
    games: Vec<Game>,
    current: Option<usize>,
    step: usize,
    rot: i32,
    reveal: [bool; 4],
    left_collapsed: bool,
    right_collapsed: bool,
    playing: bool,
    play_anim: bool,
    speed_idx: usize,
    speed_menu_open: bool,
    next_play_at: Instant,
    toast: Option<(String, Instant)>,
    modal: Modal,
    modal_clicked: Option<usize>,
    search: String,
    end_filter: FilterEnd,
    marks: HashSet<i32>,
    var: Option<Variation>,
    engine_host: EngineHost,
    pending: Option<PendingJob>,
    var_engine: String,
    engine_menu_open: bool,
    hover_node: Option<usize>,
    scroll_to_step: Option<usize>,
    tex_logo: Option<TextureHandle>,
    note_buf: String,
    tags_buf: String,
    key_steps_modal: Vec<(usize, String, String)>,
    hints: Vec<Hint>,
    hints_key: String,
    anim: Option<MoveAnim>,
    cas_menu: Option<CasMenu>,
    cas_hold: Option<(CasHit, Instant)>,
    compact: bool,
    _last_size: Vec2,
}

impl ReplayApp {
    pub fn new(cc: &eframe::CreationContext<'_>, initial_files: Vec<String>) -> Self {
        setup_style(&cc.egui_ctx);
        let tex_logo = None;
        ensure_dirs();
        let mut games = load_library();
        let mut app = ReplayApp {
            games: Vec::new(), current: None, step: 0, rot: 0, reveal: [false; 4], left_collapsed: false, right_collapsed: false,
            playing: false, play_anim: true, speed_idx: 3, speed_menu_open: false, next_play_at: Instant::now(), toast: None, modal: Modal::None, modal_clicked: None,
            search: String::new(), end_filter: FilterEnd::All, marks: HashSet::new(), var: None, engine_host: EngineHost::start(), pending: None,
            var_engine: "council".into(), engine_menu_open: false, hover_node: None, scroll_to_step: None, tex_logo, note_buf: String::new(), tags_buf: String::new(),
            key_steps_modal: Vec::new(), hints: Vec::new(), hints_key: String::new(), anim: None, cas_menu: None, cas_hold: None, compact: false, _last_size: Vec2::ZERO,
        };
        app.games = std::mem::take(&mut games);
        for f in initial_files {
            if let Ok(bytes) = std::fs::read(&f) {
                let name = Path::new(&f).file_name().and_then(|x| x.to_str()).unwrap_or("棋谱").to_string();
                let _ = app.import_bytes(&bytes, &name, false);
            }
        }
        if app.current.is_none() && !app.games.is_empty() { app.select_game(0); }
        app
    }

    fn toast(&mut self, s: impl Into<String>) { self.toast = Some((s.into(), Instant::now())); }

    fn import_bytes(&mut self, bytes: &[u8], filename: &str, select: bool) -> Result<usize, String> {
        let key = fnv_key(bytes, filename);
        if let Some(idx) = self.games.iter().position(|g| g.key == key) {
            if select { self.select_game(idx); }
            return Ok(idx);
        }
        let mut g = parse_auto(bytes, filename, &key)?;
        let meta = load_meta(&key);
        g.user_tags = meta.tags; g.user_note = meta.note; g.variations = meta.variations;
        let ext = if g.format == "jqh" { "jqh" } else { "jgs" };
        let dest = lib_dir().join(format!("{}.{}", key, ext));
        if !dest.exists() { let _ = std::fs::write(&dest, bytes); }
        self.games.push(g);
        let idx = self.games.len() - 1;
        if select { self.select_game(idx); }
        Ok(idx)
    }

    fn import_paths(&mut self, paths: Vec<PathBuf>) {
        let mut ok = 0usize; let mut errs = Vec::new(); let mut last_idx = None;
        for p in paths {
            let name = p.file_name().and_then(|x| x.to_str()).unwrap_or("棋谱").to_string();
            match std::fs::read(&p).map_err(|e| e.to_string()).and_then(|b| self.import_bytes(&b, &name, false)) {
                Ok(i) => { ok += 1; last_idx = Some(i); }
                Err(e) => errs.push(format!("{}：{}", name, e)),
            }
        }
        if let Some(i) = last_idx { self.select_game(i); }
        if ok > 0 && errs.is_empty() { self.toast(format!("已导入 {} 局棋谱", ok)); }
        else if ok > 0 { self.toast(format!("已导入 {} 局，{} 局失败：{}", ok, errs.len(), errs.first().cloned().unwrap_or_default())); }
        else if let Some(e) = errs.first() { self.toast(format!("导入失败：{}", e)); }
    }

    fn select_game(&mut self, idx: usize) {
        if idx >= self.games.len() { return; }
        self.current = Some(idx); self.step = 0; self.playing = false; self.var = None; self.pending = None; self.rot = 0; self.reveal = [false; 4];
        self.marks = load_meta(&self.games[idx].key).marks.into_iter().collect();
        self.scroll_to_step = Some(0);
        self.toast(format!("已载入：{}", self.games[idx].title));
    }

    fn cur_game(&self) -> Option<&Game> { self.current.and_then(|i| self.games.get(i)) }
    fn save_current_meta(&mut self) {
        let Some(i) = self.current else { return }; let g = &self.games[i];
        let meta = GameMeta { tags: g.user_tags.clone(), note: g.user_note.clone(), variations: g.variations.clone(), marks: self.marks.iter().copied().collect() };
        save_meta(&g.key, &meta);
    }

    fn state_for_display(&self, g: &Game) -> State {
        if let Some(v) = &self.var { if v.active { return self.var_state(g, v); } }
        compute_state(g, self.step)
    }
    fn var_game(&self, g: &Game, v: &Variation) -> Game {
        let mut vg = g.clone();
        let mut ms = g.moves[..v.base_step.min(g.moves.len())].to_vec();
        ms.extend(v.moves.clone());
        vg.moves = ms;
        vg
    }
    fn var_state(&self, g: &Game, v: &Variation) -> State { compute_var_state_for(g, v.base_step, &v.moves) }

    fn next_original_seat(&self, g: &Game) -> Option<i32> {
        if self.step < g.moves.len() { Some(g.moves[self.step].seat) } else { None }
    }

    fn start_variation(&mut self, game: &Game, base: usize) {
        self.playing = false;
        let base = base.min(game.moves.len());
        let st0 = compute_state(game, base);
        let initial = if base < game.moves.len() { game.moves[base].seat } else if base > 0 { next_alive_seat(game.moves[base - 1].seat, &st0) } else { 0 };
        let bottom_seat = self.rot.rem_euclid(4);
        self.var = Some(Variation {
            active: true, base_step: base, initial_seat: initial, next_seat: initial, human_seat: bottom_seat, moves: vec![],
            ended: false, selected: None, legal: vec![], thinking: false, auto_running: false, auto_stop: false, auto_moved: 0,
            branch_id: None, created: false, notice: format!("推演乾坤：点击{}棋子选择走法", SEAT_NAME[initial as usize]),
        });
        self.step = base;
        self.toast(format!("推演乾坤：点击{}棋子选择走法", SEAT_NAME[initial as usize]));
    }
    fn exit_variation(&mut self) { self.var = None; self.pending = None; self.toast("已退出推演乾坤，回到原棋谱"); }

    fn apply_var_move(&mut self, g: &Game, from: (i32, i32), to: (i32, i32)) -> bool {
        let Some(v0) = self.var.as_ref().cloned() else { return false };
        let st = compute_var_state_for(g, v0.base_step, &v0.moves);
        if !legal_targets(&st, v0.next_seat, from.0, from.1).iter().any(|t| t.r == to.0 && t.c == to.1) { return false; }
        let pid = match st.grid.get((from.0 * 17 + from.1) as usize).copied().flatten() { Some(x) => x, None => return false };
        let src = &st.pieces[pid];
        if src.seat != v0.next_seat { return false; }
        let tid = st.grid.get((to.0 * 17 + to.1) as usize).copied().flatten();
        let tgt = tid.map(|i| &st.pieces[i]);
        if let Some(t) = tgt { if t.seat == src.seat { return false; } }
        let (code, def) = battle_outcome(src.typ, tgt.map(|t| t.typ), tgt.map(|t| t.seat).unwrap_or(-1));
        let m = Move { rec: (v0.base_step + v0.moves.len()) as i32, seat: v0.next_seat, typ: src.typ, fy: from.0, fx: from.1, ty: to.0, tx: to.1, code, def: def.clone(), var: true };
        let desc = friendly_move(g, &m);
        let mut nmoves = v0.moves.clone(); nmoves.push(m);
        let nst = compute_var_state_for(g, v0.base_step, &nmoves);
        let mut ended = code == 6;
        let mut next_seat = v0.next_seat;
        if ended { next_seat = v0.next_seat; }
        else {
            next_seat = next_alive_seat(v0.next_seat, &nst);
            if (0..4).all(|s| nst.status[s] != "alive") { ended = true; }
        }
        let total = v0.base_step + nmoves.len();
        let v = self.var.as_mut().unwrap();
        v.moves = nmoves; v.selected = None; v.legal.clear(); v.created = true; v.ended = ended; v.next_seat = next_seat;
        self.scroll_to_step = Some(total);
        self.toast(format!("{} {}", if ended { "变着终局" } else { "变着" }, desc));
        true
    }
    fn undo_var_move(&mut self, g: &Game) {
        let Some(v0) = self.var.as_ref().cloned() else { return };
        if v0.moves.is_empty() || v0.thinking { return; }
        let mut nm = v0.moves.clone(); nm.pop();
        let st = compute_var_state_for(g, v0.base_step, &nm);
        let next = if let Some(last) = nm.last() { next_alive_seat(last.seat, &st) } else { v0.initial_seat };
        let v = self.var.as_mut().unwrap();
        v.moves = nm; v.selected = None; v.legal.clear(); v.ended = false; v.next_seat = next;
    }
    fn var_rewind(&mut self, g: &Game, keep: usize) {
        let Some(v0) = self.var.as_ref().cloned() else { return };
        let keep = keep.min(v0.moves.len());
        let mut nm = v0.moves.clone(); nm.truncate(keep);
        let st = compute_var_state_for(g, v0.base_step, &nm);
        let next = if let Some(last) = nm.last() { next_alive_seat(last.seat, &st) } else { v0.initial_seat };
        self.pending = None;
        if let Some(v) = self.var.as_mut() {
            v.moves = nm; v.selected = None; v.legal.clear(); v.ended = false; v.thinking = false;
            v.auto_running = false; v.auto_stop = false; v.next_seat = next;
            v.notice = format!("已退回变着第 {} 手", keep);
        }
        self.scroll_to_step = Some(v0.base_step + keep);
    }

    fn save_var_branch(&mut self, game: &Game) {
        let Some(v) = self.var.as_ref() else { return };
        if v.moves.is_empty() { self.toast("还没有走出变着，先走一步再保存"); return; }
        let Some(i) = self.current else { return };
        let id = v.branch_id.clone().unwrap_or_else(|| format!("v{}{}", SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis(), i));
        let branch = Branch { id: id.clone(), base_step: v.base_step, moves: v.moves.clone(), next_seat: v.next_seat, initial_seat: v.initial_seat, ended: v.ended };
        let g = &mut self.games[i];
        if !g.variations.iter().any(|b| b.id == id) { g.variations.push(branch); }
        let n = g.variations.len();
        if let Some(v) = self.var.as_mut() { v.branch_id = Some(id); v.created = false; }
        self.save_current_meta();
        let _ = game;
        self.toast(format!("变着分支已保存（共 {} 条）", n));
    }

    fn start_engine_move(&mut self, game: &Game, auto_mode: bool) {
        let Some(v) = self.var.as_ref() else { return };
        if v.thinking || v.ended || self.pending.is_some() { return; }
        let st = self.var_state(game, v);
        let seat = v.next_seat;
        let mode = detect_four_mode(game);
        let move_no = v.base_step + v.moves.len();
        if self.var_engine == "qianchen" || self.var_engine == "acg" {
            let name = if self.var_engine == "qianchen" { "前尘" } else { "ACG" };
            self.toast(format!("{}引擎仅支持二人 60 格棋局，不能用于四国 129 格棋盘", name));
            return;
        }
        let id = self.engine_host.submit(&st, seat, &self.var_engine, &mode, move_no);
        self.pending = Some(PendingJob { request_id: id, seat, auto_mode });
        match self.var.as_mut() { Some(v) => { v.thinking = true; v.selected = None; v.legal.clear(); v.auto_running = auto_mode; v.auto_stop = false; v.notice = if auto_mode { format!("辅助推演中：{} 正在思考…", SEAT_NAME[seat as usize]) } else { format!("{} 正在思考…", SEAT_NAME[seat as usize]) }; }, None => {} }
    }
    fn run_var_auto(&mut self, game: &Game) {
        let bottom = self.rot.rem_euclid(4);
        let (was_running, waiting) = match self.var.as_ref() {
            Some(v) if v.active && !v.ended => (v.auto_running, !v.thinking && self.pending.is_none()),
            _ => return,
        };
        if was_running {
            // 正在思考：标记当前手走完后停止；若正等待主视角手动走棋，则立即停止
            if waiting {
                if let Some(v) = self.var.as_mut() { v.auto_running = false; v.auto_stop = false; v.notice = "已停止辅助推演，可再次点击「辅助推演」继续".into(); }
                self.toast("已停止辅助推演");
            } else if let Some(v) = self.var.as_mut() {
                v.auto_stop = true; v.notice = "正在停止辅助推演…当前手走完后停止".into();
            }
            return;
        }
        let (thinking, next) = match self.var.as_ref() { Some(v) => (v.thinking, v.next_seat), None => return };
        if thinking || self.pending.is_some() { return; }
        if let Some(v) = self.var.as_mut() { v.human_seat = bottom; v.auto_moved = 0; v.auto_running = true; v.auto_stop = false; }
        if next == bottom {
            let msg = format!("辅助推演已开启：轮到主视角（{}）手动走棋，走完后自动为其余三方落子", SEAT_NAME[bottom as usize]);
            if let Some(v) = self.var.as_mut() { v.notice = msg.clone(); }
            self.toast(msg);
        } else {
            self.start_engine_move(game, true);
        }
    }

    fn after_auto_manual(&mut self, game: &Game) {
        let info = self.var.as_ref().map(|v| (v.active, v.auto_running, v.auto_stop, v.ended, v.next_seat, v.human_seat));
        if let Some((true, true, false, ended, next, human)) = info {
            if ended {
                if let Some(v) = self.var.as_mut() { v.auto_running = false; v.auto_stop = false; }
                self.toast("辅助推演结束：已终局");
                return;
            }
            if next == human {
                if let Some(v) = self.var.as_mut() { v.notice = format!("仍轮到主视角（{}），请继续手动走棋", SEAT_NAME[human as usize]); }
            } else {
                self.start_engine_move(game, true);
            }
        }
    }
    fn handle_engine_result(&mut self, game: &Game, res: EngineResult) {
        let Some(pj) = self.pending.clone() else { return };
        if res.request_id != pj.request_id { return; }
        self.pending = None;
        match res.result {
            Ok((mv, label)) => {
                // validate against latest variation state
                let st = self.var.as_ref().map(|v| self.var_state(game, v));
                let ok = if let (Some(v), Some(st)) = (self.var.as_ref(), st.as_ref()) {
                    if v.ended || v.next_seat != pj.seat { false }
                    else { legal_targets(st, pj.seat, mv.from.r, mv.from.c).iter().any(|t| t.r == mv.to.r && t.c == mv.to.c) }
                } else { false };
                if !ok {
                    if let Some(v) = self.var.as_mut() { v.thinking = false; v.auto_running = false; v.notice = "盘面已变化，本次引擎结果作废".into(); }
                    return;
                }
                self.apply_var_move(game, (mv.from.r, mv.from.c), (mv.to.r, mv.to.c));
                let seat = pj.seat;
                let (auto_mode, auto_stop, ended, next, moved) = match self.var.as_ref() { Some(v) => (pj.auto_mode, v.auto_stop, v.ended, v.next_seat, v.auto_moved + 1), None => (false, true, true, seat, 0) };
                if let Some(v) = self.var.as_mut() { v.auto_moved = moved; v.thinking = false; if !auto_mode { v.auto_running = false; v.notice = format!("{} 已走一步", label); } }
                self.toast(format!("{} 已走：{}", label, self.var.as_ref().and_then(|v| v.moves.last()).map(|m| friendly_move(game, m)).unwrap_or_default()));
                if auto_mode {
                    let human = self.var.as_ref().map(|v| v.human_seat).unwrap_or(0);
                    if ended || auto_stop {
                        if let Some(v) = self.var.as_mut() { v.auto_running = false; v.auto_stop = false; }
                        let msg = if ended { format!("辅助推演结束：已终局（共走了 {} 手）", moved) }
                            else { format!("已停止辅助推演：共走了 {} 手，可再次点击「辅助推演」继续", moved) };
                        if let Some(v) = self.var.as_mut() { v.notice = msg.clone(); }
                        self.toast(msg);
                    } else if next == human {
                        // 轮到主视角方：暂停自动，等待玩家手动走棋；走完后 after_auto_manual 会自动继续
                        let msg = format!("已辅助推演 {} 手，轮到主视角（{}）手动走棋，走完后自动继续", moved, SEAT_NAME[human as usize]);
                        if let Some(v) = self.var.as_mut() { v.auto_running = true; v.auto_stop = false; v.notice = msg.clone(); }
                        self.toast(msg);
                    } else { self.start_engine_move(game, true); }
                }
            }
            Err(e) => {
                if let Some(v) = self.var.as_mut() { v.thinking = false; v.auto_running = false; v.auto_stop = false; v.selected = None; v.legal.clear(); v.notice = format!("引擎推演失败：{}", e); }
                self.toast(format!("引擎推演失败：{}", e));
            }
        }
    }

    fn begin_anim(&mut self, g: &Game, step: usize, dur_ms: f32) {
        if !self.play_anim || self.var.as_ref().map(|v| v.active).unwrap_or(false) { self.anim = None; return; }
        if step == 0 || step > g.moves.len() { self.anim = None; return; }
        let m = &g.moves[step - 1];
        self.anim = Some(MoveAnim { step, from: (m.fy, m.fx), to: (m.ty, m.tx), seat: m.seat, typ: m.typ, code: m.code, def: m.def.clone(), started: Instant::now(), dur_ms: dur_ms.max(80.0) });
    }
    fn goto_step_anim(&mut self, g: &Game, n: usize, dur_ms: f32) {
        self.playing = false;
        if self.var.is_some() { self.var = None; self.pending = None; }
        self.step = n.min(g.moves.len());
        self.scroll_to_step = Some(self.step);
        self.begin_anim(g, self.step, dur_ms);
    }
    fn get_hints(&mut self, g: &Game) -> Vec<Hint> {
        let key = format!("{}:{}:{}", g.key, g.moves.len(), g.title);
        if self.hints_key != key { self.hints_key = key; self.hints = analyze_hints(g); }
        self.hints.clone()
    }
    fn step_prev(&mut self, g: &Game) { if self.step > 0 { self.step -= 1; self.anim = None; self.scroll_to_step = Some(self.step); } let _ = g; }
    fn step_next(&mut self, g: &Game) { if self.step < g.moves.len() { self.step += 1; self.scroll_to_step = Some(self.step); self.begin_anim(g, self.step, 300.0); } }
}

fn compute_var_state_for(g: &Game, base_step: usize, vmoves: &[Move]) -> State {
    let mut vg = g.clone();
    let mut ms = g.moves[..base_step.min(g.moves.len())].to_vec();
    ms.extend(vmoves.iter().cloned());
    vg.moves = ms;
    compute_state(&vg, vg.moves.len())
}

fn load_library() -> Vec<Game> {
    ensure_dirs();
    let mut items: Vec<(u64, Game)> = Vec::new();
    if let Ok(rd) = std::fs::read_dir(lib_dir()) {
        for ent in rd.flatten() {
            let p = ent.path();
            let ext = p.extension().and_then(|x| x.to_str()).unwrap_or("").to_lowercase();
            if ext != "jqh" && ext != "jgs" { continue; }
            let Ok(bytes) = std::fs::read(&p) else { continue };
            let fname = p.file_name().and_then(|x| x.to_str()).unwrap_or("棋谱").to_string();
            let key = p.file_stem().and_then(|x| x.to_str()).unwrap_or("").to_string();
            if let Ok(mut g) = parse_auto(&bytes, &fname, &key) {
                let meta = load_meta(&key);
                g.user_tags = meta.tags; g.user_note = meta.note; g.variations = meta.variations;
                let mt = std::fs::metadata(&p).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
                items.push((mt, g));
            }
        }
    }
    items.sort_by(|a, b| b.0.cmp(&a.0));
    items.into_iter().map(|(_, g)| g).collect()
}

fn load_zh_font() -> Option<Vec<u8>> {
    let candidates = [
        r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\msyh.ttf",
        r"C:\Windows\Fonts\simhei.ttf",
        r"C:\Windows\Fonts\simsun.ttc",
    ];
    candidates.iter().find_map(|p| std::fs::read(p).ok())
}

fn setup_style(ctx: &egui::Context) {
    let mut fonts = egui::FontDefinitions::default();
    if let Some(bytes) = load_zh_font() {
        fonts.font_data.insert("zh".to_owned(), egui::FontData::from_owned(bytes).into());
        fonts.families.entry(egui::FontFamily::Proportional).or_default().insert(0, "zh".to_owned());
        fonts.families.entry(egui::FontFamily::Monospace).or_default().push("zh".to_owned());
    }
    ctx.set_fonts(fonts);
    let mut style = (*ctx.style()).clone();
    style.visuals = egui::Visuals::light();
    style.visuals.panel_fill = C_BG;
    style.visuals.window_fill = C_PANEL;
    style.visuals.override_text_color = Some(C_INK);
    style.visuals.widgets.noninteractive.bg_fill = C_PANEL;
    style.visuals.widgets.inactive.bg_fill = Color32::from_rgb(248, 245, 238);
    style.visuals.widgets.inactive.weak_bg_fill = Color32::from_rgb(248, 245, 238);
    style.visuals.widgets.hovered.bg_fill = Color32::from_rgb(240, 234, 221);
    style.visuals.widgets.active.bg_fill = Color32::from_rgb(232, 224, 207);
    style.visuals.selection.bg_fill = Color32::from_rgb(225, 213, 189);
    style.visuals.window_stroke = Stroke::new(1.0, C_LINE);
    style.spacing.item_spacing = Vec2::new(6.0, 6.0);
    style.spacing.button_padding = Vec2::new(10.0, 5.0);
    style.text_styles.insert(egui::TextStyle::Body, FontId::new(13.0, egui::FontFamily::Proportional));
    style.text_styles.insert(egui::TextStyle::Button, FontId::new(13.0, egui::FontFamily::Proportional));
    style.text_styles.insert(egui::TextStyle::Small, FontId::new(11.0, egui::FontFamily::Proportional));
    style.text_styles.insert(egui::TextStyle::Heading, FontId::new(20.0, egui::FontFamily::Proportional));
    style.text_styles.insert(egui::TextStyle::Monospace, FontId::new(12.0, egui::FontFamily::Monospace));
    ctx.set_style(style);
}

fn soft_button(ui: &mut Ui, text: &str) -> egui::Response {
    let b = egui::Button::new(RichText::new(text).size(13.0).color(C_INK)).fill(C_SOFT)
        .stroke(Stroke::new(1.0, C_LINE)).corner_radius(10).min_size(Vec2::new(0.0, 34.0));
    ui.add(b)
}
fn soft_button_sized(ui: &mut Ui, text: &str, w: f32, h: f32) -> egui::Response {
    let b = egui::Button::new(RichText::new(text).size(13.0).color(C_INK)).fill(C_SOFT)
        .stroke(Stroke::new(1.0, C_LINE)).corner_radius(10).min_size(Vec2::new(w, h));
    ui.add_sized([w, h], b)
}
fn navy_button_sized(ui: &mut Ui, text: &str, w: f32, h: f32) -> egui::Response {
    let b = egui::Button::new(RichText::new(text).size(13.0).color(Color32::WHITE)).fill(C_NAVY)
        .stroke(Stroke::new(0.0, Color32::TRANSPARENT)).corner_radius(10).min_size(Vec2::new(w, h));
    ui.add_sized([w, h], b)
}
fn gold_button_sized(ui: &mut Ui, text: &str, w: f32, h: f32) -> egui::Response {
    let b = egui::Button::new(RichText::new(text).size(13.0).color(C_INK)).fill(C_GOLD)
        .stroke(Stroke::new(0.0, Color32::TRANSPARENT)).corner_radius(10).min_size(Vec2::new(w, h));
    ui.add_sized([w, h], b)
}
fn step_pill(ui: &mut Ui, text: &str, w: f32, h: f32, compact: bool) -> egui::Response {
    let (rect, resp) = ui.allocate_exact_size(Vec2::new(w, h), Sense::hover());
    let p = ui.painter();
    p.rect_filled(rect, CornerRadius::same(10), C_GOLD_LIGHT);
    p.rect_stroke(rect, CornerRadius::same(10), Stroke::new(1.0, Color32::from_rgb(230, 199, 140)), StrokeKind::Inside);
    p.text(rect.center(), Align2::CENTER_CENTER, text, FontId::new(if compact { 11.0 } else { 13.0 }, egui::FontFamily::Proportional), C_GOLD_DARK);
    resp
}
fn label_pill(ui: &mut Ui, text: &str, bg: Color32, fg: Color32, size: f32) -> egui::Response {
    Frame::default().fill(bg).corner_radius(13).inner_margin(Margin::symmetric(10, 4)).show(ui, |ui| {
        ui.label(RichText::new(text).size(size).color(fg).strong())
    }).response
}
fn section_title(ui: &mut Ui, title: &str) {
    ui.horizontal(|ui| {
        let (r, _) = ui.allocate_exact_size(Vec2::new(4.0, 16.0), Sense::hover());
        ui.painter().rect_filled(r, CornerRadius::same(2), C_ORANGE);
        ui.add_space(2.0);
        ui.label(RichText::new(title).size(15.0).strong().color(C_INK));
    });
}

impl eframe::App for ReplayApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        let screen = ctx.screen_rect();
        self.compact = screen.width() < 1000.0 || screen.height() < 650.0;
        // 处理拖入文件
        let dropped: Vec<PathBuf> = ctx.input(|i| i.raw.dropped_files.iter().filter_map(|f| f.path.clone()).collect());
        if !dropped.is_empty() { self.import_paths(dropped); }

        if let Some(v) = self.var.as_mut() { v.human_seat = self.rot.rem_euclid(4); }
        let game_opt = self.cur_game().cloned();
        if let Some(g) = game_opt.as_ref() {
            let need_auto = matches!(self.var.as_ref(), Some(v) if v.active && v.auto_running && !v.thinking && !v.ended && self.pending.is_none() && v.next_seat != v.human_seat);
            if need_auto { self.start_engine_move(g, true); }
        }

        // 引擎结果
        while let Some(res) = self.engine_host.try_recv() {
            if let Some(g) = &game_opt { self.handle_engine_result(g, res); }
        }
        if self.pending.is_some() { ctx.request_repaint_after(Duration::from_millis(40)); }
        if self.anim.is_some() { ctx.request_repaint_after(Duration::from_millis(16)); }

        // 播放
        if self.playing {
            if self.var.is_some() { self.playing = false; }
            else if let Some(g) = &game_opt {
                let now = Instant::now();
                if now >= self.next_play_at {
                    if self.step < g.moves.len() {
                        self.step += 1; self.scroll_to_step = Some(self.step);
                        const SPEEDS: [f64; 6] = [0.25, 0.5, 0.75, 1.0, 2.0, 3.0];
                        let ms = ((650.0 / SPEEDS[self.speed_idx.min(SPEEDS.len() - 1)]).round() as u64).max(120);
                        self.begin_anim(g, self.step, (ms as f32) * 0.78);
                        self.next_play_at = now + Duration::from_millis(ms);
                    } else { self.playing = false; }
                }
                ctx.request_repaint_after(Duration::from_millis(30));
            }
        }

        // 键盘快捷键
        if self.modal == Modal::None {
            let (space, left, right, home, end, rr) = ctx.input(|i| (
                i.key_pressed(egui::Key::Space), i.key_pressed(egui::Key::ArrowLeft), i.key_pressed(egui::Key::ArrowRight),
                i.key_pressed(egui::Key::Home), i.key_pressed(egui::Key::End), i.key_pressed(egui::Key::R)));
            if let Some(g) = &game_opt {
                if self.var.is_none() {
                    if left { self.step_prev(g); }
                    if right { self.step_next(g); }
                    if home { self.step = 0; self.scroll_to_step = Some(0); }
                    if end { self.step = g.moves.len(); self.scroll_to_step = Some(self.step); }
                    if space { self.playing = !self.playing; self.next_play_at = Instant::now(); }
                }
            }
            if rr { self.rot = (self.rot + 1) % 4; }
        }

        self.draw_top(ctx, game_opt.as_ref());

        egui::CentralPanel::default().frame(Frame::default().fill(C_BG).inner_margin(Margin::same(0))).show(ctx, |ui| {
            let full = ui.available_rect_before_wrap();
            self.draw_main(ui, full, game_opt.as_ref(), ctx);
        });

        self.draw_modals(ctx, game_opt.as_ref());
        self.draw_cas_menu(ctx, game_opt.as_ref());
        self.draw_toast(ctx);
    }
}

impl ReplayApp {
    fn draw_top(&mut self, ctx: &egui::Context, game: Option<&Game>) {
        let panel = egui::TopBottomPanel::top("topbar").exact_height(72.0)
            .frame(Frame::default().fill(C_TOP).inner_margin(Margin::symmetric(16, 0))).show_separator_line(false);
        panel.show(ctx, |ui| {
            let rect = ui.max_rect();
            ui.painter().line_segment([Pos2::new(rect.left(), rect.bottom() - 0.5), Pos2::new(rect.right(), rect.bottom() - 0.5)], Stroke::new(1.0, C_LINE));
            let compact = self.compact;
            ui.horizontal(|ui| {
                ui.set_min_height(72.0);
                let left_w = (ui.available_width() - if compact { 310.0 } else { 390.0 }).max(150.0);
                ui.allocate_ui_with_layout(Vec2::new(left_w, 72.0), Layout::left_to_right(Align::Center), |ui| {
                    // 品牌区：图标、标题、金色标签、副标题整体以 72px 顶栏中心线为轴垂直居中
                    let brand = ui.max_rect();
                    let p = ui.painter().clone();
                    let cy = brand.center().y;
                    let logo_sz = if compact { 36.0 } else { 44.0 };
                    let logo_rect = Rect::from_center_size(Pos2::new(brand.left() + logo_sz / 2.0, cy), Vec2::splat(logo_sz));
                    let logo_resp = ui.interact(logo_rect, egui::Id::new("brand_logo"), Sense::click())
                        .on_hover_cursor(egui::CursorIcon::PointingHand)
                        .on_hover_text("关于烽火复盘");
                    let radius = if compact { 8 } else { 10 };
                    // 悬停时轻描金环，提示可点击查看关于
                    if logo_resp.hovered() {
                        p.rect_filled(logo_rect.expand(2.0), CornerRadius::same(radius + 1), C_GOLD);
                    }
                    let inner = if logo_resp.is_pointer_button_down_on() { logo_rect.shrink(1.5) } else { logo_rect };
                    p.rect_filled(inner, CornerRadius::same(radius), C_NAVY);
                    if let Some(tex) = &self.tex_logo {
                        p.image(tex.id(), inner, Rect::from_min_max(Pos2::ZERO, Pos2::new(1.0, 1.0)), Color32::WHITE);
                    } else {
                        p.text(inner.center(), Align2::CENTER_CENTER, "烽火", FontId::new(if compact { 10.0 } else { 12.0 }, egui::FontFamily::Proportional), C_GOLD);
                    }
                    if logo_resp.clicked() {
                        self.modal = Modal::About;
                    }

                    let text_x = logo_rect.right() + if compact { 8.0 } else { 12.0 };
                    let title_font = FontId::new(if compact { 20.0 } else { 24.0 }, egui::FontFamily::Proportional);
                    let title_galley = p.layout_no_wrap("烽火复盘".to_string(), title_font, C_INK);
                    let sub_txt = if compact {
                        match (game, self.var.as_ref().filter(|v| v.active)) {
                            (Some(g), None) => format!("{} · {} 条记录", g.title, g.move_total),
                            (Some(g), Some(v)) => format!("{} · 推演乾坤 · 基准第 {} 步", g.title, v.base_step),
                            _ => "本地四国军棋复盘".to_string(),
                        }
                    } else {
                        match (game, self.var.as_ref().filter(|v| v.active)) {
                            (Some(g), None) => format!("{} · {} · {} 条记录", g.title, g.format_label, g.move_total),
                            (Some(g), Some(v)) => format!("{} · 推演乾坤 · 基准第 {} 步 · 已走 {} 手", g.title, v.base_step, v.moves.len()),
                            _ => "本地四国军棋复盘 · 支持 .jqh / .jgs".to_string(),
                        }
                    };
                    let sub_galley = p.layout_no_wrap(sub_txt, FontId::new(if compact { 9.5 } else { 11.0 }, egui::FontFamily::Proportional), C_MUTED);
                    // 标题与副标题作为一个整体，几何中心对齐顶栏中心线
                    let line_gap = if compact { 0.0 } else { 1.0 };
                    let total_h = title_galley.size().y + line_gap + sub_galley.size().y;
                    let top_y = cy - total_h / 2.0;

                    let clip_rect = Rect::from_min_max(Pos2::new(text_x, brand.top()), Pos2::new(brand.right(), brand.bottom()));
                    let tp = p.with_clip_rect(clip_rect);
                    tp.galley(Pos2::new(text_x, top_y), title_galley.clone(), C_INK);

                    // 金色「四国军棋」标签与标题行垂直居中对齐
                    let badge_txt = "四国军棋";
                    let badge_size = if compact { 9.5 } else { 10.5 };
                    let badge_galley = tp.layout_no_wrap(badge_txt.to_string(), FontId::new(badge_size, egui::FontFamily::Proportional), C_GOLD_DARK);
                    let pad_x = if compact { 6.0 } else { 8.0 };
                    let pill_h = if compact { 16.0 } else { 20.0 };
                    let pill_w = badge_galley.size().x + pad_x * 2.0;
                    let title_cy = top_y + title_galley.size().y / 2.0;
                    let pill_rect = Rect::from_center_size(
                        Pos2::new(text_x + title_galley.size().x + if compact { 6.0 } else { 8.0 } + pill_w / 2.0, title_cy),
                        Vec2::new(pill_w, pill_h),
                    );
                    tp.rect_filled(pill_rect, CornerRadius::same((pill_h / 2.0) as u8), C_GOLD_LIGHT);
                    tp.galley(Pos2::new(pill_rect.left() + pad_x, title_cy - badge_galley.size().y / 2.0), badge_galley, C_GOLD_DARK);

                    tp.galley(Pos2::new(text_x, top_y + title_galley.size().y + line_gap), sub_galley, C_MUTED);
                });
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    let h = if compact { 28.0 } else { 32.0 };
                    let step_txt = if let Some(v) = self.var.as_ref().filter(|v| v.active) { format!("推演·第{}手", v.moves.len()) } else { format!("第 {} 步", self.step) };
                    step_pill(ui, &step_txt, if compact { 74.0 } else { 92.0 }, h, compact);
                    ui.add_space(2.0);
                    if soft_button_sized(ui, if compact { "导入" } else { "批量导入" }, if compact { 54.0 } else { 82.0 }, h).clicked() {
                        let files = open_file_dialog(true); if !files.is_empty() { self.import_paths(files); }
                    }
                    let all_revealed = self.reveal.iter().all(|&x| x);
                    if soft_button_sized(ui, if all_revealed { "隐藏军衔" } else { "显示军衔" }, if compact { 70.0 } else { 86.0 }, h).clicked() {
                        let v = !all_revealed; self.reveal = [v, v, v, v];
                    }
                    ui.add_space(2.0);
                    let n = self.games.len();
                    let btxt = if compact { format!("切换棋谱 {}", n) } else { format!("☰  切换棋谱  {}", n) };
                    if ui.add_sized([if compact { 92.0 } else { 132.0 }, h], egui::Button::new(RichText::new(btxt).size(if compact { 11.0 } else { 13.0 }).color(Color32::WHITE)).fill(C_NAVY).corner_radius(16)).clicked() {
                        self.modal = Modal::Switch; self.search.clear();
                    }
                });
            });
        });
    }

    fn draw_main(&mut self, ui: &mut Ui, full: Rect, game: Option<&Game>, ctx: &egui::Context) {
        let pad = if self.compact { 8.0 } else { 12.0 };
        let gap = if self.compact { 6.0 } else { 8.0 };
        let rail_w = if self.compact { 26.0 } else { 30.0 };
        let lw = if self.left_collapsed { rail_w } else if self.compact { 166.0 } else { 245.0 };
        let rw = if self.right_collapsed { rail_w } else if self.compact { 190.0 } else { 245.0 };
        let top_y = full.top() + pad;
        let bot_y = full.bottom() - pad;
        let left_x = if self.left_collapsed { full.left() + 2.0 } else { full.left() + pad };
        let right_x = if self.right_collapsed { full.right() - rail_w - 2.0 } else { full.right() - pad - rw };
        let left_rect = Rect::from_min_max(Pos2::new(left_x, top_y), Pos2::new(left_x + lw, bot_y));
        let right_rect = Rect::from_min_max(Pos2::new(right_x, top_y), Pos2::new(right_x + rw, bot_y));
        let center_rect = Rect::from_min_max(Pos2::new(left_rect.right() + gap, top_y), Pos2::new(right_rect.left() - gap, bot_y));

        let p = ui.painter().clone();
        // 面板阴影 + 背景
        for r in [left_rect, center_rect, right_rect] {
            p.rect_filled(r.translate(Vec2::new(0.0, 2.0)), CornerRadius::same(14), Color32::from_rgba_unmultiplied(80, 64, 38, 18));
            p.rect_filled(r, CornerRadius::same(14), C_PANEL);
            p.rect_stroke(r, CornerRadius::same(14), Stroke::new(1.0, Color32::from_rgb(235, 229, 217)), StrokeKind::Inside);
        }

        // 左栏
        if self.left_collapsed {
            let inner = left_rect;
            ui.scope_builder(UiBuilder::new().max_rect(inner), |ui| {
                ui.vertical_centered(|ui| {
                    ui.add_space(10.0);
                    ui.label(RichText::new("👤").size(13.0).color(C_MUTED));
                });
            });
        } else {
            let margin = if self.compact { 9.0 } else { 12.0 };
            // 裁剪区与内容区分离：内容区右侧比裁剪区再收 7px，保证圆角卡片与按钮描边不会贴到裁剪边而被切掉
            let clip = left_rect.shrink(margin);
            let inner = Rect::from_min_max(clip.min, Pos2::new(clip.right() - 7.0, clip.bottom() - 2.0));
            ui.scope_builder(UiBuilder::new().max_rect(inner), |ui| {
                ui.set_clip_rect(clip);
                self.draw_left(ui, game);
            });
        }
        // 右栏
        if self.right_collapsed {
            ui.scope_builder(UiBuilder::new().max_rect(right_rect), |ui| {
                ui.vertical_centered(|ui| { ui.add_space(10.0); ui.label(RichText::new("🧾").size(12.0).color(C_MUTED)); });
            });
        } else {
            let margin = if self.compact { 9.0 } else { 12.0 };
            let clip = right_rect.shrink(margin);
            let inner = Rect::from_min_max(clip.min, Pos2::new(clip.right() - 7.0, clip.bottom() - 2.0));
            ui.scope_builder(UiBuilder::new().max_rect(inner), |ui| {
                ui.set_clip_rect(clip);
                self.draw_right(ui, game);
            });
        }
        // 棋盘
        let pinner = center_rect.shrink(4.0);
        ui.scope_builder(UiBuilder::new().max_rect(pinner), |ui| {
            ui.set_clip_rect(pinner);
            self.draw_board(ui, pinner, game, ctx);
        });

        // 折叠按钮（左右对称、垂直居中）
        let btn_r = if self.compact { 11.0 } else { 13.0 };
        let by = (top_y + bot_y) / 2.0;
        let lcx = if self.left_collapsed { left_rect.left() + rail_w / 2.0 } else { left_rect.right() };
        let rcx = if self.right_collapsed { right_rect.right() - rail_w / 2.0 } else { right_rect.left() };
        let lb = Rect::from_center_size(Pos2::new(lcx, by), Vec2::splat(btn_r * 2.0));
        let rb = Rect::from_center_size(Pos2::new(rcx, by), Vec2::splat(btn_r * 2.0));
        let lresp = ui.interact(lb, ui.id().with("collapse_left"), Sense::click());
        let rresp = ui.interact(rb, ui.id().with("collapse_right"), Sense::click());
        let l_click = lresp.clicked(); let r_click = rresp.clicked();
        for (hover, rect, txt) in [(lresp.hovered(), lb, if self.left_collapsed { "›" } else { "‹" }), (rresp.hovered(), rb, if self.right_collapsed { "‹" } else { "›" })] {
            p.circle_filled(rect.center() + Vec2::new(0.0, 1.5), btn_r, Color32::from_rgba_unmultiplied(50, 40, 25, 28));
            p.circle_filled(rect.center(), btn_r, if hover { Color32::from_rgb(247, 239, 221) } else { Color32::from_rgb(253, 250, 243) });
            p.circle_stroke(rect.center(), btn_r, Stroke::new(1.0, if hover { C_GOLD } else { C_LINE }));
            p.text(rect.center(), Align2::CENTER_CENTER, txt, FontId::new(if self.compact { 14.0 } else { 17.0 }, egui::FontFamily::Proportional), C_INK);
        }
        if l_click { self.left_collapsed = !self.left_collapsed; }
        if r_click { self.right_collapsed = !self.right_collapsed; }
    }

    fn draw_left(&mut self, ui: &mut Ui, game: Option<&Game>) {
        section_title(ui, "复盘玩家");
        if !self.compact {
            ui.add_space(2.0);
            ui.label(RichText::new("单击玩家卡片切换明暗牌，双击把棋盘旋转到该玩家视角；旋转只改变复盘显示。").size(10.5).color(C_MUTED));
        }
        ui.add_space(4.0);
        let bw = (ui.available_width() - 6.0) / 2.0;
        ui.horizontal(|ui| {
            if soft_button_sized(ui, "↺ 顺时针", bw, if self.compact { 26.0 } else { 30.0 }).clicked() { self.rot = (self.rot + 1) % 4; }
            if soft_button_sized(ui, "↻ 逆时针", bw, if self.compact { 26.0 } else { 30.0 }).clicked() { self.rot = (self.rot - 1 + 4) % 4; }
        });
        ui.add_space(2.0);
        ui.vertical_centered(|ui| {
            ui.label(RichText::new(format!("当前下方：{}", SEAT_NAME[(self.rot % 4) as usize])).size(if self.compact { 11.0 } else { 12.0 }).color(C_INK));
        });
        ui.add_space(3.0);

        let Some(g) = game else {
            ui.add_space(20.0);
            ui.label(RichText::new("尚未载入棋谱").size(13.0).color(C_MUTED));
            return;
        };
        let st = self.state_for_display(g);
        let next_seat = if let Some(v) = self.var.as_ref().filter(|v| v.active) { Some(v.next_seat) } else { self.next_original_seat(g) };
        let card_h = if self.compact { 68.0 } else if ui.available_height() < 430.0 { 76.0 } else { 88.0 };
        let show_hint = ui.available_height() > card_h * 4.0 + 50.0;
        ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
            let card_w = ui.available_width();
            for seat in 0..4i32 {
                let pl = g.players.iter().find(|p| p.seat == seat).cloned().unwrap_or_default();
                let s = st.status[seat as usize].as_str();
                let status_txt = if next_seat == Some(seat) && s == "alive" { "下一行动方" } else { match s { "alive" => "在局", "dead" => "已阵亡", "quit" => "已退出", _ => "困毙" } };
                let active = next_seat == Some(seat) && s == "alive";
                // 四家均使用各自座位色底纹与边框，仅当前行棋方加粗强调
                let base_tint = seat_tint(seat);
                let fill = if active { base_tint } else { base_tint.gamma_multiply(0.97) };
                let stroke_col = if active { seat_color(seat) } else { seat_color(seat).gamma_multiply(0.82) };
                let (rect, resp) = ui.allocate_exact_size(Vec2::new(card_w, card_h), Sense::click());
                let p = ui.painter().clone();
                p.rect_filled(rect, CornerRadius::same(12), fill);
                p.rect_stroke(rect, CornerRadius::same(12), Stroke::new(if active { 2.0 } else { 1.3 }, stroke_col), StrokeKind::Inside);
                // 左侧座位色条
                let bar = Rect::from_min_max(Pos2::new(rect.left() + 5.0, rect.top() + 9.0), Pos2::new(rect.left() + 9.0, rect.bottom() - 9.0));
                p.rect_filled(bar, CornerRadius::same(2), seat_color(seat));
                let pad_l = if self.compact { 13.0 } else { 16.0 };
                let tx = rect.left() + pad_l; let tr = rect.right() - 6.0;
                let mut ty = rect.top() + if self.compact { 7.0 } else { 9.0 };
                let pos_name = screen_pos_name(seat, self.rot);
                p.text(Pos2::new(tx, ty), Align2::LEFT_TOP, format!("{}·{}", SEAT_NAME[seat as usize], pos_name), FontId::new(if self.compact { 11.0 } else { 12.0 }, egui::FontFamily::Proportional), if active { seat_color(seat).gamma_multiply(0.78) } else { seat_text_dark(seat) });
                ty += if self.compact { 16.0 } else { 19.0 };
                let nm = if pl.name.is_empty() { format!("玩家{}", seat) } else { pl.name.clone() };
                p.with_clip_rect(Rect::from_min_max(Pos2::new(tx, ty), Pos2::new(tr, rect.bottom() - 2.0))).text(Pos2::new(tx, ty), Align2::LEFT_TOP, nm, FontId::new(if self.compact { 11.5 } else { 13.0 }, egui::FontFamily::Proportional), C_INK);
                ty += if self.compact { 16.0 } else { 19.0 };
                p.text(Pos2::new(tx, ty), Align2::LEFT_TOP, format!("座位 {} · {} · {}", seat, if self.reveal[seat as usize] { "明牌" } else { "暗牌" }, status_txt), FontId::new(if self.compact { 9.5 } else { 10.5 }, egui::FontFamily::Proportional), C_MUTED);
                if resp.double_clicked() { self.rot = seat; }
                else if resp.clicked() { self.reveal[seat as usize] = !self.reveal[seat as usize]; }
                ui.add_space(4.0);
            }
            if show_hint {
                ui.add_space(4.0);
                ui.label(RichText::new("图例：● 兵站　○ 行营　▣ 大本营").size(10.0).color(C_FAINT));
                ui.label(RichText::new("深色粗线＝铁路直通　浅色细线＝公路单步").size(10.0).color(C_FAINT));
            }
        });
    }
}

fn seat_text_dark(seat: i32) -> Color32 { match seat { 0 => Color32::from_rgb(170, 86, 28), 1 => Color32::from_rgb(88, 59, 140), 2 => Color32::from_rgb(42, 104, 80), _ => Color32::from_rgb(45, 90, 154) } }
fn screen_pos_name(seat: i32, rot: i32) -> &'static str {
    // 座位原始方位：0 下、1 右、2 上、3 左；棋盘顺时针旋转 rot 次后换算屏幕方位
    let orig = match seat { 0 => 0, 1 => 1, 2 => 2, _ => 3 }; // 0 下 1 右 2 上 3 左
    let cur = (orig - rot.rem_euclid(4)).rem_euclid(4); // 顺时针旋转时：下→左→上→右
    match cur { 0 => "下方", 1 => "右方", 2 => "上方", _ => "左方" }
}

// ---------------- 棋盘绘制 ----------------
const BW: f64 = 675.0;
const BH: f64 = 624.0;
const CXD: f64 = 337.5;
const CYD: f64 = 312.0;

fn point_rc(r: i32, c: i32) -> (f64, f64) {
    if r <= 5 { return (260.0 + (c - 6) as f64 * 33.75, 44.0 + r as f64 * 33.8); }
    if r >= 11 { return (260.0 + (c - 6) as f64 * 33.75, 417.0 + (r - 11) as f64 * 33.8); }
    if c <= 5 { return (56.0 + c as f64 * 33.8, 247.0 + (r - 6) as f64 * 34.0); }
    (430.0 + (c - 11) as f64 * 33.8, 247.0 + (r - 6) as f64 * 34.0)
}
fn rot_xy(mut x: f64, mut y: f64, rot: i32) -> (f64, f64) {
    for _ in 0..rot.rem_euclid(4) { let nx = CXD - (y - CYD); let ny = CYD + (x - CXD); x = nx; y = ny; }
    (x, y)
}
fn dashed_circle(p: &egui::Painter, c: Pos2, r: f32, color: Color32, width: f32, dash: f32) {
    let n = 18; let step = std::f32::consts::TAU / n as f32;
    let frac = (dash / (std::f32::consts::PI * r * 2.0 / n as f32)).clamp(0.2, 0.9);
    for i in 0..n {
        let a0 = i as f32 * step; let a1 = a0 + step * frac;
        let mut pts = Vec::new(); let segs = 4;
        for j in 0..=segs { let a = a0 + (a1 - a0) * j as f32 / segs as f32; pts.push(Pos2::new(c.x + r * a.cos(), c.y + r * a.sin())); }
        p.add(egui::Shape::line(pts, Stroke::new(width, color)));
    }
}
fn dashed_line(p: &egui::Painter, a: Pos2, b: Pos2, color: Color32, width: f32, dash: f32, gap: f32) {
    let d = b - a; let len = d.length(); if len < 1.0 { return; }
    let u = d / len; let mut t = 0.0;
    while t < len {
        let e = (t + dash).min(len);
        p.line_segment([a + u * t, a + u * e], Stroke::new(width, color));
        t += dash + gap;
    }
}

impl ReplayApp {
    fn draw_board(&mut self, ui: &mut Ui, rect: Rect, game: Option<&Game>, ctx: &egui::Context) {
        let p = ui.painter().clone();
        let Some(g) = game else {
            let c = rect.center();
            p.text(c + Vec2::new(0.0, -34.0), Align2::CENTER_CENTER, "尚未载入棋谱", FontId::new(20.0, egui::FontFamily::Proportional), C_INK);
            p.text(c + Vec2::new(0.0, -8.0), Align2::CENTER_CENTER, "点击「批量导入」选择 .jqh / .jgs 文件，或直接把棋谱拖进窗口", FontId::new(12.0, egui::FontFamily::Proportional), C_MUTED);
            let bw = 112.0; let br = Rect::from_center_size(c + Vec2::new(0.0, 26.0), Vec2::new(bw, 34.0));
            let resp = ui.interact(br, ui.id().with("empty_import"), Sense::click());
            p.rect_filled(br, CornerRadius::same(10), if resp.hovered() { Color32::from_rgb(230, 177, 76) } else { C_GOLD });
            p.text(br.center(), Align2::CENTER_CENTER, "导入棋谱", FontId::new(13.0, egui::FontFamily::Proportional), C_INK);
            if resp.clicked() { let files = open_file_dialog(true); if !files.is_empty() { self.import_paths(files); } }
            return;
        };
        let st = self.state_for_display(g);
        let model = BoardModel::load();
        let avail = rect.shrink(6.0);
        let scale = (avail.width() as f64 / BW).min(avail.height() as f64 / BH) as f32;
        let bw = BW as f32 * scale; let bh = BH as f32 * scale;
        let origin = Pos2::new(avail.center().x - bw / 2.0, avail.center().y - bh / 2.0);
        let to_screen = |dx: f64, dy: f64| -> Pos2 { Pos2::new(origin.x + dx as f32 * scale, origin.y + dy as f32 * scale) };
        let pt = |r: i32, c: i32| -> Pos2 { let (x, y) = point_rc(r, c); let (rx, ry) = rot_xy(x, y, self.rot); to_screen(rx, ry) };

        // 1) 四角伤亡区：统一的正方形尺寸（随棋盘旋转 90° 后宽高不变），标题与棋子网格分区排布，避免任何缩放下重叠
        let raw_boxes = [
            (448.5, 423.0, 160.0, 160.0), // 右下 橙 seat0
            (448.5, 41.0, 160.0, 160.0),  // 右上 紫 seat1
            (66.5, 41.0, 160.0, 160.0),   // 左上 绿 seat2
            (66.5, 423.0, 160.0, 160.0),  // 左下 蓝 seat3
        ];
        let mut cas_hits: Vec<(Rect, CasHit)> = Vec::new();
        for (disp, (bx, by, bwid, bhei)) in raw_boxes.iter().enumerate() {
            // 每个伤亡区跟随所属玩家的阵地方向整体旋转（box0 右下=橙、box1 右上=紫、box2 左上=绿、box3 左下=蓝）
            let seat = disp as i32;
            let corners = [(*bx, *by), (bx + bwid, *by), (bx + bwid, by + bhei), (*bx, by + bhei)].map(|(x, y)| rot_xy(x, y, self.rot));
            let (mut mnx, mut mny, mut mxx, mut mxy) = (f64::MAX, f64::MAX, f64::MIN, f64::MIN);
            for (x, y) in corners { mnx = mnx.min(x); mxx = mxx.max(x); mny = mny.min(y); mxy = mxy.max(y); }
            let r = Rect::from_min_max(to_screen(mnx, mny), to_screen(mxx, mxy));
            p.rect_filled(r, CornerRadius::same((10.0 * scale).max(4.0) as u8), cas_bg(seat));
            p.rect_stroke(r, CornerRadius::same((10.0 * scale).max(4.0) as u8), Stroke::new((1.0 * scale).max(1.0), cas_border(seat)), StrokeKind::Inside);
            // 标题固定占顶部 28 个棋盘单位，正文区域从下方开始，避免标题压到第一排棋子
            let body_top = r.top() + 28.0 * scale;
            let body_bot = r.bottom() - 8.0 * scale;
            p.text(Pos2::new(r.center().x, r.top() + 15.0 * scale), Align2::CENTER_CENTER, format!("{}伤亡", SEAT_NAME[seat as usize]), FontId::new((12.0 * scale).max(8.5), egui::FontFamily::Proportional), cas_text(seat));
            let mut list = st.cas[seat as usize].clone();
            list.sort_by_key(|c| c.typ);
            if list.is_empty() {
                p.text(Pos2::new(r.center().x, (body_top + body_bot) / 2.0), Align2::CENTER_CENTER, "暂无伤亡", FontId::new((11.0 * scale).max(8.0), egui::FontFamily::Proportional), Color32::from_rgba_unmultiplied(90, 95, 105, 115));
            } else {
                let many = list.len() > 12;
                let (tw, th, cols, gx, gy) = if many { (22.0f32, 16.5f32, 5usize, 4.0f32, 4.0f32) } else { (27.0, 20.0, 4, 6.0, 6.0) };
                let tws = tw * scale; let ths = th * scale; let gxs = gx * scale; let gys = gy * scale;
                let rows = (list.len() + cols - 1) / cols;
                let grid_w = cols as f32 * tws + (cols as f32 - 1.0) * gxs;
                let grid_h = rows as f32 * ths + (rows as f32 - 1.0) * gys;
                let start_x = r.center().x - grid_w / 2.0;
                let start_y = body_top + ((body_bot - body_top - grid_h) / 2.0).max(0.0);
                for (i, c) in list.iter().enumerate() {
                    let col = i % cols; let row = i / cols;
                    let x = start_x + col as f32 * (tws + gxs); let y = start_y + row as f32 * (ths + gys);
                    if y + ths > r.bottom() - 2.0 { break; }
                    let tr = Rect::from_min_size(Pos2::new(x, y), Vec2::new(tws, ths));
                    let fill = if c.typ == 1 { Color32::from_rgb(123, 127, 134) } else { seat_color(seat) };
                    p.rect_filled(tr, CornerRadius::same((6.0 * scale).max(2.0) as u8), fill);
                    p.text(tr.center(), Align2::CENTER_CENTER, UNI_CHAR[c.typ as usize], FontId::new(((if many { 10.5 } else { 12.0 }) * scale).max(7.5), egui::FontFamily::Proportional), Color32::WHITE);
                    if self.marks.contains(&c.id) {
                        p.rect_stroke(tr.expand((2.0 * scale).max(1.5)), CornerRadius::same((7.0 * scale).max(3.0) as u8), Stroke::new((2.0 * scale).max(1.5), Color32::from_rgb(255, 248, 230)), StrokeKind::Outside);
                        p.rect_stroke(tr.expand((3.6 * scale).max(2.5)), CornerRadius::same((8.0 * scale).max(3.5) as u8), Stroke::new((1.5 * scale).max(1.2), Color32::from_rgb(92, 111, 126)), StrokeKind::Outside);
                    }
                    cas_hits.push((tr, CasHit { seat, id: c.id, typ: c.typ }));
                }
            }
        }

        // 2) 四家底色
        for seat in 0..4i32 {
            let mut mnx = f64::MAX; let mut mny = f64::MAX; let mut mxx = f64::MIN; let mut mxy = f64::MIN;
            for &(r, c) in &cells()[seat as usize] {
                let (x0, y0) = point_rc(r, c); let (x, y) = rot_xy(x0, y0, self.rot);
                mnx = mnx.min(x); mxx = mxx.max(x); mny = mny.min(y); mxy = mxy.max(y);
            }
            let r = Rect::from_min_max(to_screen(mnx - 21.5, mny - 16.5), to_screen(mxx + 21.5, mxy + 16.5));
            p.rect_filled(r, CornerRadius::same((10.0 * scale).max(4.0) as u8), seat_tint(seat));
        }

        // 3) 公路 / 铁路
        let road_col = Color32::from_rgb(0xc3, 0xb7, 0xa2);
        let rail_col = Color32::from_rgb(0x58, 0x4a, 0x38);
        for k in 0..289usize {
            let Some(n) = model.node(k) else { continue };
            let a = pt(n.r, n.c);
            for &nb in &n.roads { if nb > k { if let Some(n2) = model.node(nb) { p.line_segment([a, pt(n2.r, n2.c)], Stroke::new((1.25 * scale).max(0.7), road_col)); } } }
        }
        for k in 0..289usize {
            let Some(n) = model.node(k) else { continue };
            let a = pt(n.r, n.c);
            for &nb in &n.rails { if nb > k { if let Some(n2) = model.node(nb) { p.line_segment([a, pt(n2.r, n2.c)], Stroke::new((3.0 * scale).max(1.4), rail_col)); } } }
        }

        // 4) 点位：兵站 / 九宫点 / 行营 / 大本营
        for k in 0..289usize {
            let Some(n) = model.node(k) else { continue };
            let c = pt(n.r, n.c);
            if n.camp {
                p.circle_filled(c, 7.4 * scale, Color32::from_rgb(0xff, 0xfa, 0xf0));
                p.circle_stroke(c, 7.4 * scale, Stroke::new((1.35 * scale).max(0.9), Color32::from_rgb(0xa9, 0x8c, 0x5c)));
            } else if n.hq {
                let half = 5.0 * scale;
                let r = Rect::from_center_size(c, Vec2::splat(half * 2.0));
                p.rect_filled(r, CornerRadius::same((1.6 * scale).max(1.0) as u8), Color32::from_rgb(0xfb, 0xe7, 0xb6));
                p.rect_stroke(r, CornerRadius::same((1.6 * scale).max(1.0) as u8), Stroke::new((1.45 * scale).max(0.9), Color32::from_rgb(0x9a, 0x6a, 0x20)), StrokeKind::Inside);
                p.rect_filled(Rect::from_center_size(c, Vec2::splat(4.0 * scale)), CornerRadius::same(1), Color32::from_rgb(0xb8, 0x84, 0x2f));
            } else if n.center {
                p.circle_filled(c, 2.7 * scale, Color32::from_rgb(0xff, 0xfd, 0xf8));
                p.circle_stroke(c, 2.7 * scale, Stroke::new((1.35 * scale).max(0.8), Color32::from_rgb(0x4f, 0x46, 0x3a)));
            } else if n.station {
                p.circle_filled(c, 2.3 * scale, Color32::from_rgb(0xff, 0xfd, 0xf8));
                p.circle_stroke(c, 2.3 * scale, Stroke::new((1.15 * scale).max(0.7), Color32::from_rgb(0x9b, 0x8c, 0x78)));
            }
        }

        // 5) 棋子（行棋动画期间，移动中的棋子在插值位置绘制）
        let anim_frame: Option<(MoveAnim, f32)> = if let Some(a) = self.anim.clone() {
            let t = a.started.elapsed().as_secs_f32() * 1000.0 / a.dur_ms.max(1.0);
            if t >= 1.0 { self.anim = None; None } else { Some((a, t.clamp(0.0, 1.0))) }
        } else { None };
        if let Some((a, _)) = &anim_frame {
            if rect.width() > 0.0 { ui.ctx().request_repaint_after(Duration::from_millis(16)); let _ = a; }
        }
        let compact_piece = scale < 0.78 || self.compact;
        let last_dest: Option<i32> = st.last.as_ref().and_then(|m| st.grid.get((m.ty * 17 + m.tx) as usize).copied().flatten()).map(|i| st.pieces[i].id);
        for piece in st.pieces.iter().filter(|p| !p.dead) {
            if let Some((a, t)) = &anim_frame {
                if *t < 1.0 && piece.r == a.to.0 && piece.c == a.to.1 && piece.seat == a.seat && piece.typ == a.typ && matches!(a.code, 0 | 1 | 4 | 6) { continue; }
            }
            let c = pt(piece.r, piece.c);
            let pw = 28.0 * scale; let ph = 18.0 * scale;
            let r = Rect::from_center_size(c, Vec2::new(pw, ph));
            let base = seat_color(piece.seat);
            p.rect_filled(r.translate(Vec2::new(0.0, 1.6 * scale)), CornerRadius::same((4.5 * scale).max(2.0) as u8), Color32::from_rgba_unmultiplied(20, 15, 8, 55));
            let fill = if last_dest == Some(piece.id) { base.gamma_multiply(1.10) } else { base };
            p.rect_filled(r, CornerRadius::same((4.5 * scale).max(2.0) as u8), fill);
            p.rect_stroke(r, CornerRadius::same((4.5 * scale).max(2.0) as u8), Stroke::new(1.0, base.gamma_multiply(0.72)), StrokeKind::Inside);
            // 顶部高光
            if scale > 0.7 {
                p.line_segment([Pos2::new(r.left() + 3.0 * scale, r.top() + 2.0), Pos2::new(r.right() - 3.0 * scale, r.top() + 2.0)], Stroke::new(1.2, Color32::from_rgba_unmultiplied(255, 255, 255, 52)));
            }
            if self.marks.contains(&piece.id) {
                p.rect_stroke(Rect::from_center_size(c, Vec2::new(pw + 4.0 * scale, ph + 4.0 * scale)), CornerRadius::same(6), Stroke::new(2.2, Color32::WHITE), StrokeKind::Outside);
                p.rect_stroke(Rect::from_center_size(c, Vec2::new(pw + 6.0 * scale, ph + 6.0 * scale)), CornerRadius::same(7), Stroke::new(1.8, Color32::from_rgb(92, 111, 126)), StrokeKind::Outside);
            }
            if self.reveal[piece.seat as usize] {
                let txt = if compact_piece { UNI_CHAR[piece.typ as usize] } else { UNI_NAME[piece.typ as usize] };
                let fs = (if compact_piece { 12.0 } else { 10.2 }) * scale.max(0.68);
                p.text(c, Align2::CENTER_CENTER, txt, FontId::new(fs.max(7.2), egui::FontFamily::Proportional), Color32::WHITE);
            }
        }

        // 5.5) 行棋动画：滑行、残影、吃子/阵亡淡出
        if let Some((a, t)) = &anim_frame {
            let t = *t;
            let ease = 1.0 - (1.0 - t).powi(3);
            let pa = pt(a.from.0, a.from.1); let pb = pt(a.to.0, a.to.1);
            let cur = Pos2::new(pa.x + (pb.x - pa.x) * ease, pa.y + (pb.y - pa.y) * ease);
            let pw = 28.0 * scale; let ph = 18.0 * scale;
            // 残影拖尾（越靠近起点越淡）
            for k in 1..=6 {
                let back = (k as f32 * 0.075).min(ease.max(0.0));
                let tt = (ease - back).max(0.0);
                let gp = Pos2::new(pa.x + (pb.x - pa.x) * tt, pa.y + (pb.y - pa.y) * tt);
                let alpha = ((6 - k) as f32 / 6.0 * (55.0 * (1.0 - t * 0.4))) as u8;
                let sc = 1.0 - k as f32 * 0.04;
                p.rect_filled(Rect::from_center_size(gp, Vec2::new(pw * sc, ph * sc)), CornerRadius::same((4.5 * scale).max(2.0) as u8), Color32::from_rgba_unmultiplied(255, 214, 128, alpha));
            }
            // 目标点光晕
            let glow_r = (22.0 - 8.0 * t) * scale;
            p.circle_filled(pb, glow_r, Color32::from_rgba_unmultiplied(245, 158, 11, (60.0 * (1.0 - t)) as u8));
            p.circle_stroke(pb, glow_r, Stroke::new((2.4 * scale).max(1.0), Color32::from_rgba_unmultiplied(217, 119, 6, (190.0 * (1.0 - t * 0.5)) as u8)));
            // 被吃/被排/被扛的目标棋子淡出
            if let Some(d) = &a.def {
                let fade = (1.0 - t).clamp(0.0, 1.0);
                let sc = 1.0 - 0.28 * t;
                let vr = Rect::from_center_size(pb, Vec2::new(pw * sc, ph * sc));
                let vc = seat_color(d.seat); let alpha = (230.0 * fade) as u8;
                p.rect_filled(vr, CornerRadius::same((4.5 * scale).max(2.0) as u8), Color32::from_rgba_unmultiplied(vc.r(), vc.g(), vc.b(), alpha));
                if self.reveal[d.seat as usize] {
                    let txt = if compact_piece { UNI_CHAR[d.typ as usize] } else { UNI_NAME[d.typ as usize] };
                    p.text(pb, Align2::CENTER_CENTER, txt, FontId::new((if compact_piece { 12.0 } else { 10.2 } * scale).max(7.2), egui::FontFamily::Proportional), Color32::from_rgba_unmultiplied(255, 255, 255, alpha));
                }
            }
            // 行棋中的棋子本体
            let base = seat_color(a.seat);
            let mr = Rect::from_center_size(cur, Vec2::new(pw * 1.06, ph * 1.06));
            p.rect_filled(mr.translate(Vec2::new(0.0, 2.2 * scale)), CornerRadius::same((5.0 * scale).max(2.0) as u8), Color32::from_rgba_unmultiplied(20, 15, 8, 70));
            p.rect_filled(mr, CornerRadius::same((5.0 * scale).max(2.0) as u8), base.gamma_multiply(1.10));
            p.rect_stroke(mr, CornerRadius::same((5.0 * scale).max(2.0) as u8), Stroke::new((1.6 * scale).max(1.0), Color32::from_rgb(255, 244, 214)), StrokeKind::Inside);
            if self.reveal[a.seat as usize] {
                let txt = if compact_piece { UNI_CHAR[a.typ as usize] } else { UNI_NAME[a.typ as usize] };
                p.text(cur, Align2::CENTER_CENTER, txt, FontId::new((if compact_piece { 12.0 } else { 10.2 } * scale).max(7.2), egui::FontFamily::Proportional), Color32::WHITE);
            }
        }

        // 6) 本步走子高亮
        let show_overlay = match self.var.as_ref().filter(|v| v.active) { Some(v) => !v.moves.is_empty(), None => self.step > 0 };
        if show_overlay {
            if let Some(lm) = &st.last {
                if lm.fy != lm.ty || lm.fx != lm.tx {
                    let a = pt(lm.fy, lm.fx); let b = pt(lm.ty, lm.tx);
                    let gold = Color32::from_rgb(217, 119, 6);
                    let soft = Color32::from_rgba_unmultiplied(255, 253, 248, 235);
                    let rr = 15.5 * scale;
                    p.circle_filled(a, rr, Color32::from_rgba_unmultiplied(255, 248, 235, 46));
                    p.circle_stroke(a, rr, Stroke::new(4.2 * scale, soft));
                    dashed_circle(&p, a, rr, gold, (2.0 * scale).max(1.0), 4.5 * scale);
                    p.circle_filled(b, 16.0 * scale, Color32::from_rgba_unmultiplied(245, 158, 11, 34));
                    p.circle_stroke(b, 16.0 * scale, Stroke::new(4.8 * scale, soft));
                    p.circle_stroke(b, 16.0 * scale, Stroke::new((2.6 * scale).max(1.2), gold));
                    let d = b - a; let len = d.length();
                    if len > 1.0 {
                        let u = d / len; let pv = Vec2::new(-u.y, u.x);
                        let s = a + u * (rr + 1.0 * scale); let e = b - u * (17.5 * scale);
                        if (e - s).dot(u) > 9.0 * scale {
                            p.line_segment([s, e], Stroke::new(4.8 * scale, soft));
                            dashed_line(&p, s, e, gold, (2.6 * scale).max(1.2), 7.0 * scale, 5.0 * scale);
                        }
                        let tip = b - u * (18.0 * scale); let back = tip - u * (9.5 * scale);
                        let tri = vec![tip, back + pv * (5.2 * scale), back - pv * (5.2 * scale)];
                        p.add(egui::Shape::convex_polygon(tri, gold, Stroke::new(1.2 * scale, Color32::from_rgb(255, 253, 248))));
                    }
                }
            }
        }

        // 7) 变着：选中环与合法落点
        if let Some(v) = self.var.as_ref().filter(|v| v.active) {
            if let Some((sr, sc)) = v.selected {
                let c = pt(sr, sc);
                p.circle_stroke(c, 16.5 * scale, Stroke::new((2.4 * scale).max(1.2), C_GOLD));
            }
            for t in &v.legal {
                let c = pt(t.r, t.c);
                if t.cap_id.is_some() {
                    p.circle_filled(c, 13.5 * scale, Color32::from_rgba_unmultiplied(196, 68, 54, 38));
                    p.circle_stroke(c, 13.5 * scale, Stroke::new((2.2 * scale).max(1.1), Color32::from_rgb(196, 68, 54)));
                } else {
                    p.circle_filled(c, 10.5 * scale, Color32::from_rgba_unmultiplied(54, 138, 98, 62));
                    p.circle_stroke(c, 10.5 * scale, Stroke::new((1.8 * scale).max(1.0), Color32::from_rgb(42, 128, 88)));
                }
            }
        }

        // 8) 悬停与点击
        let response = ui.interact(rect, ui.id().with("board_hit"), Sense::click());
        let pointer = response.hover_pos().or_else(|| ui.input(|i| i.pointer.hover_pos()));
        let mut hover_k: Option<usize> = None;
        if let Some(mouse) = pointer {
            if rect.contains(mouse) {
                let mut best = f32::MAX;
                for k in 0..289usize { if let Some(n) = model.node(k) {
                    let c = pt(n.r, n.c); let d = (c - mouse).length();
                    if d < (13.0 * scale).max(7.0) && d < best { best = d; hover_k = Some(k); }
                }}
            }
        }
        self.hover_node = hover_k;
        if let Some(k) = hover_k {
            if let Some(n) = model.node(k) {
                let c = pt(n.r, n.c);
                p.circle_stroke(c, (15.0 * scale).max(8.0), Stroke::new(1.4, Color32::from_rgba_unmultiplied(226, 176, 85, 190)));
                let kind = if n.hq { "大本营" } else if n.camp { "行营" } else if n.center { "九宫节点" } else { "兵站" };
                let mut extra = String::new();
                if let Some(pid) = st.grid.get(k).copied().flatten() {
                    let pc = &st.pieces[pid];
                    extra = if self.reveal[pc.seat as usize] { format!(" · {} {} · {}", SEAT_NAME[pc.seat as usize], UNI_NAME[pc.typ as usize], if pc.dead { "阵亡" } else { "在盘" }) } else { format!(" · {} 暗牌", SEAT_NAME[pc.seat as usize]) };
                }
                let txt = format!("{} ({},{}){}", kind, n.r, n.c, extra);
                let pos = Pos2::new(rect.left() + 10.0, rect.bottom() - 13.0);
                p.text(pos, Align2::LEFT_CENTER, txt, FontId::new(11.0, egui::FontFamily::Proportional), C_MUTED);
            }
        }

        if response.clicked() {
            if let Some(mouse) = response.interact_pointer_pos() {
                let mut best = f32::MAX; let mut hit: Option<usize> = None;
                for k in 0..289usize { if let Some(n) = model.node(k) {
                    let c = pt(n.r, n.c); let d = (c - mouse).length();
                    if d < (13.0 * scale).max(7.0) && d < best { best = d; hit = Some(k); }
                }}
                if let Some(k) = hit { self.handle_board_click(g, k, &st); }
            }
        } else if response.secondary_clicked() {
            if let Some(mouse) = response.interact_pointer_pos() {
                // 先判断是否点在伤亡区棋子上：右键弹出伤亡棋子菜单
                let cas_hit = cas_hits.iter().find(|(r, _)| r.contains(mouse)).map(|(_, h)| *h);
                if let Some(h) = cas_hit {
                    let (death_step, var_mode) = death_step_ctx(g, self.var.as_ref(), h.id);
                    self.cas_menu = Some(CasMenu { pos: mouse + Vec2::new(4.0, 4.0), hit: h, death_step, var_mode, opened: Instant::now() });
                } else {
                    let mut best = f32::MAX; let mut hit: Option<usize> = None;
                    for k in 0..289usize { if let Some(n) = model.node(k) {
                        let c = pt(n.r, n.c); let d = (c - mouse).length();
                        if d < (13.0 * scale).max(7.0) && d < best { best = d; hit = Some(k); }
                    }}
                    if let Some(k) = hit { if let Some(pid) = st.grid.get(k).copied().flatten() {
                        let id = st.pieces[pid].id;
                        if self.marks.contains(&id) { self.marks.remove(&id); self.toast("已取消棋子记号"); } else { self.marks.insert(id); self.toast("已添加棋子记号"); }
                        self.save_current_meta();
                    }}
                }
            }
        }
        // 触屏/长按 0.5 秒同样弹出伤亡棋子菜单
        {
            let primary_down = ui.input(|i| i.pointer.primary_down());
            let pointer_now = ui.input(|i| i.pointer.hover_pos());
            if !primary_down { self.cas_hold = None; }
            else if self.cas_menu.is_none() {
                let cas_under = pointer_now.and_then(|pos| cas_hits.iter().find(|(r, _)| r.contains(pos)).map(|(_, h)| *h));
                if let Some(h) = cas_under {
                    let fire = match self.cas_hold { Some((old, t)) if old.id == h.id => t.elapsed() >= Duration::from_millis(500), _ => { self.cas_hold = Some((h, Instant::now())); false } };
                    if fire {
                        let (death_step, var_mode) = death_step_ctx(g, self.var.as_ref(), h.id);
                        let pos = pointer_now.unwrap_or(rect.center());
                        self.cas_menu = Some(CasMenu { pos: pos + Vec2::new(4.0, 4.0), hit: h, death_step, var_mode, opened: Instant::now() });
                        self.cas_hold = None;
                        ctx.request_repaint();
                    } else { ctx.request_repaint_after(Duration::from_millis(40)); }
                } else { self.cas_hold = None; }
            }
        }
        let _ = ctx;
    }

    fn handle_board_click(&mut self, g: &Game, k: usize, st: &State) {
        let r = (k / 17) as i32; let c = (k % 17) as i32;
        if let Some(v) = self.var.as_ref().filter(|v| v.active) {
            if v.ended { self.toast("变着已终局，可点击「退一步」回退或「退出推演」"); return; }
            if v.thinking { return; }
            if v.auto_running && v.next_seat != v.human_seat { self.toast("辅助推演进行中，轮到主视角方时再手动走棋"); return; }
            let next = v.next_seat;
            if let Some(sel) = v.selected {
                if v.legal.iter().any(|t| t.r == r && t.c == c) {
                    if self.apply_var_move(g, sel, (r, c)) { self.after_auto_manual(g); }
                    return;
                }
            }
            if let Some(pid) = st.grid.get(k).copied().flatten() {
                let piece = &st.pieces[pid];
                if piece.seat == next {
                    if piece.typ == 11 || piece.typ == 12 { self.toast("地雷、军旗不可移动"); return; }
                    let tg = legal_targets(st, next, piece.r, piece.c);
                    if tg.is_empty() { self.toast("该棋子当前无合法走法"); return; }
                    if let Some(v) = self.var.as_mut() { v.selected = Some((piece.r, piece.c)); v.legal = tg; }
                } else {
                    self.toast(format!("当前轮到{}，请选择{}棋子", SEAT_NAME[next as usize], SEAT_NAME[next as usize]));
                }
            } else if let Some(v) = self.var.as_mut() { v.selected = None; v.legal.clear(); }
        } else {
            if let Some(pid) = st.grid.get(k).copied().flatten() {
                let piece = &st.pieces[pid];
                let rank = if self.reveal[piece.seat as usize] { UNI_NAME[piece.typ as usize] } else { "暗牌（点击左侧玩家卡片明牌）" };
                self.toast(format!("{} {} · 坐标({},{}) · 右键点击可添加/取消记号", SEAT_NAME[piece.seat as usize], rank, r, c));
            }
        }
    }
}

// ---------------- 右栏 / 弹窗 ----------------
fn speed_label(sp: f32) -> String {
    if (sp - sp.round()).abs() < 1e-6 { format!("{}×", sp.round() as i32) } else { format!("{}×", sp) }
}
fn truncate_chars(s: &str, max_chars: usize) -> String {
    let mut out = String::new();
    for (i, ch) in s.chars().enumerate() { if i >= max_chars { return format!("{}…", out); } out.push(ch); }
    out
}
fn death_step_of(g: &Game, id: i32) -> usize {
    for k in 0..=g.moves.len() {
        let st = compute_state(g, k);
        if let Some(p) = st.pieces.iter().find(|p| p.id == id) { if p.dead { return k; } }
    }
    g.moves.len()
}

fn death_step_ctx(g: &Game, var: Option<&Variation>, id: i32) -> (usize, bool) {
    if let Some(v) = var.filter(|v| v.active) {
        for k in 1..=v.moves.len() {
            let st = compute_var_state_for(g, v.base_step, &v.moves[..k]);
            if let Some(p) = st.pieces.iter().find(|p| p.id == id) { if p.dead { return (k, true); } }
        }
        return (v.moves.len(), true);
    }
    (death_step_of(g, id), false)
}

fn key_turns(g: &Game) -> Vec<(usize, String)> {
    let mut out = Vec::new();
    for (i, m) in g.moves.iter().enumerate() {
        let important = m.code == 6 || m.code == 4 || m.code == 3 || (m.code == 1 && m.def.as_ref().map(|d| d.typ <= 4).unwrap_or(false)) || (m.code == 2 && m.typ <= 3);
        if important { out.push((i + 1, friendly_move(g, m))); }
    }
    if out.len() > 80 { out.truncate(80); }
    out
}
fn nav_button(ui: &mut Ui, text: &str, w: f32, h: f32, navy: bool, enabled: bool) -> egui::Response {
    let (fill, fg) = if !enabled { (Color32::from_rgb(232, 228, 220), Color32::from_rgb(170, 170, 170)) }
        else if navy { (C_NAVY, Color32::WHITE) } else { (C_SOFT, C_INK) };
    let b = egui::Button::new(RichText::new(text).size(13.0).color(fg)).fill(fill).stroke(Stroke::new(if navy && enabled { 0.0 } else { 1.0 }, C_LINE)).corner_radius(10).min_size(Vec2::new(w, h));
    ui.add_enabled(enabled, b)
}

impl ReplayApp {
    fn draw_right(&mut self, ui: &mut Ui, game: Option<&Game>) {
        let Some(g) = game else {
            section_title(ui, "当前记录");
            ui.add_space(8.0);
            ui.label(RichText::new("导入棋谱后，这里显示当前走法、可点击的走子历史与播放控制。").size(12.0).color(C_MUTED));
            return;
        };
        let in_var = self.var.as_ref().map(|v| v.active).unwrap_or(false);
        let st = self.state_for_display(g);
        let hints = self.get_hints(g);
        section_title(ui, "当前记录");
        let (line1, ended) = if let Some(v) = self.var.as_ref().filter(|v| v.active) {
            (format!("{} / {} · 推演乾坤（基准第 {} 步）", v.base_step + v.moves.len(), g.moves.len(), v.base_step), v.ended)
        } else {
            let ended = self.step == g.moves.len() && matches!(g.end.kind.as_str(), "flag"|"normal"|"draw"|"forcequit"|"reqquit"|"quit8");
            (format!("{} / {} · {}", self.step, g.moves.len(), if self.step == 0 { "初始状态" } else if ended { "已终局" } else { "行棋中" }), ended)
        };
        ui.label(RichText::new(line1).size(if self.compact { 10.5 } else { 11.5 }).color(C_MUTED));
        ui.add_space(2.0);
        // 走法说明
        let desc = if let Some(v) = self.var.as_ref().filter(|v| v.active) {
            if !v.notice.is_empty() { v.notice.clone() }
            else if let Some(last) = v.moves.last() { format!("变着第 {} 手 · {}", v.moves.len(), friendly_move(g, last)) }
            else { format!("推演乾坤 · 基准第 {} 步 · 当前轮到{}", v.base_step, SEAT_NAME[v.next_seat as usize]) }
        } else if self.step == 0 {
            "已载入复盘，当前为初始布局".to_string()
        } else {
            let m = &g.moves[self.step - 1];
            let mut s = format!("第 {} 步 · {}", self.step, friendly_move(g, m));
            if self.step == g.moves.len() { s.push_str(&format!(" · {}", end_text(g))); }
            s
        };
        Frame::default().fill(Color32::from_rgb(252, 250, 245)).corner_radius(8).inner_margin(Margin::symmetric(8, 6)).show(ui, |ui| {
            ui.set_min_width(ui.available_width());
            ui.label(RichText::new(desc).size(if self.compact { 11.0 } else { 12.0 }).color(C_INK));
        });
        if !in_var && self.step > 0 {
            let mut cur_hints: Vec<&Hint> = hints.iter().filter(|h| h.step == self.step).collect();
            cur_hints.sort_by_key(|h| if h.kind == 2 { 0 } else { 1 });
            if let Some(h) = cur_hints.first() {
                let (bg, fg, badge) = if h.kind == 2 { (Color32::from_rgb(253, 236, 233), Color32::from_rgb(165, 48, 38), "失误") } else { (Color32::from_rgb(232, 245, 236), Color32::from_rgb(35, 112, 72), "妙手") };
                Frame::default().fill(bg).corner_radius(8).inner_margin(Margin::symmetric(8, 4)).show(ui, |ui| {
                    ui.set_max_width(ui.available_width());
                    ui.label(RichText::new(format!("{} · {}：{}", badge, h.typ, h.detail)).size(if self.compact { 10.0 } else { 10.8 }).color(fg));
                });
            }
        }
        ui.add_space(2.0);
        // 标签页
        ui.horizontal(|ui| {
            ui.label(RichText::new("原始记录").size(11.0).strong().color(C_INK));
            ui.add_space(6.0);
            if ui.add(egui::Button::new(RichText::new("走法").size(11.0).color(C_MUTED)).frame(false)).clicked() { self.toast("走法：点击历史或棋盘点位查看；推演时可直接点击棋子走子"); }
            if ui.add(egui::Button::new(RichText::new("标签").size(11.0).color(C_MUTED)).frame(false)).clicked() {
                self.note_buf = g.user_note.clone(); self.tags_buf = g.user_tags.join("、"); self.modal = Modal::Note;
            }
            if ui.add(egui::Button::new(RichText::new("备注").size(11.0).color(C_MUTED)).frame(false)).clicked() {
                self.note_buf = g.user_note.clone(); self.tags_buf = g.user_tags.join("、"); self.modal = Modal::Note;
            }
            if !g.user_tags.is_empty() { ui.label(RichText::new(format!("· {}", g.user_tags.join(" / "))).size(10.0).color(C_GOLD_DARK)); }
        });
        ui.add_space(2.0);
        // 关键回合 / 推演乾坤
        let base_kt = key_turns(g);
        let mut kt_steps: HashSet<usize> = base_kt.iter().map(|(s, _)| *s).collect();
        for h in &hints { kt_steps.insert(h.step); }
        let kt_n = kt_steps.len();
        let avail_w = ui.available_width();
        ui.horizontal(|ui| {
            let bw = ((avail_w - 6.0) * 0.45).floor();
            if soft_button_sized(ui, &format!("关键回合 {}", kt_n.min(99)), bw, 34.0).clicked() {
                self.key_steps_modal = base_kt.iter().map(|(s, t)| (*s, t.clone(), String::new())).collect();
                self.modal = Modal::KeyTurns;
            }
            let b2 = if in_var { "推演乾坤中" } else { "推演乾坤 ⑂" };
            let resp = ui.add_enabled(!in_var, egui::Button::new(RichText::new(b2).size(if self.compact { 11.5 } else { 13.0 }).color(Color32::WHITE)).fill(C_NAVY).corner_radius(10).min_size(Vec2::new((avail_w - bw - 6.0).floor(), 34.0)));
            if resp.clicked() { let stp = self.step; self.start_variation(g, stp); }
        });
        ui.add_space(3.0);
        // 走子历史
        let head_h = 30.0;
        let remain = ui.available_height();
        let reserve = if in_var { 262.0 } else if self.compact { 146.0 } else { 176.0 };
        let hist_h = (remain - reserve).max(70.0);
        let hist_frame = Frame::default().fill(Color32::WHITE).stroke(Stroke::new(1.0, C_LINE)).corner_radius(10).inner_margin(Margin::symmetric(8, 6));
        hist_frame.show(ui, |ui| {
            ui.set_min_width(ui.available_width());
            ui.set_max_height(hist_h);
            ui.horizontal(|ui| {
                ui.label(RichText::new(format!("走子历史 {} 步", g.moves.len())).size(11.5).strong().color(C_INK));
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    label_pill(ui, &format!("变着库 {}", g.variations.len()), C_GOLD_LIGHT, C_GOLD_DARK, 9.5);
                });
            });
            ui.add_space(2.0);
            let list_h = (ui.available_height() - 2.0).max(40.0);
            let scroll_target = self.scroll_to_step.take();
            let var_snap = self.var.as_ref().filter(|v| v.active).cloned();
            ScrollArea::vertical().max_height(list_h).auto_shrink([false, false]).show(ui, |ui| {
                let total = g.moves.len();
                for i in 0..=total {
                    if i > 0 { let m = &g.moves[i - 1];
                        let row_h = if self.compact { 19.0 } else { 21.0 };
                        let (rect, resp) = ui.allocate_exact_size(Vec2::new(ui.available_width(), row_h), Sense::click());
                        let is_cur = !in_var && i == self.step;
                        let fill = if is_cur { C_NAVY } else if resp.hovered() && !in_var { Color32::from_rgb(245, 239, 226) } else { Color32::TRANSPARENT };
                        if fill != Color32::TRANSPARENT { ui.painter().rect_filled(rect, CornerRadius::same(5), fill); }
                        let col = if is_cur { Color32::WHITE } else { C_INK };
                        let txt = format!("{}  {}", i, truncate_chars(&friendly_move(g, m), if self.compact { 18 } else { 24 }));
                        ui.painter().text(rect.left_top() + Vec2::new(6.0, row_h / 2.0), Align2::LEFT_CENTER, txt, FontId::new(if self.compact { 9.8 } else { 10.8 }, egui::FontFamily::Proportional), col);
                        if scroll_target == Some(i) { ui.scroll_to_rect(rect, Some(Align::Center)); }
                        if resp.clicked() {
                            if in_var { self.toast("已退出推演乾坤，跳转到所选步"); }
                            self.goto_step_anim(g, i, 300.0);
                        }
                    }
                }
                if let Some(v) = var_snap.as_ref() {
                    // 变着手数
                    let row_h = if self.compact { 19.0 } else { 21.0 };
                    for (j, m) in v.moves.iter().enumerate() {
                        let (rect, _) = ui.allocate_exact_size(Vec2::new(ui.available_width(), row_h), Sense::hover());
                        ui.painter().rect_filled(rect, CornerRadius::same(5), C_GOLD_LIGHT);
                        let txt = format!("变着#{}  {}", j + 1, truncate_chars(&friendly_move(g, m), if self.compact { 16 } else { 21 }));
                        ui.painter().text(rect.left_top() + Vec2::new(6.0, row_h / 2.0), Align2::LEFT_CENTER, txt, FontId::new(if self.compact { 9.8 } else { 10.8 }, egui::FontFamily::Proportional), C_GOLD_DARK);
                        if scroll_target == Some(v.base_step + j + 1) { ui.scroll_to_rect(rect, Some(Align::Center)); }
                    }
                    let rem = total.saturating_sub(v.base_step);
                    for j in 0..rem {
                        let i = v.base_step + j + 1; let m = &g.moves[i - 1];
                        let (rect, resp) = ui.allocate_exact_size(Vec2::new(ui.available_width(), row_h), Sense::click());
                        if resp.hovered() { ui.painter().rect_filled(rect, CornerRadius::same(5), Color32::from_rgb(245, 239, 226)); }
                        let txt = format!("{}  {}", i, truncate_chars(&friendly_move(g, m), if self.compact { 18 } else { 24 }));
                        ui.painter().text(rect.left_top() + Vec2::new(6.0, row_h / 2.0), Align2::LEFT_CENTER, txt, FontId::new(if self.compact { 9.5 } else { 10.5 }, egui::FontFamily::Proportional), C_FAINT);
                        if resp.clicked() { self.toast("已退出推演乾坤，跳转到所选步"); self.goto_step_anim(g, i, 300.0); }
                    }
                }
            });
        });
        ui.add_space(4.0);
        if in_var { self.draw_var_card(ui, g); }
        else { self.draw_playback(ui, g, &st, ended); }
    }

    fn draw_playback(&mut self, ui: &mut Ui, g: &Game, _st: &State, _ended: bool) {
        let avail_w = ui.available_width();
        // 播放动画行：复选框 + 同高同形状的“播放/暂停”按钮与速度下拉
        const SPEEDS: [f32; 6] = [0.25, 0.5, 0.75, 1.0, 2.0, 3.0];
        let row_h = if self.compact { 26.0 } else { 30.0 };
        ui.allocate_ui_with_layout(Vec2::new(avail_w, row_h), Layout::left_to_right(Align::Center), |ui| {
            ui.set_min_height(row_h);
            if ui.checkbox(&mut self.play_anim, RichText::new("播放行棋动画").size(if self.compact { 10.0 } else { 11.0 }).color(C_INK)).changed() && !self.play_anim { self.anim = None; }
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                ui.spacing_mut().item_spacing.x = 6.0;
                let sbtn = egui::Button::new(RichText::new(speed_label(SPEEDS[self.speed_idx])).size(if self.compact { 10.0 } else { 11.0 }).color(C_INK)).fill(Color32::WHITE).stroke(Stroke::new(1.0, C_LINE)).corner_radius(8).min_size(Vec2::new(if self.compact { 56.0 } else { 62.0 }, row_h));
                let sresp = ui.add(sbtn);
                let ac = Pos2::new(sresp.rect.right() - 11.0, sresp.rect.center().y);
                ui.painter().add(egui::Shape::convex_polygon(vec![ac + Vec2::new(-3.5, -2.0), ac + Vec2::new(3.5, -2.0), ac + Vec2::new(0.0, 2.8)], C_MUTED, Stroke::NONE));
                if sresp.clicked() { self.speed_menu_open = !self.speed_menu_open; }
                let anchor = sresp.rect;
                if self.speed_menu_open {
                    let ctx = ui.ctx().clone();
                    let screen = ctx.screen_rect();
                    let mw = if self.compact { 78.0 } else { 92.0 };
                    let ih = if self.compact { 22.0 } else { 25.0 };
                    let mh = ih * SPEEDS.len() as f32 + 14.0;
                    let total_w = mw + 12.0;
                    let px = (anchor.right() - total_w).clamp(screen.left() + 8.0, screen.right() - total_w - 8.0);
                    let py = (anchor.top() - mh - 4.0).clamp(screen.top() + 8.0, screen.bottom() - mh - 8.0);
                    let area = egui::Area::new(egui::Id::new("speed_menu")).order(egui::Order::Foreground).fixed_pos(Pos2::new(px, py));
                    let ar = area.show(&ctx, |ui| {
                        Frame::default().fill(Color32::WHITE).stroke(Stroke::new(1.0, C_LINE)).corner_radius(9).inner_margin(Margin::same(6)).show(ui, |ui| {
                            ui.set_min_width(mw);
                            ui.spacing_mut().item_spacing.y = 2.0;
                            for (i, sp) in SPEEDS.iter().enumerate() {
                                let sel = self.speed_idx == i;
                                let txt = speed_label(*sp);
                                let b = egui::Button::new(RichText::new(txt).size(if self.compact { 10.5 } else { 11.5 }).color(if sel { Color32::WHITE } else { C_INK })).fill(if sel { C_BLUE } else { Color32::TRANSPARENT }).stroke(Stroke::NONE).corner_radius(6).min_size(Vec2::new(mw, ih));
                                if ui.add(b).clicked() { self.speed_idx = i; self.speed_menu_open = false; }
                            }
                        });
                    });
                    let ptr = ctx.pointer_latest_pos().unwrap_or(Pos2::ZERO);
                    if ctx.input(|i| i.key_pressed(egui::Key::Escape)) { self.speed_menu_open = false; }
                    else if ctx.input(|i| i.pointer.any_pressed()) && !ar.response.rect.contains(ptr) && !anchor.contains(ptr) { self.speed_menu_open = false; }
                }
                let plabel = if self.playing { "暂停" } else { "播放" };
                let pbtn = egui::Button::new(RichText::new(plabel).size(if self.compact { 10.0 } else { 11.0 }).color(if g.moves.len() > 0 { C_INK } else { Color32::from_gray(130) })).fill(Color32::WHITE).stroke(Stroke::new(1.0, C_LINE)).corner_radius(8).min_size(Vec2::new(if self.compact { 48.0 } else { 54.0 }, row_h));
                let play_btn = ui.add_enabled(g.moves.len() > 0, pbtn);
                if play_btn.clicked() { self.playing = !self.playing; if self.playing { if self.step >= g.moves.len() { self.step = 0; } self.next_play_at = Instant::now() + Duration::from_millis(120); } }
            });
        });
        ui.add_space(2.0);
        let h = if self.compact { 30.0 } else { 38.0 };
        let bw = (avail_w - 6.0) / 2.0;
        ui.horizontal(|ui| {
            if nav_button(ui, "上一步", bw, h, false, self.step > 0).clicked() { self.playing = false; self.step_prev(g); }
            if nav_button(ui, "下一步", bw, h, true, self.step < g.moves.len()).clicked() { self.playing = false; self.step_next(g); }
        });
        ui.horizontal(|ui| {
            if nav_button(ui, "首步", bw, h, false, self.step > 0).clicked() { self.playing = false; self.step = 0; self.anim = None; self.scroll_to_step = Some(0); }
            if nav_button(ui, "末步", bw, h, false, self.step < g.moves.len()).clicked() { self.goto_step_anim(g, g.moves.len(), 300.0); }
        });
    }

    fn draw_var_card(&mut self, ui: &mut Ui, g: &Game) {
        let Some(v) = self.var.as_ref().cloned() else { return };
        Frame::default().fill(C_NAVY).corner_radius(12).inner_margin(Margin::symmetric(9, 8)).show(ui, |ui| {
            ui.set_min_width(ui.available_width());
            ui.spacing_mut().item_spacing.x = 4.0;
            ui.label(RichText::new(format!("推演乾坤 · 基准第 {} 步 · 已走 {} 手", v.base_step, v.moves.len())).size(if self.compact { 10.0 } else { 11.5 }).strong().color(C_GOLD_LIGHT));
            let cur_txt = if v.ended { "当前：已终局".to_string() }
                else if v.thinking { format!("当前：{} · 思考中…", SEAT_NAME[v.next_seat as usize]) }
                else if v.auto_running && v.next_seat == v.human_seat { format!("当前：{}（主视角）· 等待手动走棋", SEAT_NAME[v.next_seat as usize]) }
                else { format!("当前：{}", SEAT_NAME[v.next_seat as usize]) };
            ui.label(RichText::new(cur_txt).size(if self.compact { 10.0 } else { 11.0 }).color(Color32::from_rgb(205, 213, 227)));
            ui.add_space(3.0);
            let w = ui.available_width();
            let bw = ((w - 8.0) / 3.0).floor();
            let bh = if self.compact { 25.0 } else { 30.0 };
            ui.horizontal(|ui| {
                ui.spacing_mut().item_spacing.x = 4.0;
                let undo_ok = !v.moves.is_empty() && !v.thinking && !v.auto_running && self.pending.is_none();
                let step_ok = !v.thinking && !v.ended && !v.auto_running && self.pending.is_none();
                let btn_dis = Color32::from_rgb(150, 141, 122);
                let txt_dis = Color32::from_rgb(105, 101, 94);
                let b1 = egui::Button::new(RichText::new("退一步").size(if self.compact { 10.0 } else { 11.5 }).color(if undo_ok { C_INK } else { txt_dis })).fill(if undo_ok { C_GOLD } else { btn_dis }).stroke(Stroke::NONE).corner_radius(8).min_size(Vec2::new(bw, bh));
                if ui.add_enabled(undo_ok, b1).clicked() { self.undo_var_move(g); }
                let b2 = egui::Button::new(RichText::new("走一步").size(if self.compact { 10.0 } else { 11.5 }).color(if step_ok { C_INK } else { txt_dis })).fill(if step_ok { C_GOLD } else { btn_dis }).stroke(Stroke::NONE).corner_radius(8).min_size(Vec2::new(bw, bh));
                if ui.add_enabled(step_ok, b2).clicked() { self.start_engine_move(g, false); }
                let auto_txt = if v.auto_running { "停止推演" } else { "辅助推演" };
                let auto_ok = if v.auto_running { true } else { !v.thinking && !v.ended && self.pending.is_none() };
                let b3 = egui::Button::new(RichText::new(auto_txt).size(if self.compact { 10.0 } else { 11.5 }).color(if auto_ok { Color32::WHITE } else { Color32::from_gray(120) })).fill(if v.auto_running { C_RED } else { C_BLUE }).corner_radius(8).min_size(Vec2::new(bw, bh));
                if ui.add_enabled(auto_ok, b3).clicked() { self.run_var_auto(g); }
            });
            ui.add_space(2.0);
            ui.horizontal(|ui| {
                ui.spacing_mut().item_spacing.x = 4.0;
                let bw2 = ((ui.available_width() - 4.0) / 2.0).floor();
                let b1 = egui::Button::new(RichText::new("保存分支").size(if self.compact { 9.5 } else { 10.5 }).color(Color32::from_rgb(215, 221, 232))).fill(C_NAVY).stroke(Stroke::new(1.0, Color32::from_rgb(66, 78, 100))).corner_radius(7).min_size(Vec2::new(bw2, if self.compact { 22.0 } else { 26.0 }));
                if ui.add(b1).clicked() { self.save_var_branch(g); }
                let b2 = egui::Button::new(RichText::new("退出推演").size(if self.compact { 9.5 } else { 10.5 }).color(Color32::from_rgb(215, 221, 232))).fill(C_NAVY).stroke(Stroke::new(1.0, Color32::from_rgb(66, 78, 100))).corner_radius(7).min_size(Vec2::new(bw2, if self.compact { 22.0 } else { 26.0 }));
                if ui.add_enabled(!v.thinking && !v.auto_running, b2).clicked() { self.exit_variation(); }
            });
            ui.add_space(3.0);
            // 引擎选择放在卡片最底部：下拉列表向下展开到卡片外空白处，不再遮挡“保存分支/退出推演”按钮
            ui.horizontal(|ui| {
                ui.spacing_mut().item_spacing.x = 5.0;
                ui.label(RichText::new("引擎").size(if self.compact { 10.0 } else { 11.0 }).color(Color32::from_rgb(190, 198, 214)));
                let names = [("council", "三军"), ("fenghuo", "烽火"), ("xinghuo", "星火"), ("liaoyuan", "燎原"), ("qianchen", "前尘 · 二人60格"), ("acg", "ACG · 二人60格")];
                let cur_name = names.iter().find(|(k, _)| *k == self.var_engine).map(|(_, n)| *n).unwrap_or("三军");
                let btn = egui::Button::new(RichText::new(cur_name).size(if self.compact { 10.0 } else { 11.0 }).color(C_INK)).fill(Color32::WHITE).stroke(Stroke::new(1.0, C_LINE)).corner_radius(7).min_size(Vec2::new(if self.compact { 108.0 } else { 128.0 }, if self.compact { 22.0 } else { 25.0 }));
                let resp = ui.add(btn);
                // 用绘制三角形代替字体箭头，避免字体缺字显示成方框
                let ac = Pos2::new(resp.rect.right() - 13.0, resp.rect.center().y);
                ui.painter().add(egui::Shape::convex_polygon(vec![ac + Vec2::new(-4.0, -2.0), ac + Vec2::new(4.0, -2.0), ac + Vec2::new(0.0, 3.0)], C_INK, Stroke::NONE));
                if resp.clicked() { self.engine_menu_open = !self.engine_menu_open; }
                let anchor = resp.rect;
                if self.engine_menu_open {
                    // 自绘浮层菜单：向面板左侧（棋盘空白区）展开，绝不遮挡右侧卡片里的任何按钮
                    let ctx = ui.ctx().clone();
                    let clip_left = ui.clip_rect().left();
                    let screen = ctx.screen_rect();
                    let mw = if self.compact { 140.0 } else { 150.0 };
                    let ih = if self.compact { 22.0 } else { 25.0 };
                    let mh = ih * names.len() as f32 + 14.0;
                    let total_w = mw + 12.0;
                    let px = (clip_left - 10.0 - total_w).max(screen.left() + 8.0);
                    let py = (anchor.bottom() - mh).clamp(screen.top() + 8.0, screen.bottom() - mh - 8.0);
                    let area = egui::Area::new(egui::Id::new("var_engine_menu")).order(egui::Order::Foreground).fixed_pos(Pos2::new(px, py));
                    let ar = area.show(&ctx, |ui| {
                        Frame::default().fill(Color32::WHITE).stroke(Stroke::new(1.0, C_LINE)).corner_radius(9).inner_margin(Margin::same(6)).show(ui, |ui| {
                            ui.set_min_width(mw);
                            ui.spacing_mut().item_spacing.y = 2.0;
                            for (k, n) in names {
                                let sel = self.var_engine == k;
                                let b = egui::Button::new(RichText::new(n).size(if self.compact { 10.5 } else { 11.5 }).color(if sel { Color32::WHITE } else { C_INK })).fill(if sel { C_BLUE } else { Color32::TRANSPARENT }).stroke(Stroke::NONE).corner_radius(6).min_size(Vec2::new(mw, ih));
                                if ui.add(b).clicked() { self.var_engine = k.to_string(); self.engine_menu_open = false; }
                            }
                        });
                    });
                    let ptr = ctx.pointer_latest_pos().unwrap_or(Pos2::ZERO);
                    if ctx.input(|i| i.key_pressed(egui::Key::Escape)) { self.engine_menu_open = false; }
                    else if ctx.input(|i| i.pointer.any_pressed()) && !ar.response.rect.contains(ptr) && !anchor.contains(ptr) { self.engine_menu_open = false; }
                }
            });
            if self.var_engine == "qianchen" {
                ui.label(RichText::new("提示：前尘内核为二人 60 格，四国 129 格时会被拦截").size(9.0).color(Color32::from_rgb(240, 185, 110)));
            } else if self.var_engine == "acg" {
                ui.label(RichText::new("提示：ACG 内核仅支持二人 60 格").size(9.0).color(Color32::from_rgb(240, 185, 110)));
            }
        });
    }
}

impl ReplayApp {
    fn draw_modals(&mut self, ctx: &egui::Context, game: Option<&Game>) {
        match self.modal {
            Modal::Switch => self.modal_switch(ctx),
            Modal::KeyTurns => self.modal_key_turns(ctx),
            Modal::Note => { let _ = game; self.modal_note(ctx); }
            Modal::About => self.modal_about(ctx),
            Modal::None | Modal::Help => {}
        }
    }

    fn modal_switch(&mut self, ctx: &egui::Context) {
        let screen = ctx.screen_rect();
        let w = (screen.width() - 80.0).clamp(520.0, 760.0);
        let h = (screen.height() - 120.0).clamp(380.0, 560.0);
        // 半透明遮罩
        let layer = egui::LayerId::new(egui::Order::Background, egui::Id::new("modal_dim"));
        let _ = layer;
        let mut open = true;
        let mut open_idx: Option<usize> = None;
        let mut import_clicked = false;
        egui::Window::new("switch_modal").title_bar(false).collapsible(false).resizable(false).anchor(Align2::CENTER_CENTER, [0.0, 0.0]).fixed_size([w, h])
            .frame(Frame::window(&ctx.style()).fill(C_PANEL).stroke(Stroke::new(1.0, C_LINE)).corner_radius(16).inner_margin(Margin::same(18)))
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(RichText::new("切换棋谱").size(18.0).strong().color(C_INK));
                    label_pill(ui, &format!("{} 局", self.games.len()), C_GOLD_LIGHT, C_GOLD_DARK, 11.0);
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        if ui.add(egui::Button::new(RichText::new("✕ 关闭").size(11.5)).fill(C_SOFT).stroke(Stroke::new(1.0, C_LINE)).corner_radius(8)).clicked() { open = false; }
                        if ui.add(egui::Button::new(RichText::new("＋ 导入棋谱").size(11.5).color(Color32::WHITE)).fill(C_NAVY).corner_radius(8)).clicked() { import_clicked = true; }
                    });
                });
                ui.label(RichText::new("本地棋谱库：导入的 .jqh / .jgs 会复制到本机应用数据目录，下次打开自动载入。").size(10.5).color(C_MUTED));
                ui.add_space(4.0);
                ui.add(egui::TextEdit::singleline(&mut self.search).hint_text("搜索标题、棋手、标签或备注…").desired_width(f32::INFINITY).margin(Margin::symmetric(10, 7)));
                ui.add_space(3.0);
                ui.horizontal(|ui| {
                    let all = self.games.len();
                    let fin = self.games.iter().filter(|g| matches!(g.end.kind.as_str(), "flag"|"normal"|"draw"|"forcequit"|"reqquit"|"quit8")).count();
                    let part = self.games.iter().filter(|g| g.end.kind == "partial").count();
                    for (f, txt) in [(FilterEnd::All, format!("全部 {}", all)), (FilterEnd::Finished, format!("已终局 {}", fin)), (FilterEnd::Partial, format!("部分解析 {}", part))] {
                        let sel = self.end_filter == f;
                        if ui.add(egui::Button::new(RichText::new(txt).size(11.0).color(if sel { Color32::WHITE } else { C_INK })).fill(if sel { C_NAVY } else { C_SOFT }).stroke(Stroke::new(if sel { 0.0 } else { 1.0 }, C_LINE)).corner_radius(12)).clicked() { self.end_filter = f; }
                    }
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        ui.label(RichText::new(if self.games.is_empty() { "点击右上角「导入棋谱」开始" } else { "单击「载入」切换当前复盘" }).size(10.0).color(C_FAINT));
                    });
                });
                ui.add_space(4.0);
                let list_h = (ui.available_height() - 4.0).max(120.0);
                let q = self.search.trim().to_lowercase();
                let games = self.games.clone();
                ScrollArea::vertical().max_height(list_h).auto_shrink([false, false]).show(ui, |ui| {
                    let mut shown = 0;
                    for (idx, g) in games.iter().enumerate() {
                        if self.end_filter == FilterEnd::Finished && !matches!(g.end.kind.as_str(), "flag"|"normal"|"draw"|"forcequit"|"reqquit"|"quit8") { continue; }
                        if self.end_filter == FilterEnd::Partial && g.end.kind != "partial" { continue; }
                        if !q.is_empty() {
                            let hay = format!("{} {} {} {} {}", g.title, g.filename, g.user_tags.join(" "), g.user_note, g.players.iter().map(|p| p.name.as_str()).collect::<Vec<_>>().join(" ")).to_lowercase();
                            if !hay.contains(&q) { continue; }
                        }
                        shown += 1;
                        let active = self.current == Some(idx);
                        let fill = if active { C_GOLD_LIGHT } else { Color32::from_rgb(252, 250, 245) };
                        Frame::default().fill(fill).stroke(Stroke::new(if active { 1.5 } else { 1.0 }, if active { C_GOLD } else { C_LINE })).corner_radius(10).inner_margin(Margin::symmetric(12, 8)).show(ui, |ui| {
                            ui.set_min_width(ui.available_width());
                            ui.horizontal(|ui| {
                                ui.vertical(|ui| {
                                    ui.horizontal(|ui| {
                                        ui.label(RichText::new(&g.title).size(13.5).strong().color(C_INK));
                                        label_pill(ui, &g.format_label, C_SOFT, C_MUTED, 9.5);
                                        if active { label_pill(ui, "当前", C_NAVY, Color32::WHITE, 9.5); }
                                        if !g.variations.is_empty() { label_pill(ui, &format!("变着 {}", g.variations.len()), C_GOLD_LIGHT, C_GOLD_DARK, 9.5); }
                                    });
                                    let names = g.players.iter().map(|p| if p.name.is_empty() { format!("玩家{}", p.seat) } else { p.name.clone() }).collect::<Vec<_>>().join(" · ");
                                    ui.label(RichText::new(format!("{} · {} 条记录 · {} · {}", names, g.move_total, end_text(g), g.filename)).size(10.2).color(C_MUTED));
                                    if !g.user_tags.is_empty() || !g.user_note.is_empty() {
                                        ui.label(RichText::new(format!("{} {}", if g.user_tags.is_empty() { String::new() } else { format!("标签：{}", g.user_tags.join("、")) }, g.user_note)).size(10.0).color(C_GOLD_DARK));
                                    }
                                });
                                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                                    if ui.add(egui::Button::new(RichText::new(if active { "已载入" } else { "载入" }).size(11.5).color(if active { C_MUTED } else { Color32::WHITE })).fill(if active { C_SOFT } else { C_NAVY }).stroke(Stroke::new(if active { 1.0 } else { 0.0 }, C_LINE)).corner_radius(9).min_size(Vec2::new(62.0, 30.0))).clicked() { open_idx = Some(idx); }
                                });
                            });
                        });
                        ui.add_space(5.0);
                    }
                    if shown == 0 {
                        ui.add_space(40.0);
                        ui.vertical_centered(|ui| {
                            ui.label(RichText::new(if games.is_empty() { "棋谱库还是空的" } else { "没有符合筛选条件的棋谱" }).size(14.0).color(C_MUTED));
                            ui.add_space(4.0);
                            ui.label(RichText::new("支持联众 .jqh 与 QQ .jgs，可一次选择多个文件批量导入").size(11.0).color(C_FAINT));
                        });
                    }
                });
            });
        if import_clicked { let files = open_file_dialog(true); if !files.is_empty() { self.import_paths(files); } }
        if let Some(i) = open_idx { self.select_game(i); self.modal = Modal::None; }
        else if !open { self.modal = Modal::None; }
    }

    fn modal_key_turns(&mut self, ctx: &egui::Context) {
        let screen = ctx.screen_rect();
        let w = (screen.width() - 120.0).clamp(500.0, 680.0);
        let h = (screen.height() - 140.0).clamp(340.0, 580.0);
        let mut open = true; let mut jump: Option<usize> = None;
        let g_opt = self.cur_game().cloned();
        let mut rows: Vec<(usize, u8, String, String)> = Vec::new();
        if let Some(g) = g_opt.as_ref() {
            let hints = self.get_hints(g);
            let base = key_turns(g);
            let mut hinted_steps: HashSet<usize> = HashSet::new();
            for h in &hints { hinted_steps.insert(h.step); rows.push((h.step, h.kind, h.typ.clone(), h.detail.clone())); }
            for (st, txt) in base { if !hinted_steps.contains(&st) { rows.push((st, 0, txt, String::new())); } }
            rows.sort_by_key(|r| (r.0, if r.1 == 2 { 0 } else if r.1 == 1 { 1 } else { 2 }));
        }
        let total = rows.len();
        egui::Window::new("key_modal").title_bar(false).collapsible(false).resizable(false).anchor(Align2::CENTER_CENTER, [0.0, 0.0]).fixed_size([w, h])
            .frame(Frame::window(&ctx.style()).fill(C_PANEL).stroke(Stroke::new(1.0, C_LINE)).corner_radius(16).inner_margin(Margin::same(18))).show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(RichText::new("关键回合").size(18.0).strong().color(C_INK));
                    label_pill(ui, &format!("{} 处", total), C_GOLD_LIGHT, C_GOLD_DARK, 10.5);
                    label_pill(ui, &format!("失误 {}", rows.iter().filter(|r| r.1 == 2).count()), Color32::from_rgb(253, 232, 229), Color32::from_rgb(165, 48, 38), 10.0);
                    label_pill(ui, &format!("妙手 {}", rows.iter().filter(|r| r.1 == 1).count()), Color32::from_rgb(228, 244, 234), Color32::from_rgb(35, 112, 72), 10.0);
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        if ui.add(egui::Button::new(RichText::new("✕ 关闭").size(11.5)).fill(C_SOFT).stroke(Stroke::new(1.0, C_LINE)).corner_radius(8)).clicked() { open = false; }
                    });
                });
                ui.label(RichText::new("红＝失误/漏着，绿＝妙手/好棋，灰＝其他关键子交换。点击任意一条跳转到该步。").size(10.5).color(C_MUTED));
                ui.add_space(6.0);
                let list_h = (ui.available_height() - 4.0).max(100.0);
                ScrollArea::vertical().max_height(list_h).auto_shrink([false, false]).show(ui, |ui| {
                    if rows.is_empty() { ui.label(RichText::new("本局暂未提取到关键回合").size(12.0).color(C_MUTED)); }
                    let full_w = ui.available_width();
                    for (step, kind, title, detail) in rows.clone() {
                        let row_h = if detail.is_empty() { 32.0 } else { 46.0 };
                        let (rect, resp) = ui.allocate_exact_size(Vec2::new(full_w, row_h), Sense::click());
                        let (bg, bd, badge_bg, badge_fg, badge, txt_col) = match kind {
                            2 => (Color32::from_rgb(253, 236, 233), Color32::from_rgb(226, 164, 155), Color32::from_rgb(190, 58, 46), Color32::WHITE, "失误", Color32::from_rgb(125, 38, 30)),
                            1 => (Color32::from_rgb(232, 245, 236), Color32::from_rgb(156, 204, 172), Color32::from_rgb(46, 143, 91), Color32::WHITE, "妙手", Color32::from_rgb(28, 92, 60)),
                            _ => (C_SOFT, C_LINE, Color32::from_rgb(120, 126, 136), Color32::WHITE, "关键", C_INK),
                        };
                        let p = ui.painter();
                        let bgc = if resp.hovered() { bg.gamma_multiply(0.965) } else { bg };
                        p.rect_filled(rect, CornerRadius::same(8), bgc);
                        p.rect_stroke(rect, CornerRadius::same(8), Stroke::new(1.0, bd), StrokeKind::Inside);
                        let br = Rect::from_min_size(rect.left_top() + Vec2::new(8.0, (row_h - 20.0) / 2.0), Vec2::new(38.0, 20.0));
                        p.rect_filled(br, CornerRadius::same(6), badge_bg);
                        p.text(br.center(), Align2::CENTER_CENTER, badge, FontId::new(10.5, egui::FontFamily::Proportional), badge_fg);
                        let main_txt = if kind == 0 { format!("第 {:>3} 步 · {}", step, title) } else { format!("第 {:>3} 步 · {}", step, title) };
                        p.text(Pos2::new(rect.left() + 54.0, rect.top() + 10.0), Align2::LEFT_CENTER, truncate_chars(&main_txt, 42), FontId::new(11.8, egui::FontFamily::Proportional), txt_col);
                        if !detail.is_empty() {
                            p.text(Pos2::new(rect.left() + 54.0, rect.top() + 30.0), Align2::LEFT_CENTER, truncate_chars(&detail, 52), FontId::new(10.2, egui::FontFamily::Proportional), Color32::from_rgb(92, 96, 104));
                        }
                        if resp.clicked() { jump = Some(step); }
                        ui.add_space(4.0);
                    }
                });
            });
        if let Some(stp) = jump { if let Some(gg) = g_opt.as_ref() { self.goto_step_anim(gg, stp, 300.0); } self.modal = Modal::None; }
        else if !open { self.modal = Modal::None; }
    }

    fn modal_about(&mut self, ctx: &egui::Context) {
        let screen = ctx.screen_rect();
        let w = (screen.width() - 80.0).clamp(400.0, 580.0);
        let mut open = true;
        if ctx.input(|i| i.key_pressed(egui::Key::Escape)) { open = false; }
        egui::Window::new("about_modal").title_bar(false).collapsible(false).resizable(false)
            .anchor(Align2::CENTER_CENTER, [0.0, 0.0]).fixed_size([w, 0.0])
            .frame(Frame::window(&ctx.style()).fill(C_PANEL).stroke(Stroke::new(1.0, C_LINE)).corner_radius(16).inner_margin(Margin::same(18)))
            .show(ctx, |ui| {
                ui.set_width(w - 36.0);
                // 标题栏
                ui.horizontal(|ui| {
                    ui.vertical(|ui| {
                        ui.label(RichText::new("关于 · ABOUT").size(10.0).color(C_ORANGE).strong());
                        ui.label(RichText::new("烽火复盘").size(18.0).strong().color(C_INK));
                    });
                    ui.with_layout(Layout::right_to_left(Align::TOP), |ui| {
                        if ui.add(egui::Button::new(RichText::new("×").size(16.0).color(C_INK)).fill(C_SOFT).stroke(Stroke::new(1.0, C_LINE)).corner_radius(16).min_size(Vec2::new(30.0, 30.0))).on_hover_text("关闭").clicked() { open = false; }
                    });
                });
                ui.add_space(2.0);
                ui.painter().line_segment([ui.cursor().left_top(), Pos2::new(ui.cursor().left_top().x + ui.available_width(), ui.cursor().left_top().y)], Stroke::new(1.0, C_LINE));
                ui.add_space(10.0);
                // 主视觉：图标 + 名称/版本 + 描述 + 作者
                ui.horizontal(|ui| {
                    let logo_sz = 54.0;
                    let (logo_rect, _) = ui.allocate_exact_size(Vec2::new(logo_sz, logo_sz), Sense::hover());
                    ui.painter().rect_filled(logo_rect, CornerRadius::same(13), C_NAVY);
                    if let Some(tex) = &self.tex_logo {
                        ui.painter().image(tex.id(), logo_rect, Rect::from_min_max(Pos2::ZERO, Pos2::new(1.0, 1.0)), Color32::WHITE);
                    } else {
                        ui.painter().text(logo_rect.center(), Align2::CENTER_CENTER, "烽火", FontId::new(15.0, egui::FontFamily::Proportional), C_GOLD);
                    }
                    ui.add_space(10.0);
                    ui.vertical(|ui| {
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("烽火复盘").size(19.0).strong().color(C_INK));
                            let ver = format!("v{}", env!("CARGO_PKG_VERSION"));
                            Frame::default().fill(C_GOLD_LIGHT).corner_radius(10).inner_margin(Margin::symmetric(7, 2)).show(ui, |ui| {
                                ui.label(RichText::new(ver).size(10.5).color(C_GOLD_DARK).strong());
                            });
                        });
                        ui.label(RichText::new("四国军棋棋谱复盘 · 完全离线的本地工具").size(11.0).color(C_MUTED));
                        ui.label(RichText::new("作者：modou (xiaoxu-soul)").size(11.5).color(C_GOLD_DARK).strong());
                    });
                });
                ui.add_space(10.0);
                let val_w = (w - 36.0 - 70.0 - 30.0).max(180.0);
                let mut item = |ui: &mut Ui, key: &str, val: &str, val_col: Color32, strong: bool| {
                    Frame::default().fill(Color32::from_rgb(252, 250, 246)).stroke(Stroke::new(1.0, C_LINE)).corner_radius(10)
                        .inner_margin(Margin::symmetric(10, 7)).show(ui, |ui| {
                            ui.set_width(w - 36.0 - 22.0);
                            ui.horizontal_top(|ui| {
                                ui.allocate_ui_with_layout(Vec2::new(66.0, 16.0), Layout::left_to_right(Align::Center), |ui| {
                                    ui.label(RichText::new(key).size(11.0).color(C_GOLD_DARK).strong());
                                });
                                ui.allocate_ui_with_layout(Vec2::new(val_w, 0.0), Layout::top_down(Align::LEFT), |ui| {
                                    ui.set_max_width(val_w);
                                    let rt = if strong { RichText::new(val).size(11.0).color(val_col).strong() } else { RichText::new(val).size(11.0).color(val_col) };
                                    ui.add(egui::Label::new(rt).wrap());
                                });
                            });
                        });
                    ui.add_space(5.0);
                };
                item(ui, "开源协议", "Apache License 2.0 · 可自由使用、修改和分发，需保留版权与许可声明", C_INK, false);
                item(ui, "开源地址", "https://github.com/xiaoxu-soul/fenghuo-replay", C_GOLD_DARK, true);
                item(ui, "隐私说明", "完全离线运行，不联网、不收集、不上传任何棋谱或个人数据；棋谱、备注和标注只保存在本机", C_INK, false);
                item(ui, "第三方组件", "界面使用 Rust egui / eframe，棋谱解析使用 rquickjs，另含 serde、image、encoding_rs、rfd；完整清单见仓库 THIRD_PARTY_NOTICES.md", C_INK, false);
                ui.add_space(4.0);
                ui.painter().line_segment([ui.cursor().left_top(), Pos2::new(ui.cursor().left_top().x + ui.available_width(), ui.cursor().left_top().y)], Stroke::new(1.0, C_LINE));
                ui.add_space(6.0);
                ui.vertical_centered(|ui| {
                    ui.label(RichText::new("Copyright © 2026 modou (xiaoxu-soul) · 以 Apache License 2.0 协议开源").size(9.5).color(C_MUTED));
                });
                ui.add_space(2.0);
                ui.vertical_centered(|ui| {
                    if ui.add(egui::Button::new(RichText::new("关闭").size(12.0).color(Color32::WHITE)).fill(C_NAVY).corner_radius(9).min_size(Vec2::new(84.0, 30.0))).clicked() { open = false; }
                });
            });
        if !open { self.modal = Modal::None; }
    }

    fn modal_note(&mut self, ctx: &egui::Context) {
        let screen = ctx.screen_rect();
        let w = (screen.width() - 140.0).clamp(420.0, 560.0);
        let mut open = true; let mut save = false;
        egui::Window::new("note_modal").title_bar(false).collapsible(false).resizable(false).anchor(Align2::CENTER_CENTER, [0.0, 0.0]).fixed_size([w, 330.0])
            .frame(Frame::window(&ctx.style()).fill(C_PANEL).stroke(Stroke::new(1.0, C_LINE)).corner_radius(16).inner_margin(Margin::same(18))).show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(RichText::new("标签与备注").size(18.0).strong().color(C_INK));
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        if ui.add(egui::Button::new(RichText::new("✕ 关闭").size(11.5)).fill(C_SOFT).stroke(Stroke::new(1.0, C_LINE)).corner_radius(8)).clicked() { open = false; }
                    });
                });
                ui.add_space(4.0);
                ui.label(RichText::new("标签（用顿号、逗号或空格分隔，可写：联赛、残局、四国、妙手…）").size(10.5).color(C_MUTED));
                ui.add(egui::TextEdit::singleline(&mut self.tags_buf).hint_text("例如：联赛、防守反击").desired_width(f32::INFINITY).margin(Margin::symmetric(8, 6)));
                ui.add_space(4.0);
                ui.label(RichText::new("本局备注").size(10.5).color(C_MUTED));
                ui.add(egui::TextEdit::multiline(&mut self.note_buf).hint_text("记录布局特点、关键失误或复盘心得…").desired_width(f32::INFINITY).desired_rows(5).margin(Margin::symmetric(8, 6)));
                ui.add_space(6.0);
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    if ui.add(egui::Button::new(RichText::new("保存").size(12.5).color(Color32::WHITE)).fill(C_NAVY).corner_radius(9).min_size(Vec2::new(82.0, 32.0))).clicked() { save = true; }
                    if ui.add(egui::Button::new(RichText::new("取消").size(12.5)).fill(C_SOFT).stroke(Stroke::new(1.0, C_LINE)).corner_radius(9).min_size(Vec2::new(72.0, 32.0))).clicked() { open = false; }
                });
            });
        if save {
            if let Some(i) = self.current {
                let tags: Vec<String> = self.tags_buf.split(|c| c == '、' || c == ',' || c == '，' || c == ' ' || c == ';' || c == '；').map(|x| x.trim().to_string()).filter(|x| !x.is_empty()).collect();
                self.games[i].user_tags = tags; self.games[i].user_note = self.note_buf.trim().to_string();
                self.save_current_meta(); self.toast("标签与备注已保存"); self.modal = Modal::None;
            }
        } else if !open { self.modal = Modal::None; }
    }

    fn draw_cas_menu(&mut self, ctx: &egui::Context, game: Option<&Game>) {
        let Some(m) = self.cas_menu.clone() else { return };
        let mut close = false; let mut toggle_mark = false; let mut jump = false;
        let screen = ctx.screen_rect();
        let pos = Pos2::new(m.pos.x.min(screen.right() - 190.0).max(screen.left() + 8.0), m.pos.y.min(screen.bottom() - 150.0).max(screen.top() + 8.0));
        let area = egui::Area::new(egui::Id::new("cas_menu_area")).order(egui::Order::Foreground).fixed_pos(pos).show(ctx, |ui| {
            Frame::default().fill(C_PANEL).stroke(Stroke::new(1.0, C_LINE)).corner_radius(10).inner_margin(Margin::symmetric(8, 7)).show(ui, |ui| {
                ui.set_min_width(154.0);
                ui.label(RichText::new(format!("{} · {}（阵亡）", SEAT_NAME[m.hit.seat as usize], UNI_NAME[m.hit.typ as usize])).size(11.0).strong().color(seat_text_dark(m.hit.seat)));
                ui.add_space(2.0);
                let mark_txt = if self.marks.contains(&m.hit.id) { "取消人工标记" } else { "人工标记" };
                if ui.add(egui::Button::new(RichText::new(mark_txt).size(11.5).color(C_INK)).fill(C_SOFT).stroke(Stroke::new(1.0, C_LINE)).corner_radius(7).min_size(Vec2::new(150.0, 28.0))).clicked() { toggle_mark = true; }
                let step_txt = if m.death_step > 0 {
                    if m.var_mode { format!("退回到阵亡前一手（变着第 {} 手）", m.death_step - 1) } else { format!("跳到阵亡前一步（第 {} 步）", m.death_step - 1) }
                } else { "阵亡前无更早步骤".to_string() };
                let jump_ok = m.death_step > 0;
                if ui.add_enabled(jump_ok, egui::Button::new(RichText::new(step_txt).size(11.5).color(C_INK)).fill(C_SOFT).stroke(Stroke::new(1.0, C_LINE)).corner_radius(7).min_size(Vec2::new(150.0, 28.0))).clicked() { jump = true; }
            });
        });
        let area_rect = area.response.rect;
        if toggle_mark {
            let id = m.hit.id;
            if self.marks.contains(&id) { self.marks.remove(&id); self.toast("已取消该伤亡棋子的人工标记"); } else { self.marks.insert(id); self.toast("已人工标记该伤亡棋子"); }
            self.save_current_meta();
            close = true;
        }
        if jump {
            if m.var_mode {
                if let Some(g) = game { self.var_rewind(g, m.death_step.saturating_sub(1)); self.toast(format!("已退回到阵亡前一手（变着第 {} 手）", m.death_step.saturating_sub(1))); }
            } else if let Some(g) = game { self.goto_step_anim(g, m.death_step.saturating_sub(1), 300.0); }
            close = true;
        }
        let clicked_out = m.opened.elapsed() > Duration::from_millis(140) && ctx.input(|i| i.pointer.any_click() && !i.pointer.hover_pos().map(|p| area_rect.contains(p)).unwrap_or(false));
        if clicked_out || ctx.input(|i| i.key_pressed(egui::Key::Escape)) { close = true; }
        if close { self.cas_menu = None; }
    }

    fn draw_toast(&mut self, ctx: &egui::Context) {
        let Some((msg, at)) = &self.toast else { return };
        if at.elapsed() > Duration::from_millis(3200) { self.toast = None; return; }
        let msg = msg.clone();
        let screen = ctx.screen_rect();
        // 固定宽度区间、单行优先：放在顶栏下方居中空白带，不再压在棋盘底部或缩成竖条
        let char_w = 13.4f32;
        let est_w = msg.chars().map(|c| if c.is_ascii() { char_w * 0.58 } else { char_w }).sum::<f32>() + 42.0;
        let lw = if self.left_collapsed { 32.0 } else if self.compact { 166.0 } else { 245.0 };
        let rw = if self.right_collapsed { 32.0 } else if self.compact { 190.0 } else { 245.0 };
        let center_w = (screen.width() - lw - rw - 44.0).max(180.0);
        let max_w = (screen.width() * 0.56).clamp(220.0, 640.0).min(center_w);
        let box_w = est_w.clamp(140.0, max_w.max(140.0));
        let inner_w = (box_w - 32.0).max(90.0);
        egui::Area::new(egui::Id::new("toast_overlay")).order(egui::Order::Foreground).anchor(Align2::CENTER_TOP, [0.0, 80.0]).interactable(false).show(ctx, |ui| {
            Frame::default().fill(C_NAVY).corner_radius(12).inner_margin(Margin::symmetric(16, 8)).show(ui, |ui| {
                ui.set_width(inner_w);
                ui.with_layout(Layout::top_down(Align::Center), |ui| {
                    ui.add(egui::Label::new(RichText::new(msg).size(12.5).color(Color32::from_rgb(247, 244, 236))).wrap());
                });
            });
        });
        ctx.request_repaint_after(Duration::from_millis(120));
    }
}
