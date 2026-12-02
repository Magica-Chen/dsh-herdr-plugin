import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boundPaneFor, getRoutes, herdrFor, setRoute, setRouteResolver } from '../../src/herdr-routing.ts'
import { getBindingRegistry } from '../../src/binding-registry.ts'
import { pickRoutedPane } from '../../src/tools/agent-start.ts'
import { SocketHerdrClient } from '../../src/client/socket.ts'

test('herdrFor: no resolver uses recorded routes; shared routes use the shared client', async () => {
  getRoutes().clear()
  setRouteResolver(null)
  const shared = { withSocket: (p: string) => ({ tag: p }) }
  const ctx = { herdr: shared } as never
  assert.equal(await herdrFor(ctx, 's1'), shared)
  setRoute('s1', { session: 'dsh-s1', socketPath: '/tmp/dsh-s1.sock' })
  assert.deepEqual(await herdrFor(ctx, 's1'), { tag: '/tmp/dsh-s1.sock' })
  assert.equal(await herdrFor(ctx, undefined), shared)
  setRoute('s1', { session: null, socketPath: '/d.sock', shared: true })
  assert.equal(await herdrFor(ctx, 's1'), shared)
  setRoute('s1', null)
})

test('herdrFor: resolver decides (dedicated by default) and errors propagate', async () => {
  getRoutes().clear()
  const shared = { withSocket: (p: string) => ({ tag: p }) }
  const ctx = { herdr: shared } as never
  const seen: string[] = []
  setRouteResolver(async id => { seen.push(id); return { session: 'dsh-' + id, socketPath: '/' + id + '.sock' } })
  assert.deepEqual(await herdrFor(ctx, 'a'), { tag: '/a.sock' })
  setRouteResolver(async () => { throw new Error('no dedicated session') })
  await assert.rejects(herdrFor(ctx, 'b'), /no dedicated session/)
  setRouteResolver(async () => null)
  assert.equal(await herdrFor(ctx, 'c'), shared)
  assert.deepEqual(seen, ['a'])
  setRouteResolver(null)
})

test('boundPaneFor hides the shared-session binding while routed elsewhere', () => {
  getRoutes().clear()
  getBindingRegistry().set('s3', { pane_id: 'w1:p1', created: true, workspace_id: 'w1' })
  assert.equal(boundPaneFor('s3')?.pane_id, 'w1:p1')
  setRoute('s3', { session: 'dsh-s3', socketPath: '/x' })
  assert.equal(boundPaneFor('s3'), undefined)
  setRoute('s3', null)
  getBindingRegistry().delete('s3')
})

test('SocketHerdrClient.withSocket overrides only the socket path', () => {
  const base = Object.create(SocketHerdrClient.prototype, {
    options: { value: { socketPath: '/a.sock', timeoutMs: 1000 } },
  }) as SocketHerdrClient
  const same = base.withSocket('/a.sock')
  assert.equal(same, base)
  const other = base.withSocket('/b.sock') as unknown as { options: { socketPath: string; timeoutMs: number } }
  assert.deepEqual(other.options, { socketPath: '/b.sock', timeoutMs: 1000 })
  assert.equal((base as unknown as { options: { socketPath: string } }).options.socketPath, '/a.sock')
  assert.ok(other instanceof SocketHerdrClient)
})

test('pickRoutedPane reuses an empty focused pane and splits next to an occupied one', async () => {
  const splits: string[] = []
  const fake = (agents: Array<{ pane_id: string; agent?: string | null }>) => ({
    snapshot: async () => ({ focused_pane_id: 'w1:p1', panes: [{ pane_id: 'w1:p1' }], agents }),
    paneSplit: async (req: { pane_id: string }) => { splits.push(req.pane_id); return { pane_id: 'w1:p2' } },
  }) as never
  assert.equal(await pickRoutedPane(fake([])), 'w1:p1')
  assert.equal(await pickRoutedPane(fake([{ pane_id: 'w1:p1', agent: null }])), 'w1:p1')
  assert.equal(await pickRoutedPane(fake([{ pane_id: 'w1:p1', agent: 'codex' }])), 'w1:p2')
  assert.deepEqual(splits, ['w1:p1'])
})
