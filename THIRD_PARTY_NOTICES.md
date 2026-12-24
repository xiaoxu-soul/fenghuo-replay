# 第三方组件与许可说明

本仓库主体代码以 Apache License 2.0 发布。以下为构建或运行时涉及的第三方组件；它们各自保留原有许可证，不因本仓库的 LICENSE 而改变。

## Windows 原生版构建依赖（Rust crates）

具体版本锁定在 `native/Cargo.lock`，各组件许可证以其发布包为准：

- `eframe` / `egui` 0.31.1 — MIT OR Apache-2.0
- `rquickjs` 0.9.0 — MIT
- `serde` / `serde_json` 1.x — MIT OR Apache-2.0
- `encoding_rs` 0.8 — 其发布包声明的开源许可证
- `image` 0.25 — MIT OR Apache-2.0
- `rfd` 0.15（仅 Windows 原生文件对话框）— MIT

## Android

Android 版仅使用 Android SDK 提供的标准框架 API（`android.*`、`org.json.*`），未引入 AndroidX、Kotlin 或第三方运行库。

## 字体

- 仓库不分发字体文件。
- Windows 原生版运行时读取系统已安装字体（如 Microsoft YaHei、SimHei、SimSun），这些字体受系统或字体权利人自己的许可约束。
- 网页版与 Android 版通过 CSS 字体族回退使用设备系统字体。

## 参考与致谢

四国军棋棋盘拓扑与规则引擎为项目自有实现；`native/assets/board4p.json` 由项目规则代码生成。如果后续引入新的第三方代码、素材或字体，请在本文件补充来源、版本与许可证。