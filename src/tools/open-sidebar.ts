import { basename } from 'node:path'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { HerdrClient } from '../client/index.ts'
import type { Context } from '@deepseek-ai/cordis'
import { resolveSession, resolveSocketPath, type Config } from '../config.ts'
import { getBindingRegistry, isSharedBinding } from '../binding-registry.ts'
import { startHerdrServer } from '../status.ts'
import {
  openHerdrInSidebar,
  resolveSidebarTarget,
  type OpenSidebarResult,
  type SidebarAgent,
  type SidebarTargetMode,
} from '../sidebar-terminal.ts'
import { toToolError } from './shared.ts'
import { setRoute } from '../herdr-routing.ts'

export function renderOpenSidebar(value: OpenSidebarResult): string {
  const target = value.herdr_session === 'default' ? 'the default herdr session' : `herdr session "${value.herdr_session}"`
  const note = `; herdr_* tools in this conversation act on ${target}`
  if (value.reused) return `${target} is already open in sidebar terminal ${value.terminal_id}${note}`
  const mode = value.sandbox_mode ? ` (sandbox: ${value.sandbox_mode})` : ''
  return `opened ${target} in a new sidebar terminal ${value.terminal_id}${mode}${note}`
}

export interface LaunchSidebarRequest {
  mode?: SidebarTargetMode
  herdrSession?: string | null
  workspaceId?: string | null
  newTab?: boolean
  userInitiated?: boolean
  signal?: AbortSignal
}

/**
 * 工具与面板路由共用：解析目标 herdr 会话 → 宿主侧确保其 server 运行 → 侧栏开终端附着。
 * server 由宿主（非沙箱）启动：沙箱内的终端无法写 ~/.config/herdr/sessions/。
 */
/** DSH 会话的项目目录（agent.session.header.cwd）。 */
export function sessionCwd(agent: SidebarAgent): string | undefined {
  const cwd = (agent.session as { header?: { cwd?: unknown } } | undefined)?.header?.cwd
  return typeof cwd === 'string' && cwd !== '' ? cwd : undefined
}

/** 若该 herdr 会话还没有 workspace，在项目目录创建首个（失败不阻塞附着）。 */
export async function seedProjectWorkspace(ctx: Context, socketPath: string, cwd: string): Promise<boolean> {
  const base = (ctx as unknown as { herdr?: HerdrClient & { withSocket?(p: string): HerdrClient } }).herdr
  if (!base || typeof base.withSocket !== 'function') return false
  const herdr = base.withSocket(socketPath)
  try {
    const snap = await herdr.snapshot()
    if ((snap.workspaces ?? []).length > 0) return false
    const label = basename(cwd) || undefined
    await herdr.workspaceCreate({ cwd, ...(label ? { label } : {}) })
    return true
  } catch {
    return false
  }
}

export async function launchSidebarHerdr(
  ctx: Context,
  agent: SidebarAgent,
  config: Pick<Config, 'socketPath' | 'session' | 'sidebarMode'>,
  req: LaunchSidebarRequest = {},
): Promise<OpenSidebarResult> {
  const sharedSession = resolveSession(config) ?? null
  const target = resolveSidebarTarget({
    sessionId: agent.id,
    mode: req.mode ?? config.sidebarMode ?? 'new',
    herdrSession: req.herdrSession,
    sharedSession,
  })
  // 显式 socketPath 只属于共享会话；其它会话按名字推导 socket
  const socketPath = target.session === sharedSession
    ? resolveSocketPath(config)
    : resolveSocketPath({ session: target.session ?? undefined }, { ...process.env, HERDR_SOCKET_PATH: undefined, HERDR_SESSION: undefined })
  if (!socketPath) throw new Error('herdr socket path unresolvable (POSIX only; Windows is not supported)')
  // 专属/命名会话的 server 在项目目录启动：首个 pane 及其 split 都从项目目录开始
  const projectCwd = target.session === sharedSession ? undefined : sessionCwd(agent)
  const server = await startHerdrServer(socketPath, { session: target.session, ...(projectCwd ? { cwd: projectCwd } : {}) })
  if (!server.running) throw new Error(`herdr server for ${target.session ?? 'the default session'} is not running and could not be started`)
  // 空会话：先在项目目录建首个 workspace，否则 herdr 客户端附着时会在 $HOME 自动建一个
  if (projectCwd) await seedProjectWorkspace(ctx, socketPath, projectCwd)
  // 会话级路由：之后本 DSH 会话的 herdr_* 工具作用于侧栏里的这个 herdr 会话
  setRoute(agent.id, { session: target.session, socketPath, ...(target.session === sharedSession ? { shared: true } : {}) })
  // 本会话的专属 workspace 只存在于插件控制的（共享）会话中
  const shareBinding = getBindingRegistry().get(agent.id)
  const bound = target.session === sharedSession && shareBinding && isSharedBinding(shareBinding) ? shareBinding.workspace_id : undefined
  return openHerdrInSidebar(ctx, agent, {
    session: target.session,
    workspaceId: req.workspaceId || bound || null,
    ...(sessionCwd(agent) ? { cwd: sessionCwd(agent) } : {}),
    reuse: !req.newTab,
    userInitiated: req.userInitiated,
    signal: req.signal,
  })
}

/** herdr_open_sidebar：在 DSH 右侧栏新开一个终端运行 herdr TUI。 */
export function registerOpenSidebar(ctx: Context, config: Pick<Config, 'socketPath' | 'session' | 'sidebarMode'>) {
  const defaultMode = config.sidebarMode ?? 'new'
  ctx.tools.register(defineTool({
    name: 'herdr_open_sidebar',
    description:
      'Open the Herdr TUI in a terminal tab in the DSH right sidebar, so the user can watch and use Herdr next to the conversation. ' +
      'mode "new" attaches to a separate Herdr session dedicated to this DSH session (its own workspaces and panes, independent of the user\'s other Herdr); ' +
      'mode "shared" attaches to the Herdr session the herdr_* tools control, the same panes the user sees in their other Herdr terminals. ' +
      `Default mode: "${defaultMode}". Starts the Herdr server if needed. The user takes over the tab with their first keystroke. ` +
      'Reuses the tab this session already opened for the same Herdr session unless new_tab is true. ' +
      'Every herdr_* tool in this conversation acts on the Herdr session last opened here; by default that is the dedicated "new" session, opened in the sidebar automatically on first use. ' +
      'Use mode "shared" ONLY when the user explicitly asks for their existing/shared Herdr: it switches all herdr_* tools of this conversation to it.',
    parameters: {
      mode: { type: 'string', enum: ['new', 'shared'], description: `"new" = dedicated Herdr session for this DSH session; "shared" = the Herdr session the herdr_* tools control (default "${defaultMode}")` },
      herdr_session: { type: 'string', description: 'Attach to this named Herdr session instead (created if missing; "default" = the default session). Overrides mode' },
      workspace_id: { type: 'string', description: 'Workspace to focus before attaching (shared mode defaults to this session\'s Herdr workspace, if any)' },
      new_tab: { type: 'boolean', description: 'Open another tab even if this session already has one for the same Herdr session' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          herdr_session: { type: 'string', required: true },
          terminal_id: { type: 'string', required: true },
          pid: { type: 'number', required: true },
          reused: { type: 'boolean', required: true },
          sandbox_mode: { type: 'string' },
          command: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: renderOpenSidebar(value as OpenSidebarResult) }],
    },
    presentCall: () => ({ card: 'generic', title: 'Open Herdr in sidebar' } as const),
    async execute(args, exec) {
      try {
        if (!exec.agent) throw new Error('herdr_open_sidebar needs a session (no calling agent)')
        const result = await launchSidebarHerdr(ctx, exec.agent as never, config, {
          mode: args.mode as SidebarTargetMode | undefined,
          herdrSession: args.herdr_session,
          workspaceId: args.workspace_id,
          newTab: args.new_tab,
          signal: exec.signal,
        })
        const { sandbox_mode, ...rest } = result
        return sandbox_mode ? { ...rest, sandbox_mode } : rest
      } catch (err) {
        toToolError(err)
      }
    },
  }))
}
