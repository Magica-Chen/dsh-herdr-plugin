# DSH Herdr 插件

> [English](README.md) | **简体中文**

![home](assets/demo.gif)

[DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) 的 Herdr 控制面插件：在 DSH 会话中直接观察与驱动 [Herdr](https://herdr.dev)——面向 AI 编码代理的终端工作区管理器。

## 功能

- **控制面** — 通过 Herdr Unix-domain socket 提供 20 个 `herdr_*` 工具（snapshot、agents、panes、workspaces、layout、notifications、sidebar）
- **会话级 UI** — Herdr Tab 与侧边面板仅展示当前会话的 workspace；非 Herdr 模式下自动隐藏
- **Herdr 模式** — 新建对话时选择「Herdr」代理预设：该对话获得自己的 Herdr 会话（`dsh-<id>`），在项目目录启动并显示在 DSH 侧栏，绝不触碰你已有的 Herdr
- **后台等待** — `herdr_agent_wait` / `herdr_pane_run` 支持 `run_in_background`，返回 DSH job id（用 `job_output` 收取）
- **在 DSH 侧栏打开 Herdr**：`herdr_open_sidebar` 工具（或面板按钮）在 DSH 右侧栏终端标签中运行 Herdr TUI，按需启动 Herdr server。两种目标：
  - `mode: "new"`（默认，「在侧栏新开 Herdr」）：为本对话专属的独立 Herdr 会话（`herdr --session dsh-<id>`），有自己的 workspace 与 pane，与你在别处运行的 Herdr 互不影响；再次打开回到同一会话，关闭标签后会话继续运行（用 `herdr session stop|delete dsh-<id>` 清理）。
  - `mode: "shared"`（「在侧栏附着 Herdr」）：作为插件共享会话的第二个客户端，与你已有终端里的 Herdr 是同一批 pane，并聚焦本对话的 workspace。
  - `herdr_session: "<名称>"` 附着任意命名会话（`"default"` 为默认会话）。默认目标由配置 `sidebarMode`（`new` | `shared`）决定。
  - 每个对话的所有 `herdr_*` 工具默认作用于该对话专属的 Herdr 会话（`dsh-<id>`），首次使用时自动启动并在侧栏打开——除非你显式以 `shared` 打开（本对话工具随之切到共享会话）或配置 `sidebarMode: shared`，否则绝不触碰你已有的 Herdr。未给 `pane_id` 时 `herdr_agent_start` 复用该会话聚焦的空 pane，否则在其旁 split。
  模型打开的标签沿用会话沙箱模式，面板按钮以用户自身权限打开。

## 安装

前置条件：

- DSH `>=0.2.2-rc.3 <0.3.0`（Web profile，如 `web`）
- `PATH` 上有 [Herdr](https://herdr.dev)（已在 herdr 0.9.5 / 协议 22 上测试）；插件会按需自行启动 Herdr server
- Linux 或 macOS（Herdr 使用 Unix-domain socket）

**在 DSH Web 界面安装：** 打开 **插件 → 添加插件**，粘贴发布包地址：

```text
https://github.com/Magica-Chen/dsh-herdr-plugin/releases/download/v0.1.0/magica-chen-dsh-plugin-herdr-0.1.0.tgz
```

**命令行安装：**

```sh
# GitHub Release 发布包（推荐）
dsh plugin --profile web add https://github.com/Magica-Chen/dsh-herdr-plugin/releases/download/v0.1.0/magica-chen-dsh-plugin-herdr-0.1.0.tgz

# npm（发布后可用）
dsh plugin --profile web add @magica-chen/dsh-plugin-herdr

# 源码安装
git clone https://github.com/Magica-Chen/dsh-herdr-plugin.git
cd dsh-herdr-plugin && npm install && npm run build
dsh plugin --profile web add "$PWD"
```

也可以直接让 DSH 代理安装：「从 <发布包地址> 安装插件」（使用 `plugin_manager` → `install_bundle`）。安装后刷新网页加载面板；`dsh plugin --profile web list` 中 `dsh-plugin-herdr-client`、`dsh-plugin-herdr`、`preset-herdr` 三行应为启用状态。

所有版本见 [Releases 页面](https://github.com/Magica-Chen/dsh-herdr-plugin/releases)；升级时用同样方式安装新版本的发布包地址。

插件把 DSH 相关包（`@deepseek-ai/cordis`、`dsh-tools` 等）声明为 **peerDependencies**，始终从 DSH 安装中解析，不会装入过期副本。

## 卸载

```sh
dsh plugin --profile web remove @magica-chen/dsh-plugin-herdr
```

移除 bundle 即卸载工具、面板与「Herdr」代理预设。每个对话的 Herdr 会话会继续运行，需要时手动清理：`herdr session list`，再对每个 `dsh-…` 会话执行 `herdr session stop <名称>` 与 `herdr session delete <名称>`。

## 开发

```sh
npm install               # 仅安装构建工具（tsdown、typescript、xterm、类型）
npm run link:dsh          # 把 node_modules/@deepseek-ai 链接到本机 DSH 安装
npm run build             # tsdown：node 入口 + web client bundle 输出到 lib/
npm run quality           # typecheck + gen-types 漂移检查 + 单测
npm test                  # 单测（node --test）
npm run test:integration  # 对接真实 herdr server；不可用时跳过
npm run gen:types         # 从 herdr schema fixture 重新生成协议类型
```

插件自身没有运行时依赖：DSH 从自身安装解析 `@deepseek-ai/*`，安装后的副本不需要 `node_modules`。开发时 `link:dsh`（`build`、`typecheck` 前也会自动执行）把 `node_modules/@deepseek-ai` 指向 `PATH` 上的 DSH（或 `DSH_INSTALL_DIR`），类型检查与测试使用的正是 DSH 运行时的包。

发布：修改 `package.json` 的 `version`，推送 `v<version>` 标签。release 工作流会跑质量门、打包、创建 GitHub Release 并附上发布包；若仓库配置了 `NPM_TOKEN` secret，同时发布到 npm。

## 致谢

基于 [sunny0826/dsh-plugin-herdr](https://github.com/sunny0826/dsh-plugin-herdr)（MIT）。本分支适配 DSH 0.2.2 与 Herdr 协议 22，修复了若干运行时问题，并新增在 DSH 侧栏中为每个对话提供独立 Herdr 会话。
