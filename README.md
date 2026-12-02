<p align="center"><img src="icon.svg" width="96" alt="dsh-herdr-plugin icon"></p>

<h1 align="center">dsh-herdr-plugin</h1>

> **English** | [简体中文](README.zh-CN.md)

Run [Herdr](https://herdr.dev), the terminal multiplexer for coding agents, inside [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness). Each conversation gets its own Herdr session in the DSH sidebar, and the agent drives panes, commands and other coding agents through `herdr_*` tools.

## Highlights

| | |
|---|---|
| **Herdr in the sidebar** | The Herdr TUI opens in a terminal tab of DSH's right sidebar, next to the conversation. You can watch the agent work and type into it yourself. |
| **One session per conversation** | Every conversation gets a private Herdr session (`dsh-<id>`), started in the project folder. Your own Herdr session is never touched unless you ask for it. |
| **Agent tools** | 20 `herdr_*` tools: run commands in panes, start/prompt/wait for agents (`pi`, `codex`, `claude`, …), read output, manage workspaces, tabs and layouts, send notifications. |
| **Herdr agent preset** | Pick **Herdr** when starting a new conversation to get an agent set up to delegate work to Herdr panes. |
| **Web panel** | A Herdr tab lists the conversation's panes and agents with live status, and has buttons to open Herdr in the sidebar. |
| **Background waits** | `herdr_agent_wait` and `herdr_pane_run` can run in the background and return a DSH job id. |

## Requirements

- DSH `>=0.2.2-rc.3 <0.3.0` with a Web profile (e.g. `web`)
- [Herdr](https://herdr.dev) on `PATH` (tested with 0.9.5, protocol 22). The plugin starts Herdr servers itself.
- Linux or macOS

## Install

In the DSH Web GUI, open **Plugins → Add plugin** and paste:

```text
https://github.com/Magica-Chen/dsh-herdr-plugin/releases/download/v0.1.0/magica-chen-dsh-plugin-herdr-0.1.0.tgz
```

Or from a terminal:

```sh
dsh plugin --profile web add https://github.com/Magica-Chen/dsh-herdr-plugin/releases/download/v0.1.0/magica-chen-dsh-plugin-herdr-0.1.0.tgz
```

Refresh the Web page afterwards. To upgrade, install a newer URL from the [Releases page](https://github.com/Magica-Chen/dsh-herdr-plugin/releases) the same way.

<details>
<summary>Install from source</summary>

```sh
git clone https://github.com/Magica-Chen/dsh-herdr-plugin.git
cd dsh-herdr-plugin && npm install && npm run build
dsh plugin --profile web add "$PWD"
```

</details>

## Usage

- **Start a Herdr conversation:** choose the **Herdr** preset on the new-conversation page, or just ask any agent to use Herdr.
- **Open Herdr yourself:** use the buttons in the Herdr panel, or ask the agent to open it in the sidebar.
- **Sidebar targets** (`herdr_open_sidebar`):
  - `mode: "new"` (default): the conversation's own session. It keeps running after the tab closes, and reopening returns to it.
  - `mode: "shared"`: attach to your shared Herdr session, the same panes you see in your other Herdr terminals. This also switches the conversation's `herdr_*` tools to it.
  - `herdr_session: "<name>"`: attach to any named session.
- **Configuration:** `sidebarMode` (`new` | `shared`) sets the default target.

Tabs the agent opens run under the conversation's sandbox mode. Tabs you open from the panel run with your own permissions.

## Uninstall

```sh
dsh plugin --profile web remove @magica-chen/dsh-plugin-herdr
```

Per-conversation sessions keep running until you remove them. List them with `herdr session list`, then run `herdr session stop <name> && herdr session delete <name>` for each `dsh-…` session.

## Development

```sh
npm install               # build tools only
npm run link:dsh          # link node_modules/@deepseek-ai to your DSH installation
npm run build             # build lib/ (server entries + web bundle)
npm run quality           # typecheck + protocol-type drift check + unit tests
npm run test:integration  # against a live Herdr server; skips when unavailable
```

The plugin has no runtime dependencies of its own: DSH supplies `@deepseek-ai/*` from its installation. `link:dsh` (run automatically before `build`) points `node_modules/@deepseek-ai` at the DSH on `PATH` (or `DSH_INSTALL_DIR`), so tests use the same packages DSH runs.

To release, bump `version` in `package.json` and push a `v<version>` tag. CI runs the quality gate and attaches the tarball to a GitHub release. It also publishes to npm when the `NPM_TOKEN` secret is set.

## License

MIT. Originally derived from [sunny0826/dsh-plugin-herdr](https://github.com/sunny0826/dsh-plugin-herdr).
