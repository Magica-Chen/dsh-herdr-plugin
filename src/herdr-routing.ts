import type { Context } from '@deepseek-ai/cordis'
import type { HerdrClient } from './client/index.ts'
import { getBindingRegistry, type HerdrSessionBinding } from './binding-registry.ts'

/**
 * 会话级 herdr 路由：DSH 会话 → 目标 herdr 会话。
 *
 * 默认（sidebarMode = new）每个 DSH 会话的 herdr_* 工具都作用于该会话专属的
 * herdr 会话（dsh-<id>），首次使用时自动启动其 server 并在侧栏打开；
 * 用户的共享 herdr（已有终端里的那个）只有在显式选择 shared 后才会被触碰。
 */

export interface HerdrRoute {
  /** herdr 会话名（null = 默认会话）。 */
  session: string | null
  socketPath: string
  /** true = 显式选择了插件共享会话（用户已有终端的 herdr）。 */
  shared?: boolean
}

const KEY = Symbol.for('dsh-plugin-herdr.routes')
const RESOLVER_KEY = Symbol.for('dsh-plugin-herdr.route-resolver')

export function getRoutes(): Map<string, HerdrRoute> {
  const g = globalThis as Record<symbol, Map<string, HerdrRoute> | undefined>
  return (g[KEY] ??= new Map())
}

export function setRoute(sessionId: string, route: HerdrRoute | null): void {
  if (route) getRoutes().set(sessionId, route)
  else getRoutes().delete(sessionId)
}

export function getRoute(sessionId: string | undefined): HerdrRoute | undefined {
  return sessionId ? getRoutes().get(sessionId) : undefined
}

/** 路由解析器：确保目标 herdr 会话可用（启动 server / 打开侧栏）并返回路由；null = 用共享会话。 */
export type RouteResolver = (sessionId: string, signal?: AbortSignal) => Promise<HerdrRoute | null>

export function setRouteResolver(resolver: RouteResolver | null): void {
  const g = globalThis as Record<symbol, RouteResolver | null | undefined>
  g[RESOLVER_KEY] = resolver
}

function getRouteResolver(): RouteResolver | null {
  return (globalThis as Record<symbol, RouteResolver | null | undefined>)[RESOLVER_KEY] ?? null
}

/** 可按 socket 派生的客户端（SocketHerdrClient 实现）。 */
interface DerivableClient extends HerdrClient {
  withSocket?(socketPath: string): HerdrClient
}

/**
 * 该会话应使用的 herdr 客户端。
 * - 无会话（无调用 agent）→ 共享服务；
 * - 有解析器 → 由其决定（默认专属会话，必要时启动并打开侧栏）；
 * - 无解析器（测试）→ 仅按已记录路由派生。
 */
export async function herdrFor(ctx: Context, sessionId: string | undefined, signal?: AbortSignal): Promise<HerdrClient> {
  const base = ctx.herdr as DerivableClient
  if (!sessionId) return base
  const resolver = getRouteResolver()
  const route = resolver ? await resolver(sessionId, signal) : getRoute(sessionId) ?? null
  if (!route || route.shared || typeof base.withSocket !== 'function') return base
  return base.withSocket(route.socketPath)
}

/** 该会话当前是否路由到非共享 herdr 会话。 */
export function isRoutedAway(sessionId: string | undefined): boolean {
  const route = getRoute(sessionId)
  return !!route && !route.shared
}

/**
 * 会话绑定的专属 pane 仅存在于共享会话中；路由到其它 herdr 会话时视为无绑定。
 */
export function boundPaneFor(sessionId: string | undefined): HerdrSessionBinding | undefined {
  if (!sessionId) return undefined
  const binding = getBindingRegistry().get(sessionId)
  if (!binding) return undefined
  const route = getRoute(sessionId)
  const routedAway = !!route && !route.shared
  if (binding.herdr_session === undefined) return routedAway ? undefined : binding
  // 专属会话中的绑定：仅当当前路由正指向同一 herdr 会话时有效
  return routedAway && route!.session === binding.herdr_session ? binding : undefined
}
