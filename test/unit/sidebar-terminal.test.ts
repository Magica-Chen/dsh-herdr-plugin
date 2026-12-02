import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildHerdrCommand, closeSidebarTerminal, dedicatedHerdrSession, getSidebarTerminals, openHerdrInSidebar, resolveSidebarTarget, shellQuote } from '../../src/sidebar-terminal.ts'
import { herdrServerArgs } from '../../src/status.ts'
import { renderOpenSidebar } from '../../src/tools/open-sidebar.ts'

test('shellQuote leaves safe tokens and quotes the rest', () => {
  assert.equal(shellQuote('w1'), 'w1')
  assert.equal(shellQuote("a b'c"), `'a b'\\''c'`)
})

test('buildHerdrCommand attaches with exec, optional session and workspace focus', () => {
  assert.equal(buildHerdrCommand({}), 'exec herdr')
  assert.equal(buildHerdrCommand({ session: 'dev' }), 'exec herdr --session dev')
  assert.equal(
    buildHerdrCommand({ binPath: '/opt/my herdr', workspaceId: 'w4' }),
    `'/opt/my herdr' workspace focus w4 >/dev/null 2>&1; exec '/opt/my herdr'`,
  )
})

function fakeCtx(services: Record<string, unknown>) {
  return { get: (name: string) => services[name] } as never
}

test('openHerdrInSidebar opens an agent terminal, writes the command, and reuses it', async () => {
  getSidebarTerminals().clear()
  const calls: Array<{ request: { policy: { mode: string }; title: string } }> = []
  const writes: string[] = []
  const terminal = {
    id: 't1', pid: 42, info: { state: 'running' as const, title: 'Herdr', sandboxMode: 'workspace-write' },
    write: async (d: string) => { writes.push(d) },
    close: async () => {},
  }
  const ctx = fakeCtx({
    terminalController: { openForAgent: async (_a: unknown, request: never) => { calls.push({ request }); return terminal } },
    sandboxPolicy: { resolve: () => ({ mode: 'workspace-write', workspaceRoot: '/w' }) },
  })
  const agent = { id: 's1' }
  const r1 = await openHerdrInSidebar(ctx, agent, { workspaceId: 'w2' })
  assert.equal(r1.reused, false)
  assert.equal(r1.terminal_id, 't1')
  assert.equal(calls[0].request.policy.mode, 'workspace-write')
  assert.deepEqual(writes, ['herdr workspace focus w2 >/dev/null 2>&1; exec herdr\r'])
  const r2 = await openHerdrInSidebar(ctx, agent, {})
  assert.equal(r2.reused, true)
  assert.equal(calls.length, 1)
  await openHerdrInSidebar(ctx, agent, { reuse: false, userInitiated: true })
  assert.equal(calls[1].request.policy.mode, 'danger-full-access')
  assert.equal(await closeSidebarTerminal('s1'), true)
  assert.equal(await closeSidebarTerminal('s1'), false)
})

test('openHerdrInSidebar fails clearly without the terminal controller', async () => {
  await assert.rejects(openHerdrInSidebar(fakeCtx({}), { id: 's2' }), /sidebar terminals are unavailable/)
})

test('renderOpenSidebar', () => {
  assert.match(renderOpenSidebar({ herdr_session: 'default', terminal_id: 't', pid: 1, reused: true, command: 'exec herdr' }), /default herdr session is already open/)
  assert.match(
    renderOpenSidebar({ herdr_session: 'dsh-ab', terminal_id: 't', pid: 1, reused: false, sandbox_mode: 'read-only', command: 'exec herdr' }),
    /opened herdr session "dsh-ab" in a new sidebar terminal t \(sandbox: read-only\)/,
  )
})

test('dedicatedHerdrSession is stable and filesystem-safe', () => {
  assert.equal(dedicatedHerdrSession('session-ce8e162e-1aee-4169'), 'dsh-ce8e162e')
  assert.equal(dedicatedHerdrSession('session-ce8e162e-1aee-4169'), dedicatedHerdrSession('session-ce8e162e-1aee-4169'))
  assert.equal(dedicatedHerdrSession('!!'), 'dsh-session')
})

test('resolveSidebarTarget: new by default, shared, and explicit names', () => {
  assert.deepEqual(resolveSidebarTarget({ sessionId: 'session-12345678-x' }), { session: 'dsh-12345678', kind: 'new' })
  assert.deepEqual(resolveSidebarTarget({ sessionId: 's', mode: 'shared' }), { session: null, kind: 'shared' })
  assert.deepEqual(resolveSidebarTarget({ sessionId: 's', mode: 'shared', sharedSession: 'work' }), { session: 'work', kind: 'shared' })
  assert.deepEqual(resolveSidebarTarget({ sessionId: 's', mode: 'shared', herdrSession: 'scratch' }), { session: 'scratch', kind: 'named' })
  assert.deepEqual(resolveSidebarTarget({ sessionId: 's', herdrSession: 'default' }), { session: null, kind: 'named' })
  assert.throws(() => resolveSidebarTarget({ sessionId: 's', herdrSession: '../etc' }), /invalid herdr session name/)
})

test('herdrServerArgs passes --session for named sessions', () => {
  assert.deepEqual(herdrServerArgs(null), ['server'])
  assert.deepEqual(herdrServerArgs('dsh-1'), ['--session', 'dsh-1', 'server'])
})

test('sidebar tabs are tracked per herdr session', async () => {
  getSidebarTerminals().clear()
  let n = 0
  const ctx = fakeCtx({
    terminalController: { openForAgent: async () => ({ id: `t${++n}`, pid: n, info: { state: 'running' }, write: async () => {}, close: async () => {} }) },
    sandboxPolicy: { resolve: () => ({ mode: 'workspace-write', workspaceRoot: '/w' }) },
  })
  const a = await openHerdrInSidebar(ctx, { id: 's9' }, { session: 'dsh-1' })
  const b = await openHerdrInSidebar(ctx, { id: 's9' }, { session: null })
  const c = await openHerdrInSidebar(ctx, { id: 's9' }, { session: 'dsh-1' })
  assert.equal(a.herdr_session, 'dsh-1')
  assert.equal(b.herdr_session, 'default')
  assert.notEqual(a.terminal_id, b.terminal_id)
  assert.equal(c.reused, true)
  assert.equal(c.terminal_id, a.terminal_id)
  assert.equal(await closeSidebarTerminal('s9'), true)
  assert.equal(getSidebarTerminals().size, 0)
})

test('sessionCwd reads the DSH session project folder', async () => {
  const { sessionCwd } = await import('../../src/tools/open-sidebar.ts')
  assert.equal(sessionCwd({ id: 's', session: { header: { cwd: '/proj' } } }), '/proj')
  assert.equal(sessionCwd({ id: 's' }), undefined)
  assert.equal(sessionCwd({ id: 's', session: { header: { cwd: '' } } }), undefined)
})

test('startHerdrServer spawns in the given cwd', async () => {
  const { startHerdrServer } = await import('../../src/status.ts')
  let seen: { cwd?: string } | undefined
  let up = false
  const info = await startHerdrServer('/tmp/cwd-test.sock', {
    session: 'dsh-x',
    cwd: '/proj',
    spawnFn: (_c, _a, o) => { seen = o; up = true; return { unref() {}, on() { return undefined } } },
    probe: async () => (up ? { version: '0.9.5', protocol: 22 } : null),
  })
  assert.equal(info.running, true)
  assert.equal(seen?.cwd, '/proj')
})

test('seedProjectWorkspace creates the first workspace in the project folder only when empty', async () => {
  const { seedProjectWorkspace } = await import('../../src/tools/open-sidebar.ts')
  const created: unknown[] = []
  const mk = (n: number) => ({ herdr: { withSocket: () => ({
    snapshot: async () => ({ workspaces: Array.from({ length: n }, (_, i) => ({ workspace_id: 'w' + i })) }),
    workspaceCreate: async (req: unknown) => { created.push(req); return { workspace_id: 'w1' } },
  }) } }) as never
  assert.equal(await seedProjectWorkspace(mk(0), '/s.sock', '/home/u/proj'), true)
  assert.equal(await seedProjectWorkspace(mk(1), '/s.sock', '/home/u/proj'), false)
  assert.deepEqual(created, [{ cwd: '/home/u/proj', label: 'proj' }])
})
