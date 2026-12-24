# 烽火复盘（Fenghuo Replay）

四国军棋棋谱复盘工具，支持联众 `.jqh`、QQ `.jgs` 棋谱的离线解析、逐步回放、行棋动画、变着推演与本地棋谱库。

本仓库包含 **Windows 原生版（Rust / eframe）**、**Android 横屏版（WebView 外壳）** 与 **单文件离线网页版** 的完整源码，统一采用 [Apache License 2.0](LICENSE) 开源。

## 当前能力

- 离线导入 `.jqh` / `.jgs` 棋谱，自动识别玩家、步数、胜负与初始布局。
- 本地棋谱库：搜索、筛选、标签、收藏、重命名、导入统计；数据只保存在本机。
- 标准四国军棋 129 点位棋盘：行营、大本营、兵站、公路与铁路拓扑。
- 逐步回放、走子历史、行棋动画与六档速度（0.25×、0.5×、0.75×、1×、2×、3×）。
- 明暗牌切换、视角旋转、人工伤亡标记、关键回合、变着保存与辅助推演。
- Android 支持批量导入、文件夹导入与 ZIP 自动解压导入（递归识别 `.jqh` / `.jgs`）。
- Android 无网络权限；网页版可完全离线打开。

## 目录结构

```text
app/                        网页核心（单文件 HTML 构建源）
  src/app.js                界面、棋盘渲染、合法走法、棋谱库、变着推演
  src/engine.js             JQH / JGS 解析与回放核心
  src/fenghuo_bundle.js     内置烽火 / 星火 / 燎原引擎与规则核心
  src/style.css             界面样式与安卓紧凑横屏布局
  src/index.template.html   页面模板
  src/icon.svg              内置 Logo（构建时内嵌为 data URI）
  build.py                  合并为 app/dist/烽火复盘.html

android/                    Android 横屏工程（原生 WebView，无第三方依赖）
  AndroidManifest.xml
  src/com/junqi/replay/MainActivity.java
  res/                      主题、字符串、矢量图标
  build.sh                  一键构建、对齐、签名 APK

native/                     Windows 原生桌面工程（Rust + eframe + QuickJS）
  src/main.rs
  src/app.rs
  src/model.rs
  src/engine_host.rs
  assets/board4p.json
  assets/bridge.js
  assets/fenghuo_bundle.js
  Cargo.toml
  Cargo.lock
```

> 仓库不包含 APK / EXE 二进制、签名证书与私钥、个人棋谱文件或本机路径。构建脚本默认生成本地测试签名证书，正式发布请使用你自己的 keystore。

## 构建单文件网页

需要 Python 3：

```bash
python3 app/build.py
# 输出：app/dist/烽火复盘.html
```

用现代浏览器直接打开生成的 HTML 即可使用，所有棋谱数据保存在浏览器本地 IndexedDB。

## 构建 Android APK

需要：Python 3、JDK 17、Android SDK（Build-Tools 与一个 Android Platform，默认使用 33 / android.jar）、以及 `keytool`、`zip`。

```bash
export ANDROID_SDK_ROOT=/path/to/android-sdk
bash android/build.sh
# 输出：android/dist/fenghuo-replay-android.apk
```

可选环境变量：

- `ANDROID_BUILD_TOOLS`：指定 build-tools 目录（默认优先 `33.0.2`）。
- `ANDROID_JAR`：指定 `android.jar` 路径。
- `KEYSTORE`、`KEY_ALIAS`、`KS_PASS`、`KEY_PASS`：使用正式签名证书；不设置时会在 `android/debug.keystore` 生成测试证书（已被 `.gitignore` 忽略）。

最低支持 Android 7.0（API 24），目标 API 34，强制横屏。应用本身不申请网络权限。

## 构建 Windows 原生版

需要：Rust 稳定版工具链、Visual Studio Build Tools（C++ 生成工具，用于编译 QuickJS 等原生依赖）。

```powershell
cd native
cargo build --release
# 输出：native\target\release\fenghuo_replay.exe
```

Windows 版优先加载系统自带中文字体（微软雅黑 / 黑体 / 宋体），不随仓库分发字体文件。程序运行在本地，无联网逻辑。

## 许可证

本项目源码采用 **Apache License 2.0**，详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。第三方依赖说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

你可以自由使用、修改、分发和商用，但需保留许可证与版权声明；修改后的文件需注明变更。