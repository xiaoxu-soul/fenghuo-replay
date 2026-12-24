# 烽火复盘（Fenghuo Replay）

> 四国军棋棋谱复盘工具 —— 离线解析、逐步回放、关键回合提示、变着推演与本地棋谱统计。

支持导入联众 `.jqh` 与 QQ `.jgs` 棋谱，在 **Windows 原生版**、**Android 横屏版** 和 **单文件离线网页版** 中完成复盘。三端共用同一套棋盘规则、棋谱解析与交互设计，全部数据只保存在本机。

本项目源码采用 **Apache License 2.0** 开源，详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。

## 截图演示

> 以下截图由当前开源源码构建的离线网页版截取（桌面端 1600×1000，横屏紧凑布局 1504×940）。Windows 原生版与 Android 版使用同一套界面配色、棋盘和操作逻辑。

### 桌面端主界面

显示 129 点位标准棋盘、四家玩家状态、当前步记录、走子历史、播放速度和关键回合 / 推演入口。上一步的起点、落点与吃子关系会直接标在棋盘上。

![桌面端主界面](docs/screenshots/desktop-main.png)

### 本地棋谱库

支持批量导入、搜索、标签、收藏、步数 / 结局 / 胜负 / 日期筛选、排序，以及列表 / 图标两种视图。安卓版还支持整包导入文件夹与自动解压 ZIP。

![本地棋谱库](docs/screenshots/library.png)

### 关键回合与自动提示

自动整理好棋、失误、反吃、突破、炸弹交换、铁路奇袭、双威胁等关键节点；也可以手工标记「好棋 / 漏着 / 关键回合」，点击任意一条即可跳到对应步数。

![关键回合与自动提示](docs/screenshots/key-turns.png)

### 变着推演与引擎辅助

在任意步进入「推演乾坤」，手动改走或让引擎落子，支持退一步、连续辅助推演、三军 / 烽火 / 星火 / 燎原引擎选择，并可把分支保存到变着库与原谱对比。

![变着推演与引擎辅助](docs/screenshots/variation.png)

### 本地统计报表

基于本地棋谱库统计棋手胜率、常用开局阵型、场均步数与最常遇对手，可导出 CSV 做进一步分析。

![本地统计报表](docs/screenshots/stats.png)

### Android 横屏布局

横屏三栏布局，在小屏上自动压缩间距和字号；Android 版不申请网络权限。

![Android 横屏布局](docs/screenshots/android-landscape.png)

## 主要功能

- **棋谱导入**：支持联众 `.jqh`（文件头 `GL`）与 QQ `.jgs`（文件头 `QQGame JQS`）；支持多选、拖放导入，Android 支持文件夹递归导入和 ZIP 自动解压（含嵌套 ZIP）。
- **标准棋盘**：完整 129 点位四国军棋棋盘，包含行营、大本营、兵站、公路、铁路及 4 处锋线中点—中央边宫铁路连线。
- **逐步回放**：上一步 / 下一步 / 首步 / 末步、进度条、走子历史跳转、行棋动画、六档速度（0.25× / 0.5× / 0.75× / 1× / 2× / 3×）。
- **视角与明暗**：单击玩家卡片切换明暗牌，双击把棋盘旋转到该玩家视角；支持一键显示四家军衔。
- **复盘标注**：给当前步写备注、给整局加标签、右键伤亡区棋子人工标记或跳转、撤销 / 重做人工标注。
- **关键回合**：自动提示明显失误与好棋妙手，同时支持手工标记好棋 / 漏着 / 关键回合。
- **变着推演**：从当前步改走另一手，自动按规则结算吃子、同归于尽和扛旗；支持引擎走一步、辅助推演和变着库保存对比。
- **本地棋谱库**：搜索、标签、收藏、按步数 / 结局 / 胜负 / 日期筛选、排序、列表 / 图标视图。
- **统计报表**：棋手胜率与习惯、常用开局阵型、场均步数、最常遇对手，支持导出 CSV。
- **关于页面**：点击左上角软件图标（Windows 左键单击、Android 长按 0.5 秒）查看版本、作者 `modou (xiaoxu-soul)`、Apache-2.0 许可、开源地址与第三方组件说明。
- **离线与隐私**：无联网逻辑、无账号系统、无云同步；Android 版不申请网络权限。

## 三个版本

| 版本 | 形态 | 适用平台 | 主要特点 |
| --- | --- | --- | --- |
| 单文件网页版 | 一个独立 HTML 文件 | 现代桌面浏览器 | 无需安装，双击打开即用；数据保存在浏览器本地 IndexedDB |
| Android 横屏版 | 原生 WebView 外壳 APK | Android 7.0+（API 24） | 强制横屏、无网络权限、支持文件夹 / ZIP 批量导入 |
| Windows 原生版 | Rust + eframe + QuickJS | Windows 10 / 11 | 原生窗口、文件对话框、拖放导入；棋谱副本与元数据保存在本机应用数据目录 |

> 仓库只提供源码与构建脚本，不包含 APK / EXE 二进制、签名证书与私钥、个人棋谱或本机路径。

## 快速开始

详细图文操作步骤见 **[docs/USER_GUIDE.md](docs/USER_GUIDE.md)**。构建方法如下。

### 构建单文件网页版

需要 Python 3：

```bash
python3 app/build.py
# 输出：app/dist/烽火复盘.html
```

用 Chrome、Edge、Firefox 等现代浏览器直接打开生成的 HTML 即可使用。

### 构建 Android APK

需要：Python 3、JDK 17、Android SDK（Build-Tools 与至少一个 Android Platform，默认优先使用 33 / `android.jar`），以及 `keytool`、`zip`。

```bash
export ANDROID_SDK_ROOT=/path/to/android-sdk
bash android/build.sh
# 输出：android/dist/fenghuo-replay-android.apk
```

可用环境变量：

- `ANDROID_BUILD_TOOLS`：指定 build-tools 目录（默认优先 `33.0.2`，否则取已安装的最高版本）。
- `ANDROID_JAR`：指定 `android.jar` 路径。
- `KEYSTORE`、`KEY_ALIAS`、`KS_PASS`、`KEY_PASS`：使用正式签名证书；不设置时会在 `android/debug.keystore` 生成测试证书（已被 `.gitignore` 忽略）。

最低支持 Android 7.0（API 24），targetSdk 34，强制横屏，无网络权限。

### 构建 Windows 原生版

需要：Rust 稳定版工具链、Visual Studio Build Tools（C++ 生成工具，用于编译 QuickJS 等原生依赖）。

```powershell
cd native
cargo build --release
# 输出：native\target\release\fenghuo_replay.exe
```

Windows 版运行时优先使用系统自带中文字体（微软雅黑 / 黑体 / 宋体），不随仓库分发字体文件。程序只在本机运行，无联网逻辑。

## 使用指南

### 导入棋谱

- 桌面端点顶部「批量导入」多选 `.jqh` / `.jgs`，或直接把文件拖进窗口。
- Android 版除「批量导入」外，可在棋谱库点「导入文件夹」，递归扫描文件夹中的 `.jqh`、`.jgs` 与 `.zip`；ZIP 会自动解压，支持最多 5 层嵌套。
- 单个棋谱上限 32 MB；ZIP 最多 20,000 个条目，解压后总量上限 512 MB；加密或损坏的 ZIP 不会导入。

### 复盘操作

- 右侧走子历史点击任意一步即可定位；「上一步 / 下一步 / 首步 / 末步」或键盘方向键逐步查看。
- 勾选「播放行棋动画」并选择速度后点击「播放」，可自动连续回放。
- 左侧玩家卡片：单击切换明牌 / 暗牌，双击旋转棋盘到该玩家视角；顶部「显示军衔」可一键显示四家军衔。
- 右侧「走法」可查看棋子大小与走法规则；「标签」给整局加标签；「备注」给当前步记录想法。
- 在伤亡区右键棋子可人工标记伤亡或跳转到对应步数。

常用快捷键（网页版 / Android 外接键盘）：`←/→` 上 / 下一步，`空格` 播放 / 暂停，`Home/End` 首 / 末步，`R` 旋转棋盘，`V` 显示 / 隐藏四家军衔，`Esc` 关闭弹层。Windows 原生版支持方向键、`Home`、`End`、空格与 `R`。

### 关键回合

「关键回合」弹层分为全部、人工标记、明显失误、好棋妙手四类。点击顶部「好棋 / 漏着 / 关键回合」可给当前步手工标记，点击任意条目直接跳到该步。自动提示基于已记录的局面和结果推断，仅作复盘参考。

### 推演乾坤

在任意步点击「推演乾坤」：

- 手动变着：点击当前行棋方棋子，再点高亮落点，系统自动结算吃子、同归于尽与扛旗。
- 「走一步」让所选引擎替当前方走一步；「辅助推演」让引擎连续替其余三方落子，轮到下方主视角时自动暂停。
- 引擎可选「三军」（三套引擎投票）、「烽火」、「星火」、「燎原」。
- 可「退一步」、把变着「保存分支」到变着库与原谱对比，或「退出推演」回到原棋谱。
- 变着只写入本机，不修改原始棋谱文件。

### 棋谱库与统计

- 棋谱库支持搜索棋手 / 文件名 / 标签，按步数、结局、胜负方、日期、标签、收藏筛选，支持排序和列表 / 图标视图切换。
- 点击星标收藏，点击 `#` 编辑标签。
- 「统计报表」展示本地对局数、已分胜负、和棋、场均步数、棋手胜率、常用开局阵型与最常遇对手，可导出 CSV。
- 「清空」会删除本地棋谱库全部数据，操作不可撤销。

## 数据与隐私

| 版本 | 本地数据位置 |
| --- | --- |
| 单文件网页版 | 浏览器本地 IndexedDB；清理站点数据会清空棋谱库 |
| Android 版 | 应用私有 WebView 数据目录；卸载应用会清空 |
| Windows 原生版 | `%LOCALAPPDATA%\FenghuoReplay\v4\`，其中 `library\` 保存棋谱副本，`meta\` 保存标签、备注、人工标记与变着 |

三端均不包含账号系统、云同步或上传逻辑。需要迁移棋谱时，请保留原始 `.jqh` / `.jgs` 文件并重新导入。

## 目录结构

```text
app/                        网页核心（单文件 HTML 构建源）
  src/app.js                界面、棋盘渲染、合法走法、棋谱库、变着推演
  src/engine.js             JQH / JGS 解析与回放核心
  src/fenghuo_bundle.js     内置烽火 / 星火 / 燎原引擎与规则核心
  src/style.css             界面样式与横屏紧凑布局
  src/index.template.html   页面模板
  src/icon.svg              内置 Logo（构建时内嵌为 data URI）
  build.py                  合并为 app/dist/烽火复盘.html

android/                    Android 横屏工程（原生 WebView，无第三方运行库）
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

docs/
  USER_GUIDE.md             详细图文使用说明
  screenshots/              README 界面演示截图
```

## 技术说明

- **棋盘与规则**：`app/src/fenghuo_bundle.js` 和 `native/assets/fenghuo_bundle.js` 包含四国军棋规则与引擎核心；棋盘拓扑由 `native/assets/board4p.json` 描述。
- **棋谱解析**：网页与 Android 使用 `app/src/engine.js`；Windows 原生版使用 `native/src/model.rs` 独立解析 `.jqh` / `.jgs`。
- **引擎接入**：网页 / Android 直接运行内置 JS 引擎；Windows 原生版通过 QuickJS（`rquickjs`）在本地宿主进程中执行同一套引擎脚本，不使用在线服务。
- **Android 外壳**：只依赖 Android SDK 标准 API（`android.*`、`org.json.*`），没有 AndroidX、Kotlin 或第三方运行库。
- **界面截图**：`docs/screenshots/` 由当前源码构建的离线网页版生成，可在无网络环境打开。

## 许可证与第三方组件

本项目源码采用 **Apache License 2.0**，详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。

- 你可以自由使用、修改、分发和商用，但需保留许可证与版权声明；修改后的文件需注明变更。
- 第三方 Rust crates、Android 依赖与字体说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- 仓库不分发字体文件、签名证书或第三方商标素材。

## 参与贡献

欢迎通过 Issue 反馈兼容性、解析规则、复现步骤或改进建议；提交代码前请确保不包含个人棋谱、签名证书、账号信息或本机绝对路径。
