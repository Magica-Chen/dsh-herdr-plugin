# DSH Herdr plugin

> **English** | [简体中文](README.zh-CN.md)

![home](assets/demo.gif)

Herdr control-plane plugin for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness): observe and drive [Herdr](https://herdr.dev) — a terminal workspace manager for AI coding agents — directly from DSH sessions.

## Features

- **Control plane** — 20 `herdr_*` tools over Herdr's Unix-domain socket (snapshot, agents, panes, workspaces, layout, notifications, sidebar)
- **Session-scoped UI** — Herdr tab and side panel show only the current session's workspace; hidden outside Herdr mode
- **Herdr mode** — pick the **Herdr** agent preset for a new conversation: it gets its own Herdr session (`dsh-<id>`), started in the project folder and shown in the DSH sidebar. Your existing Herdr is never touched (declared in `cordis.patch.yml` as an `@deepseek-ai/dsh-agent-preset` row)
- **Herdr in the DSH sidebar** — `herdr_open_sidebar` (or the panel buttons) opens the Herdr TUI in a terminal tab of DSH's right sidebar, starting the Herdr server if needed. Two targets:
  - `mode: "new"` (default, **New Herdr in sidebar**) — a separate Herdr session dedicated to the conversation (`herdr --session dsh-<id>`), with its own workspaces and panes, independent of the Herdr you run elsewhere. Reopening returns to the same session; it keeps running after the tab closes (`herdr session stop|delete dsh-<id>` to remove it).
  - `mode: "shared"` (**Attach Herdr in sidebar**) — a second client of the shared Herdr session, i.e. the same panes as your other Herdr terminals, focused on the conversation's workspace.
  - `herdr_session: "<name>"` attaches to any named session (`"default"` = the default one). Change the default with the `sidebarMode` config (`new` | `shared`).
  - Every `herdr_*` tool in a conversation acts on that conversation's own Herdr session (`dsh-<id>`), started and opened in the sidebar automatically on first use — your existing Herdr is never touched unless you explicitly open `shared` (which switches the conversation's tools to it) or set `sidebarMode: shared`. Without `pane_id`, `herdr_agent_start` reuses the focused empty pane there or splits next to it.
  Model-opened tabs run under the session's sandbox mode; the panel buttons open with your own user permissions.
- **Background waits** — `herdr_agent_wait` / `herdr_pane_run` accept `run_in_background` and return a DSH job id (collect with `job_output`)

## Install

Prerequisites:

- DSH `>=0.2.2-rc.3 <0.3.0` (Web profile, e.g. `web`)
- [Herdr](https://herdr.dev) on `PATH` (tested with herdr 0.9.5, protocol 22). The plugin starts Herdr servers itself when needed.
- Linux or macOS (Herdr's socket is a Unix-domain socket)

**From the DSH Web GUI:** open **Plugins → Add plugin** and paste the release tarball URL:

```text
https://github.com/Magica-Chen/dsh-herdr-plugin/releases/download/v0.1.0/magica-chen-dsh-plugin-herdr-0.1.0.tgz
```

**From the command line:**

```sh
# GitHub release tarball (recommended)
dsh plugin --profile web add https://github.com/Magica-Chen/dsh-herdr-plugin/releases/download/v0.1.0/magica-chen-dsh-plugin-herdr-0.1.0.tgz

# npm (when published)
dsh plugin --profile web add @magica-chen/dsh-plugin-herdr

# from source
git clone https://github.com/Magica-Chen/dsh-herdr-plugin.git
cd dsh-herdr-plugin && npm install && npm run build
dsh plugin --profile web add "$PWD"
```

You can also ask a DSH agent to install it: *"install the plugin from <tarball URL>"* (it uses `plugin_manager` → `install_bundle`). Refresh the Web page afterwards to load the panel. The rows `dsh-plugin-herdr-client`, `dsh-plugin-herdr` and `preset-herdr` should be active in `dsh plugin --profile web list`.

Every release is listed on the [Releases page](https://github.com/Magica-Chen/dsh-herdr-plugin/releases); to upgrade, install the newer tarball URL the same way.

The plugin declares its DSH packages (`@deepseek-ai/cordis`, `dsh-tools`, …) as **peer dependencies**, so they always resolve from your DSH installation rather than from a copy installed next to the plugin.

## Uninstall

```sh
dsh plugin --profile web remove @magica-chen/dsh-plugin-herdr
```

Removing the bundle unloads the tools, the panel and the **Herdr** agent preset. Per-conversation Herdr sessions keep running until you remove them: `herdr session list`, then `herdr session stop <name>` and `herdr session delete <name>` for each `dsh-…` session.

## Development

```sh
npm install               # build tools only (tsdown, typescript, xterm, types)
npm run link:dsh          # link node_modules/@deepseek-ai to your DSH installation
npm run build             # tsdown: node entries + web client bundle into lib/
npm run quality           # typecheck + gen-types drift check + unit tests
npm test                  # unit tests (node --test)
npm run test:integration  # against a live herdr server; skips when unavailable
npm run gen:types         # regenerate protocol types from the herdr schema fixture
```

The plugin has no runtime dependencies of its own: DSH resolves `@deepseek-ai/*` from its installation, so an installed copy needs no `node_modules`. For development, `link:dsh` (also run automatically before `build` and `typecheck`) points `node_modules/@deepseek-ai` at the DSH found on `PATH` (or `DSH_INSTALL_DIR`), so types and tests use the exact packages DSH runs.

Releases: bump `version` in `package.json`, then push a `v<version>` tag. The release workflow runs the quality gate, packs the tarball, attaches it to a GitHub release, and publishes to npm when the `NPM_TOKEN` repository secret is set.

## Credits

Based on [sunny0826/dsh-plugin-herdr](https://github.com/sunny0826/dsh-plugin-herdr) (MIT). This fork updates it for DSH 0.2.2 and Herdr protocol 22, fixes several runtime bugs, and adds per-conversation Herdr sessions in the DSH sidebar.
