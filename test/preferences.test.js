import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { EventEmitter } from 'node:events'
import { endpoint, service, tool } from '../index.js'
import { initial, parsePreferences, route } from '../preferences.js'

const a = { provider: 'openai-shua', model: 'gpt-6.3' }
const b = { provider: 'backup', model: a.model }
const high = { ...a, reasoningEffort: 'high' }
const medium = { ...a, reasoningEffort: 'medium' }
const levels = (...efforts) => ({ efforts: efforts.map(id => ({ id, name: id.toUpperCase() })) })
const signal = new AbortController().signal

// No sessionController, agents, sessionData or agentDefaultModel on ctx:
// the favorites-only plugin must never touch session or model switching services.
function fixture(state = initial()) {
  const disposers = []
  let saved = state
  const storage = { get: () => saved, set: async next => { saved = structuredClone(next) } }
  const ctx = {
    effect(make) { const d = make(); if (typeof d === 'function') disposers.unshift(d); return d },
    logger: { warn() {} },
    get: () => undefined,
    modelController: {
      async catalog() {
        return {
          groups: [a, b].map(m => ({ id: m.provider, name: m.provider,
            models: [{ id: m.model, name: m.model, reasoning: levels('medium', 'high') },
              { id: 'plain', name: 'Plain' }] })),
          failures: []
        }
      }
    },
    llm: {
      isModelInCatalog: async (p, m) => [a.provider, b.provider].includes(p) && (m === a.model || m === 'plain'),
      resolveModelInfo: async (p, m) => ({ reasoning: m === 'plain' ? undefined : levels('medium', 'high') }),
      resolveCallConfig: async value => value
    }
  }
  const api = service(ctx, storage)
  const run = input => api.run(input, signal)
  return { ctx, storage, run, api, dispose: async () => { for (const dispose of disposers) await dispose() } }
}

test('legacy preference file migrates to favorites-only state and rejects malformed values', () => {
  const legacy = { mode: 'fixed', fixed: high, rules: [medium], recent: [high], favorites: [medium], revision: 15 }
  assert.deepEqual(parsePreferences(legacy), { favorites: [medium], revision: 15 })
  assert.deepEqual(parsePreferences({ revision: 2 }), { favorites: [], revision: 2 })
  assert.throws(() => parsePreferences({ favorites: [], revision: '1' }), /invalid/)
  assert.throws(() => parsePreferences({ ...initial(), favorites: {} }), /invalid/)
  assert.throws(() => parsePreferences({ ...initial(), favorites: [{ provider: 'x' }] }), /invalid/)
})

test('favorites validate route and effort on add, distinguish same model across providers and efforts', async () => {
  const f = fixture()
  const edit = (revision, operation, row) => f.run({ action: 'favorite', revision, operation, ...row })
  await edit(0, 'add', high)
  await edit(1, 'add', medium)
  await edit(2, 'add', { ...b, reasoningEffort: 'high' })
  await edit(3, 'add', { provider: b.provider, model: 'plain' })
  assert.equal((await edit(4, 'add', { provider: b.provider, model: 'plain' })).revision, 4)
  assert.equal((await f.run({ action: 'state' })).favorites.length, 4)

  await assert.rejects(edit(4, 'add', a), /effort/)
  await assert.rejects(edit(4, 'add', { ...a, reasoningEffort: 'default' }), /effort/)
  await assert.rejects(edit(4, 'add', { ...a, reasoningEffort: 'low' }), /effort/)
  await assert.rejects(edit(4, 'add', { provider: b.provider, model: 'plain', reasoningEffort: 'high' }), /effort/)
  await assert.rejects(edit(4, 'add', { provider: 'gone', model: 'x' }), /unavailable/)
})

test('favorites persist order and stale revisions or invalid moves are rejected', async () => {
  const f = fixture(parsePreferences({ rules: [high], revision: 7, favorites: [high] }))
  const edit = (revision, operation, row) => f.run({ action: 'favorite', revision, operation, ...row })
  await edit(7, 'add', medium)
  assert.deepEqual((await edit(8, 'up', medium)).favorites, [medium, high])
  await assert.rejects(edit(9, 'down', high), /invalid/)
  await assert.rejects(edit(8, 'remove', high), /conflict/)
  assert.deepEqual(f.storage.get(), { favorites: [medium, high], revision: 9 })
})

test('offline favorites can be removed and reordered without catalog validation', async () => {
  const f = fixture({ favorites: [medium, high], revision: 3 })
  f.ctx.llm.isModelInCatalog = async () => false
  assert.deepEqual((await f.run({ action: 'favorite', operation: 'down', revision: 3, ...medium })).favorites, [high, medium])
  assert.deepEqual((await f.run({ action: 'favorite', operation: 'remove', revision: 4, ...high })).favorites, [medium])
  assert.deepEqual(f.storage.get(), { favorites: [medium], revision: 5 })
})

test('removed rule/batch/default/intent actions are rejected without touching storage', async () => {
  const f = fixture({ favorites: [medium], revision: 5 })
  for (const action of ['rule', 'default', 'sessions', 'batch', 'favorite-intent', 'unknown']) {
    await assert.rejects(f.run({ action, revision: 5, ...high }), /invalid/)
  }
  assert.deepEqual(f.storage.get(), { favorites: [medium], revision: 5 })
  assert.deepEqual(route(medium), medium)
})

test('owner-only endpoint, agent authorization and identical tool/UI writes', async () => {
  const f = fixture(), g = fixture()
  const call = async (input, principal = 'owner', header = '1') => {
    const req = Readable.from([Buffer.from(JSON.stringify(input))]); req.method = 'POST'
    req.headers = { 'x-dsh-moxing': header, 'content-type': 'application/json' }
    const res = Object.assign(new EventEmitter(), { writeHead(n) { this.status = n }, end(raw) { this.body = JSON.parse(raw) } })
    await endpoint(f.api.run, signal)(req, res, { principal: { kind: principal }, signal })
    return res
  }
  const add = { action: 'favorite', operation: 'add', revision: 0, ...high }
  assert.equal((await call(add, 'guest')).status, 403)
  assert.equal((await call(add, 'owner', '0')).status, 400)
  assert.equal((await call({ action: 'rule', revision: 0, ...high })).status, 400)

  const t = tool(g.ctx, g.api.run, signal)
  assert.deepEqual(t.parameters.properties.action.enum, ['state', 'favorites', 'favorite'])
  const exec = { agent: { session: { header: {} } }, signal }
  const runTool = async input => JSON.parse(await t.execute(input, exec))
  assert.deepEqual(await runTool({ action: 'favorites' }), { revision: 0, favorites: [] })
  const st = await runTool({ action: 'state' })
  assert.equal(st.total, 4)
  assert.deepEqual(await runTool(add), { error: 'denied' })
  assert.deepEqual(g.storage.get(), initial())

  g.ctx.get = () => ({ request: async () => 'allowed-once' })
  assert.deepEqual((await call(add)).body.value, await runTool(add))
  assert.deepEqual(f.storage.get(), g.storage.get())
  assert.deepEqual((await call({ action: 'favorites' })).body.value, await runTool({ action: 'favorites' }))

  const sub = await t.execute({ action: 'favorites' },
    { agent: { session: { header: { origin: 'subagent' } } }, signal })
  assert.deepEqual(JSON.parse(sub), { error: 'denied' })
})
