import type { Context } from '@deepseek-ai/cordis'

/**
 * 在 DSH 右侧栏打开一个新终端并在其中运行 herdr（TUI 客户端）。
 *
 * 依赖 DSH 0.2.x 的 `terminalController.openForAgent`：Agent 终端会自动出现在
 * 当前会话的侧栏（dsh-client-ui-sidebar-terminal），用户首次按键即接管控制。
 * 两个服务都是可选的（ctx.get），缺失时给出明确错误而不是崩溃。
 */

// ---- 最小结构类型（避免对 dsh-api-terminal-controller / dsh-sandbox 产生硬依赖） ----

export type SandboxMode = 'read-only' | 'workspace-write' | 'danger-full-access'

export interface SandboxExecutionPolicy {
  mode: SandboxMode
  workspaceRoot: string
  additionalWritableRoots?: readonly string[]
  sessionId?: string
}

export interface SidebarAgent {
  readonly id: string
  readonly session?: unknown
}

export interface SidebarTerminal {
  readonly id: string
  readonly pid: number
  readonly info: { readonly state: 'running' | 'exited' | 'failed'; readonly title: string; readonly sandboxMode?: string }
  write(data: string): Promise<void>
  close(): Promise<void>
}

export interface TerminalControllerLike {
  openForAgent(agent: SidebarAgent, request: {
    title: string
    cwd?: string
    cols: number
    rows: number
    policy: SandboxExecutionPolicy
    preferredShells: readonly string[]
    env?: Readonly<Record<string, string>>
  }, signal: AbortSignal): Promise<SidebarTerminal>
}

export interface SandboxPolicyLike {
  resolve(request?: { session?: unknown; mode?: SandboxMode }): SandboxExecutionPolicy
}

export interface OpenSidebarOptions {
  /** herdr 可执行文件（默认 PATH 中的 herdr）。 */
  binPath?: string
  /** herdr 命名会话（--session）；缺省走默认会话。 */
  session?: string | null
  /** 附着前先聚焦的 workspace（herdr workspace focus）。 */
  workspaceId?: string | null
  /** 终端起始目录（项目目录）。 */
  cwd?: string
  /** 标签标题（默认 Herdr）。 */
  title?: string
  /**
   * 用户在面板上主动点击时为 true：以 danger-full-access 启动（等同用户自己开终端）。
   * 模型调用时为 false：沿用会话沙箱策略。
   */
  userInitiated?: boolean
  /** 复用该会话已打开且仍在运行的 herdr 终端（默认 true）。 */
  reuse?: boolean
  signal?: AbortSignal
}

export interface OpenSidebarResult {
  /** 附着的 herdr 会话（default = 默认会话）。 */
  herdr_session: string
  terminal_id: string
  pid: number
  reused: boolean
  sandbox_mode?: string
  command: string
}

export type SidebarTargetMode = 'new' | 'shared'

export interface SidebarTarget {
  /** 实际附着的 herdr 会话名；null = 默认会话。 */
  session: string | null
  /** new = 本 DSH 会话专属；shared = 插件控制的会话；named = 调用方指定。 */
  kind: SidebarTargetMode | 'named'
}

/** herdr 会话名只允许安全字符（作为目录名使用）。 */
const SESSION_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

/** DSH 会话 → 专属 herdr 会话名：dsh-<uuid 前 8 位>（稳定，可重入）。 */
export function dedicatedHerdrSession(sessionId: string): string {
  const core = sessionId.replace(/^session-/, '').replace(/[^A-Za-z0-9]/g, '').slice(0, 8) || 'session'
  return `dsh-${core}`
}

/** 解析侧栏要附着的 herdr 会话（纯函数）：显式名 > 模式（new / shared）。 */
export function resolveSidebarTarget(opts: {
  sessionId: string
  mode?: SidebarTargetMode
  herdrSession?: string | null
  /** 插件配置的 herdr 会话（shared 模式使用）。 */
  sharedSession?: string | null
}): SidebarTarget {
  const named = opts.herdrSession?.trim()
  if (named) {
    if (!SESSION_NAME.test(named)) throw new Error(`invalid herdr session name: ${named} (letters, digits, '.', '_', '-'; max 64)`)
    return { session: named === 'default' ? null : named, kind: 'named' }
  }
  if ((opts.mode ?? 'new') === 'shared') return { session: opts.sharedSession || null, kind: 'shared' }
  return { session: dedicatedHerdrSession(opts.sessionId), kind: 'new' }
}

const KEY = Symbol.for('dsh-plugin-herdr.sidebar-terminals')

/** `${sessionId}\0${herdr 会话}` → 该会话打开的 herdr 侧栏终端（跨热重载共享）。 */
export function getSidebarTerminals(): Map<string, SidebarTerminal> {
  const g = globalThis as Record<symbol, Map<string, SidebarTerminal> | undefined>
  return (g[KEY] ??= new Map())
}

/** POSIX 单引号转义。 */
export function shellQuote(value: string): string {
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(value)) return value
  return `'${value.replace(/'/g, `'\\''`)}'`
}

/** 拼出写入 shell 的命令行（纯函数，便于测试）。 */
export function buildHerdrCommand(opts: Pick<OpenSidebarOptions, 'binPath' | 'session' | 'workspaceId'>): string {
  const bin = shellQuote(opts.binPath || 'herdr')
  const sessionArgs = opts.session ? ` --session ${shellQuote(opts.session)}` : ''
  // exec：退出/分离 herdr 时终端随之结束，侧栏标签显示退出状态
  const attach = `exec ${bin}${sessionArgs}`
  if (!opts.workspaceId) return attach
  return `${bin}${sessionArgs} workspace focus ${shellQuote(opts.workspaceId)} >/dev/null 2>&1; ${attach}`
}

export class SidebarUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SidebarUnavailableError'
  }
}

export async function openHerdrInSidebar(ctx: Context, agent: SidebarAgent, opts: OpenSidebarOptions = {}): Promise<OpenSidebarResult> {
  const controller = (ctx as unknown as { get(name: string): unknown }).get('terminalController') as TerminalControllerLike | undefined
  const sandbox = (ctx as unknown as { get(name: string): unknown }).get('sandboxPolicy') as SandboxPolicyLike | undefined
  if (!controller || typeof controller.openForAgent !== 'function') {
    throw new SidebarUnavailableError('DSH sidebar terminals are unavailable in this profile (service "terminalController" missing; needs the Web composition of DSH >=0.2.2)')
  }
  if (!sandbox || typeof sandbox.resolve !== 'function') {
    throw new SidebarUnavailableError('DSH sandbox policy service ("sandboxPolicy") is unavailable')
  }

  const command = buildHerdrCommand(opts)
  const terminals = getSidebarTerminals()
  const key = terminalKey(agent.id, opts.session)
  const existing = terminals.get(key)
  if (existing && (opts.reuse ?? true) && existing.info.state === 'running') {
    return { herdr_session: opts.session || 'default', terminal_id: String(existing.id), pid: existing.pid, reused: true, sandbox_mode: existing.info.sandboxMode, command }
  }

  const base = sandbox.resolve({ session: agent.session })
  const policy: SandboxExecutionPolicy = opts.userInitiated ? { ...base, mode: 'danger-full-access' } : base
  const signal = opts.signal ?? new AbortController().signal
  const terminal = await controller.openForAgent(agent, {
    title: opts.title || (opts.session ? `Herdr · ${opts.session}` : 'Herdr'),
    ...(opts.cwd ? { cwd: opts.cwd } : {}),
    cols: 160,
    rows: 48,
    policy,
    preferredShells: [],
    // herdr 客户端需要真彩色；DSH 侧栏是 xterm.js
    env: { COLORTERM: 'truecolor', TERM: 'xterm-256color' },
  }, signal)
  terminals.set(key, terminal)
  await terminal.write(`${command}\r`)
  return { herdr_session: opts.session || 'default', terminal_id: String(terminal.id), pid: terminal.pid, reused: false, sandbox_mode: terminal.info.sandboxMode, command }
}

function terminalKey(sessionId: string, herdrSession: string | null | undefined): string {
  return `${sessionId}\0${herdrSession ?? ''}`
}

/** 关闭某 DSH 会话打开的全部 herdr 侧栏终端（不停止 herdr server）。 */
export async function closeSidebarTerminal(sessionId: string): Promise<boolean> {
  const terminals = getSidebarTerminals()
  let closed = false
  for (const [key, t] of [...terminals]) {
    if (!key.startsWith(`${sessionId}\0`)) continue
    terminals.delete(key)
    closed = true
    try { await t.close() } catch { /* 用户已接管或已退出 */ }
  }
  return closed
}
