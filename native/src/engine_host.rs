use crate::model::{Game, InitPiece, Move, State};
use serde::{Deserialize, Serialize};
use std::sync::mpsc::{self, Receiver, Sender};
use std::thread;

#[derive(Clone, Debug, Serialize)]
pub struct EngineRequest {
    pub engine: String,
    pub seat: i32,
    pub four_mode: String,
    pub move_no: usize,
    pub state: State,
    /// 原始布阵与截至当前局面的全部历史走法：引擎桥据此按真实揭示规则重建各座位知识，
    /// 绝不再把全盘棋子军衔一次性塞给 AI。
    pub init: Vec<InitPiece>,
    pub history: Vec<Move>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct EngineMove { pub r: i32, pub c: i32 }
#[derive(Clone, Debug, Deserialize)]
pub struct MovePair { pub from: EngineMove, pub to: EngineMove }
#[derive(Clone, Debug, Deserialize)]
struct Candidate { pub label: String, pub r#move: Option<MovePair> }
#[derive(Clone, Debug, Deserialize)]
struct BridgeResp { pub ok: bool, #[serde(default)] pub error: Option<String>, #[serde(default)] pub candidates: Vec<Candidate> }

#[derive(Clone, Debug)]
pub struct EngineResult {
    pub request_id: u64,
    pub result: Result<(MovePair, String), String>,
}

const BRIDGE_JS: &str = include_str!("../assets/bridge.js");
const FENGHUO_JS: &str = include_str!("../assets/fenghuo_bundle.js");

fn boot_quickjs() -> Result<(rquickjs::Runtime, rquickjs::Context), String> {
    use rquickjs::{Context, Runtime};
    let rt = Runtime::new().map_err(|e| format!("QuickJS 初始化失败：{}", e))?;
    let ctx = Context::full(&rt).map_err(|e| format!("QuickJS 上下文失败：{}", e))?;
    ctx.with(|ctx| -> Result<(), String> {
        let prelude = r#"
            globalThis.window = globalThis;
            globalThis.self = globalThis;
            globalThis.localStorage = { getItem: function(){return null;}, setItem: function(){}, removeItem: function(){} };
            globalThis.console = globalThis.console || { log:function(){}, warn:function(){}, error:function(){} };
            globalThis.setTimeout = function(){ return 0; };
            globalThis.clearTimeout = function(){};
        "#;
        ctx.eval::<(), _>(prelude).map_err(|e| format!("预置脚本失败：{}", e))?;
        ctx.eval::<(), _>(FENGHUO_JS).map_err(|e| format!("加载四国引擎 bundle 失败：{}", e))?;
        ctx.eval::<(), _>(BRIDGE_JS).map_err(|e| format!("加载引擎桥失败：{}", e))?;
        Ok(())
    })?;
    Ok((rt, ctx))
}

fn run_bridge(ctx: &rquickjs::Context, req: &EngineRequest) -> Result<(MovePair, String), String> {
    let req_json = serde_json::to_string(req).map_err(|e| e.to_string())?;
    let lit = serde_json::to_string(&req_json).map_err(|e| e.to_string())?;
    ctx.with(|ctx| {
        let start: String = ctx.eval(format!("__startChoose({})", lit)).map_err(|e| format!("调用引擎失败：{}", e))?;
        let mut out = start;
        if out == "__PENDING__" {
            let deadline = std::time::Instant::now() + std::time::Duration::from_millis(8000);
            loop {
                // 排空微任务
                while ctx.execute_pending_job() {}
                let next: String = ctx.eval("__finishChoose()").map_err(|e| format!("等待异步引擎失败：{}", e))?;
                if next != "__PENDING__" { out = next; break; }
                if std::time::Instant::now() > deadline { return Err("星火引擎超时".into()); }
                std::thread::sleep(std::time::Duration::from_millis(2));
            }
        }
        let resp: BridgeResp = serde_json::from_str(&out).map_err(|e| format!("解析引擎返回失败：{}", e))?;
        if !resp.ok { return Err(resp.error.unwrap_or_else(|| "引擎调用失败".into())); }
        let model = crate::model::BoardModel::load();
        let mut valid: Vec<(MovePair, String)> = Vec::new();
        for c in resp.candidates {
            if let Some(mv) = c.r#move {
                // 校验起落点都属于 129 个标准节点且走法合法
                let fk = (mv.from.r * 17 + mv.from.c) as usize; let tk = (mv.to.r * 17 + mv.to.c) as usize;
                if mv.from.r < 0 || mv.from.r > 16 || mv.from.c < 0 || mv.from.c > 16 || mv.to.r < 0 || mv.to.r > 16 || mv.to.c < 0 || mv.to.c > 16 { continue; }
                if model.node(fk).is_none() || model.node(tk).is_none() { continue; }
                let targets = crate::model::legal_targets(&req.state, req.seat, mv.from.r, mv.from.c);
                if targets.iter().any(|t| t.r == mv.to.r && t.c == mv.to.c) {
                    valid.push((mv, c.label));
                }
            }
        }
        if valid.is_empty() { return Err("引擎没有给出符合当前盘面规则的走法".into()); }
        if req.engine != "council" {
            let (mv, label) = valid.remove(0);
            return Ok((mv, label));
        }
        // 三引擎会商：合法招按票数排序，同票按 烽火→星火→燎原 的顺序
        let order = ["烽火", "星火", "燎原"];
        let mut groups: Vec<(MovePair, Vec<String>)> = Vec::new();
        for (mv, label) in valid {
            if let Some(g) = groups.iter_mut().find(|(m, _)| m.from.r == mv.from.r && m.from.c == mv.from.c && m.to.r == mv.to.r && m.to.c == mv.to.c) {
                if !g.1.contains(&label) { g.1.push(label); }
            } else { groups.push((mv, vec![label])); }
        }
        groups.sort_by(|a, b| {
            let rank = |v: &Vec<String>| -> usize { v.iter().filter_map(|l| order.iter().position(|o| o == l)).min().unwrap_or(99) };
            b.1.len().cmp(&a.1.len()).then(rank(&a.1).cmp(&rank(&b.1)))
        });
        let (mv, labels) = groups.remove(0);
        let label = if labels.len() > 1 { format!("三军 · {} {}票一致", labels.join("/"), labels.len()) } else { format!("三军 · {}", labels[0]) };
        Ok((mv, label))
    })
}

pub struct EngineHost {
    tx: Sender<(u64, EngineRequest)>,
    rx: Receiver<EngineResult>,
    next_id: u64,
}

impl EngineHost {
    pub fn start() -> Self {
        let (tx, req_rx) = mpsc::channel::<(u64, EngineRequest)>();
        let (res_tx, rx) = mpsc::channel::<EngineResult>();
        thread::spawn(move || {
            let booted = boot_quickjs();
            match booted {
                Err(e) => { while let Ok((id, _)) = req_rx.recv() { let _ = res_tx.send(EngineResult { request_id: id, result: Err(e.clone()) }); } }
                Ok((_rt, ctx)) => {
                    while let Ok((id, req)) = req_rx.recv() {
                        let t0 = std::time::Instant::now();
                        let r = run_bridge(&ctx, &req);
                        if let Err(ref e) = r { eprintln!("[engine] {} error in {:?}: {}", req.engine, t0.elapsed(), e); }
                        let _ = res_tx.send(EngineResult { request_id: id, result: r });
                    }
                }
            }
        });
        EngineHost { tx, rx, next_id: 1 }
    }
    pub fn submit(&mut self, state: &State, seat: i32, engine: &str, four_mode: &str, move_no: usize, init: &[InitPiece], history: &[Move]) -> u64 {
        let id = self.next_id; self.next_id += 1;
        let req = EngineRequest { engine: engine.into(), seat, four_mode: four_mode.into(), move_no, state: state.clone(), init: init.to_vec(), history: history.to_vec() };
        let _ = self.tx.send((id, req));
        id
    }
    pub fn try_recv(&self) -> Option<EngineResult> { self.rx.try_recv().ok() }
}

/// 供 --selftest 直接调用（同步包装）
pub fn selftest_engines(game: &Game, step: usize, seat: i32, four_mode: &str) -> Vec<(String, Result<(MovePair, String), String>)> {
    let state = crate::model::compute_state(game, step);
    let init = game.init.clone();
    let history: Vec<Move> = game.moves[..step.min(game.moves.len())].to_vec();
    let four_mode = four_mode.to_string();
    let engines = ["fenghuo", "xinghuo", "liaoyuan", "council"];
    let (tx, rx) = mpsc::channel::<(String, Result<(MovePair, String), String>)>();
    thread::spawn(move || {
        match boot_quickjs() {
            Err(e) => { for en in engines { let _ = tx.send((en.to_string(), Err(e.clone()))); } }
            Ok((_rt, ctx)) => {
                for en in engines {
                    let req = EngineRequest { engine: en.into(), seat, four_mode: four_mode.clone(), move_no: step, state: state.clone(), init: init.clone(), history: history.clone() };
                    let r = run_bridge(&ctx, &req);
                    let _ = tx.send((en.to_string(), r));
                }
            }
        }
    });
    let mut out = Vec::new();
    for _ in 0..4 { if let Ok(x) = rx.recv() { out.push(x); } }
    out
}
