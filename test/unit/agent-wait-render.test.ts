import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renderWaitResult } from '../../src/tools/agent-wait.ts'

// 回归：后台分支曾返回 undefined → DSH 报 "output.render returned non-lossless JSON"
test('renderWaitResult renders every result kind as a string', () => {
  assert.equal(renderWaitResult({ kind: 'background', jobId: 'herdr-1' }), 'started background job herdr-1')
  assert.match(renderWaitResult({ kind: 'completed', status: 'idle', waited_ms: 3, agent: 'a' }), /reached idle/)
  assert.match(renderWaitResult({ kind: 'timeout', waited_ms: 5 }), /timed out/)
  assert.match(renderWaitResult({ kind: 'not_found', target: 'x' }), /not found: x/)
})
