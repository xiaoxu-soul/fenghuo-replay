use serde_json::Value;
use std::sync::mpsc::{self, Receiver, Sender};
use std::thread;

#[derive(Clone, Debug)]
pub struct GameResult {
    pub request_id: u64,
    pub result: Result<String, String>,
}

const FENGHUO_JS: &str = include_str!("../assets/fenghuo_bundle.js");
const SETUPS_JS: &str = include_str!("../assets/setups.js");
const GAME_BRIDGE_JS: &str = include_str!("../assets/game_bridge.js");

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
        ctx.eval::<(), _>(SETUPS_JS).map_err(|e| format!("加载布阵模板失败：{}", e))?;
        ctx.eval::<(), _>(GAME_BRIDGE_JS).map_err(|e| format!("加载对局桥失败：{}", e))?;
        Ok(())
    })?;
    Ok((rt, ctx))
}

fn run_command(ctx: &rquickjs::Context, req_json: &str) -> Result<String, String> {
    let lit = serde_json::to_string(req_json).map_err(|e| e.to_string())?;
    ctx.with(|ctx| {
        let mut out: String = ctx.eval(format!("__gameCommand({})", lit)).map_err(|e| format!("调用对局桥失败：{}", e))?;
        if out == "__PENDING__" {
            // 桌面端高算力：星火/三军会商允许更长的搜索时间
            let deadline = std::time::Instant::now() + std::time::Duration::from_millis(45000);
            loop {
                while ctx.execute_pending_job() {}
                let next: String = ctx.eval("__gameFinish()").map_err(|e| format!("等待 AI 计算失败：{}", e))?;
                if next != "__PENDING__" { out = next; break; }
                if std::time::Instant::now() > deadline { return Err("引擎思考超时（45 秒）".into()); }
                std::thread::sleep(std::time::Duration::from_millis(3));
            }
        }
        let v: Value = serde_json::from_str(&out).map_err(|e| format!("解析对局返回失败：{}", e))?;
        if v.get("ok").and_then(|x| x.as_bool()) == Some(false) {
            return Err(v.get("error").and_then(|x| x.as_str()).unwrap_or("对局操作失败").to_string());
        }
        Ok(out)
    })
}

pub struct GameHost {
    tx: Sender<(u64, String)>,
    rx: Receiver<GameResult>,
    next_id: u64,
}

impl GameHost {
    pub fn start() -> Self {
        let (tx, req_rx) = mpsc::channel::<(u64, String)>();
        let (res_tx, rx) = mpsc::channel::<GameResult>();
        thread::spawn(move || {
            match boot_quickjs() {
                Err(e) => {
                    while let Ok((id, _)) = req_rx.recv() {
                        let _ = res_tx.send(GameResult { request_id: id, result: Err(e.clone()) });
                    }
                }
                Ok((_rt, ctx)) => {
                    while let Ok((id, req)) = req_rx.recv() {
                        let t0 = std::time::Instant::now();
                        let r = run_command(&ctx, &req);
                        if let Err(ref e) = r { eprintln!("[game] error in {:?}: {}", t0.elapsed(), e); }
                        let _ = res_tx.send(GameResult { request_id: id, result: r });
                    }
                }
            }
        });
        GameHost { tx, rx, next_id: 1 }
    }

    pub fn submit(&mut self, req: &Value) -> u64 {
        let id = self.next_id; self.next_id += 1;
        let s = req.to_string();
        let _ = self.tx.send((id, s));
        id
    }

    pub fn try_recv(&self) -> Option<GameResult> { self.rx.try_recv().ok() }
}

/// 无界面自测：验证隐藏信息、布阵、走子与高算力引擎可跑通。
pub fn selftest() -> Result<(), String> {
    let (_rt, ctx) = boot_quickjs()?;
    let layouts: Value = serde_json::from_str(include_str!("../assets/layouts.json")).map_err(|e| e.to_string())?;
    let first = layouts.get(0).ok_or("布局库为空")?;
    let grid = first.get("grid").and_then(|x| x.as_array()).ok_or("布局格式错误")?;
    let map_ch = |ch: &str| -> Option<&'static str> {
        match ch { "司" => Some("siling"), "军" => Some("junzhang"), "师" => Some("shizhang"), "旅" => Some("lvzhang"),
            "团" => Some("tuanzhang"), "营" => Some("yingzhang"), "连" => Some("lianzhang"), "排" => Some("paizhang"),
            "工" => Some("gongbing"), "炸" => Some("zhadan"), "雷" => Some("dilei"), "旗" => Some("junqi"), _ => None }
    };
    let mut setup = serde_json::Map::new();
    for (ri, row) in grid.iter().enumerate() {
        let row = row.as_str().unwrap_or("");
        for (ci, ch) in row.chars().enumerate() {
            if let Some(kind) = map_ch(&ch.to_string()) {
                setup.insert(format!("s0r{}c{}", ri + 1, ci + 1), Value::String(kind.to_string()));
            }
        }
    }
    let req = serde_json::json!({"cmd":"new","engine":"fenghuo","setup":setup,"seed":20261224u64});
    let out = run_command(&ctx, &req.to_string())?;
    let v: Value = serde_json::from_str(&out).map_err(|e| e.to_string())?;
    let pieces = v["pieces"].as_array().cloned().unwrap_or_default();
    let hidden = pieces.iter().filter(|p| p.get("type").is_none()).count();
    println!("GAME new phase={} pieces={} hidden_enemy={} legal={} turn={}", v["phase"], pieces.len(), hidden, v["legal"].as_array().map(|a| a.len()).unwrap_or(0), v["turnSeat"]);
    if pieces.len() != 100 { return Err(format!("棋子数异常：{}", pieces.len())); }
    let own_hidden = pieces.iter().filter(|p| p["seat"].as_i64() == Some(0) && p.get("type").is_none()).count();
    let ally_hidden = pieces.iter().filter(|p| p["seat"].as_i64() == Some(2) && p.get("type").is_none()).count();
    if hidden != 75 || own_hidden != 0 || ally_hidden != 25 { return Err(format!("隐藏信息异常：总隐藏 {} 枚（应为 75），己方未明 {} 枚（应为 0），队友隐藏 {} 枚（应为 25）", hidden, own_hidden, ally_hidden)); }
    let mv = &v["legal"][0];
    let req2 = serde_json::json!({"cmd":"move","from":{"r":mv["fr"],"c":mv["fc"]},"to":{"r":mv["tr"],"c":mv["tc"]}});
    let v2: Value = serde_json::from_str(&run_command(&ctx, &req2.to_string())?).map_err(|e| e.to_string())?;
    println!("GAME after human move: turn={} moveNo={} log={}", v2["turnSeat"], v2["moveNo"], v2["log"].as_array().map(|a| a.len()).unwrap_or(0));
    let t0 = std::time::Instant::now();
    let v3: Value = serde_json::from_str(&run_command(&ctx, &serde_json::json!({"cmd":"ai","engine":"fenghuo"}).to_string())?).map_err(|e| e.to_string())?;
    println!("GAME AI fenghuo ({:?}): turn={} moveNo={} label={}", t0.elapsed(), v3["turnSeat"], v3["moveNo"], v3["aiLabel"]);
    let _ = run_command(&ctx, &serde_json::json!({"cmd":"selftest_end"}).to_string())?;
    let ex = run_command(&ctx, &serde_json::json!({"cmd":"export"}).to_string())?;
    let g: crate::model::Game = serde_json::from_str(&ex).map_err(|e| format!("导出棋谱解析失败：{}；{}", e, &ex[350.min(ex.len())..ex.len().min(800)]))?;
    let st = crate::model::compute_state(&g, g.moves.len());
    println!("GAME export moves={} posts={} init={} warnings={} end={} winners={:?}", g.moves.len(), g.posts.len(), g.init.len(), st.warnings.len(), g.end.kind, g.end.winners);
    if g.moves.len() != 2 || g.posts.len() != 3 || g.init.len() != 100 || !st.warnings.is_empty() { return Err("导出棋谱结构校验失败".into()); }
    println!("GAME selftest OK");
    Ok(())
}
