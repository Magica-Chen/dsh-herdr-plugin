<p align="center"><img src="icon.svg" width="96" alt="dsh-herdr-plugin icon"></p>

<h1 align="center">dsh-herdr-plugin</h1>

> [English](README.md) | **简体中文**

在 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) 中运行 [Herdr](https://herdr.dev)（面向编码代理的终端复用器）。每个对话在 DSH 侧栏中拥有独立的 Herdr 会话，代理通过 `herdr_*` 工具驱动窗格、命令和其他编码代理。

## 亮点

| | |
|---|---|
| **侧栏中的 Herdr** | Herdr 界面在 DSH 右侧栏的终端标签页中打开，与对话并排，可以观看代理工作，也可以直接输入。 |
| **每个对话一个会话** | 每个对话拥有私有的 Herdr 会话（`dsh-<id>`），在项目目录中启动；除非你明确要求，不会动你自己的 Herdr 会话。 |
| **代理工具** | 20 个 `herdr_*` 工具：在窗格中运行命令、启动/提示/等待代理（`pi`、`codex`、`claude` 等）、读取输出、管理工作区/标签页/布局、发送通知。 |
| **Herdr 代理预设** | 新建对话时选择 **Herdr**，即可获得一个擅长把工作分派到 Herdr 窗格的代理。 |
| **Web 面板** | Herdr 标签页实时列出本对话的窗格与代理状态，并提供在侧栏打开 Herdr 的按钮。 |
| **后台等待** | `herdr_agent_wait` 与 `herdr_pane_run` 可在后台运行，返回 DSH 任务 id。 |

## 环境要求

- DSH `>=0.2.2-rc.3 <0.3.0`，使用 Web profile（如 `web`）
- `PATH` 上有 [Herdr](https://herdr.dev)（已在 0.9.5、协议 22 上测试），插件会自行启动 Herdr 服务
- Linux 或 macOS

## 安装

在 DSH Web 界面打开 **插件 → 添加插件**，粘贴：

```text
https://github.com/Magica-Chen/dsh-herdr-plugin/releases/download/v0.1.0/magica-chen-dsh-plugin-herdr-0.1.0.tgz
```

或在终端中运行：

```sh
dsh plugin --profile web add https://github.com/Magica-Chen/dsh-herdr-plugin/releases/download/v0.1.0/magica-chen-dsh-plugin-herdr-0.1.0.tgz
```

安装后刷新 Web 页面。升级时，从 [Releases 页面](https://github.com/Magica-Chen/dsh-herdr-plugin/releases) 取新版本地址，用同样方式安装。

<details>
<summary>从源码安装</summary>

```sh
git clone https://github.com/Magica-Chen/dsh-herdr-plugin.git
cd dsh-herdr-plugin && npm install && npm run build
dsh plugin --profile web add "$PWD"
```

</details>

## 使用

- **开始 Herdr 对话：** 在新建对话页选择 **Herdr** 预设，或直接让任意代理使用 Herdr。
- **自己打开 Herdr：** 使用 Herdr 面板中的按钮，或让代理在侧栏中打开。
- **侧栏目标**（`herdr_open_sidebar`）：
  - `mode: "new"`（默认）：本对话的专属会话。关闭标签页后继续运行，再次打开会回到同一会话。
  - `mode: "shared"`：连接你共享的 Herdr 会话，即你在其他 Herdr 终端里看到的同一组窗格。这也会把本对话的 `herdr_*` 工具切换到该会话。
  - `herdr_session: "<名称>"`：连接任意命名会话。
- **配置：** `sidebarMode`（`new` | `shared`）设置默认目标。

代理打开的标签页受对话的沙箱模式约束；你从面板打开的标签页使用你自己的权限。

## 卸载

```sh
dsh plugin --profile web remove @magica-chen/dsh-plugin-herdr
```

每个对话的会话在你删除前会一直运行。用 `herdr session list` 列出，再对每个 `dsh-…` 会话运行 `herdr session stop <名称> && herdr session delete <名称>`。

## 开发

```sh
npm install               # 仅安装构建工具
npm run link:dsh          # 把 node_modules/@deepseek-ai 链接到本机 DSH 安装
npm run build             # 构建 lib/（服务端入口 + Web 包）
npm run quality           # 类型检查 + 协议类型漂移检查 + 单元测试
npm run test:integration  # 针对运行中的 Herdr 服务；不可用时跳过
```

插件自身没有运行时依赖：DSH 从自身安装提供 `@deepseek-ai/*`。`link:dsh`（`build` 前自动执行）把 `node_modules/@deepseek-ai` 指向 `PATH` 上的 DSH（或 `DSH_INSTALL_DIR`），测试使用的正是 DSH 运行时的包。

发布：修改 `package.json` 中的 `version`，推送 `v<version>` 标签。CI 会运行质量检查，并把安装包附加到 GitHub Release；设置了 `NPM_TOKEN` secret 时还会发布到 npm。

## 许可证

MIT。最初衍生自 [sunny0826/dsh-plugin-herdr](https://github.com/sunny0826/dsh-plugin-herdr)。
