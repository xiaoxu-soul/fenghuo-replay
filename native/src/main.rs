#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod model;
mod engine_host;
mod game_host;
mod app;

use eframe::egui;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.iter().any(|a| a == "--selftest") {
        run_selftest();
        return;
    }
    if args.iter().any(|a| a == "--game-selftest") {
        if let Err(e) = game_host::selftest() { eprintln!("GAME SELFTEST FAIL: {}", e); std::process::exit(1); }
        return;
    }
    let files: Vec<String> = args.iter().skip(1).filter(|a| !a.starts_with("--")).cloned().collect();
    let icon = {
        let rgba = image::load_from_memory(include_bytes!("../assets/icon.png")).expect("icon").to_rgba8();
        let (w, h) = (rgba.width(), rgba.height());
        egui::IconData { rgba: rgba.into_raw(), width: w, height: h }
    };
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_title("烽火复盘")
            .with_inner_size([1200.0, 760.0])
            .with_min_inner_size([900.0, 600.0])
            .with_icon(icon),
        ..Default::default()
    };
    let res = eframe::run_native("烽火复盘", options, Box::new(move |cc| Ok(Box::new(app::ReplayApp::new(cc, files)))));
    if let Err(e) = res { eprintln!("启动失败：{}", e); }
}

fn run_selftest() {
    println!("== 烽火复盘 v4.0 原生核心自测 ==");
    let samples = ["../app/samples_local/jqh_sample.jqh", "../app/samples_local/jgs_sample.jgs"];
    for sp in samples {
        match std::fs::read(sp) {
            Err(e) => { println!("READ FAIL {}: {}", sp, e); continue; }
            Ok(bytes) => match model::parse_auto(&bytes, sp, "test") {
                Err(e) => println!("PARSE FAIL {}: {}", sp, e),
                Ok(g) => {
                    println!("PARSED {} format={} moves={} init={} end={} title={} players={:?}", sp, g.format, g.moves.len(), g.init.len(), model::end_text(&g), g.title, g.players.iter().map(|p| &p.name).collect::<Vec<_>>());
                    let st0 = model::compute_state(&g, 0);
                    println!("  step0 pieces={} camps={} hqs={} stations={}", st0.pieces.len(), model::BoardModel::load().camp_keys.len(), model::BoardModel::load().hq_keys.len(), model::BoardModel::load().nodes.iter().filter(|n| n.as_ref().map(|x| x.station).unwrap_or(false)).count());
                    // 铁路多步规则检查：找一枚位于前线的可动棋子，看其铁路直线可达步数
                    if let Some(rp) = st0.pieces.iter().find(|p| p.r == 5 && p.c == 6 && p.typ != 11 && p.typ != 12 && p.typ != 10).cloned() {
                        let mut syn = st0.clone();
                        for k in 7..=10usize { syn.grid[5 * 17 + k] = None; }
                        let tg = model::legal_targets(&syn, rp.seat, rp.r, rp.c);
                        let rail_far: Vec<_> = tg.iter().filter(|t| t.r == 5 && (t.c - rp.c).abs() >= 2).map(|t| (t.r, t.c)).collect();
                        println!("  RAILTEST piece seat={} typ={} at=({},{}) legal={} same-line-multi={:?}", rp.seat, rp.typ, rp.r, rp.c, tg.len(), rail_far);
                    }
                    if g.moves.len() > 6 {
                        let st = model::compute_state(&g, 5);
                        let m = &g.moves[5];
                        let legal = model::legal_targets(&st, m.seat, m.fy, m.fx);
                        println!("  step5 last_seat={} move_from=({},{}) legal_targets={} -> {:?}", m.seat, m.fy, m.fx, legal.len(), legal.iter().map(|t| (t.r, t.c)).collect::<Vec<_>>());
                        let mode = model::detect_four_mode(&g);
                        for (en, r) in engine_host::selftest_engines(&g, 5, m.seat, &mode) {
                            match r {
                                Ok((mv, label)) => {
                                    let ok = model::legal_targets(&st, m.seat, mv.from.r, mv.from.c).iter().any(|t| t.r == mv.to.r && t.c == mv.to.c);
                                    println!("ENGINE {:<9} => {:<18} ({},{})->({},{}) legal_in_replay_state={}", en, label, mv.from.r, mv.from.c, mv.to.r, mv.to.c, ok);
                                }
                                Err(e) => println!("ENGINE {:<9} => ERROR {}", en, e),
                            }
                        }
                    }
                }
            }
        }
    }
    println!("== 自测完成 ==");
}
