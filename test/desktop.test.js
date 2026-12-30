import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtemp, rm, realpath, readdir, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { EventEmitter } from 'node:events'
import * as bundle from '../index.js'

async function findFile(root, name) {
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const full = join(root, entry.name)
    if (entry.isDirectory()) {
      const found = await findFile(full, name)
      if (found) return found
    } else if (entry.name === name) return full
  }
}

test('DSH 0.4 runtime: pure favorites plugin needs no session services, migrates disk file, persists and unloads clean',
  { skip: !process.versions.electron || !process.env.DSH_INSTALL_DIR, timeout: 20000 }, async () => {
    const requireDSH = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
    const pkg = name => requireDSH(`@deepseek-ai/dsh-${name}`)
    const { Context } = requireDSH('@deepseek-ai/cordis')
    const root = new Context()
    const cwd = await realpath(process.cwd())
    const dir = await mkdtemp(join(cwd, '.mx-check-'))
    const routes = new Map(), tools = new Map()
    const origin = { provider: 'first', model: 'test' }
    const second = { provider: 'openai-shua', model: 'gpt-6.3' }
    const high = { ...second, reasoningEffort: 'high' }
    const medium = { ...second, reasoningEffort: 'medium' }
    let online = true
    const controller = new AbortController()
    const mount = async (p, config = {}) => { const f = root.plugin(p.default ?? p, config); await f.await(); return { f } }
    async function raw(input) {
      const req = Readable.from([Buffer.from(JSON.stringify(input))])
      req.headers = { 'content-type': 'application/json', 'x-dsh-moxing': '1' }; req.method = 'POST'
      const res = Object.assign(new EventEmitter(), { writeHead(status) { this.status = status }, end(body) { this.body = JSON.parse(body) } })
      await routes.get('/dsh-moxing/v1').handler(req, res, { principal: { kind: 'owner' }, signal: controller.signal })
      return res
    }
    async function call(input) {
      const res = await raw(input)
      assert.equal(res.status, 200, JSON.stringify(res.body))
      return res.body.value
    }
    try {
      assert.deepEqual(bundle.inject, ['webServer', 'storageDomain', 'modelController', 'llm'])
      await mount(pkg('storage'))
      await mount(pkg('storage-json'), { root: join(dir, 'storage') })
      await mount(pkg('storage-domain'), { backend: 'json' })
      root.provide('agentDefaultModel', { currentSelection: () => origin, saveSelection: async () => {} })
      root.provide('llm', {
        listProviders: () => [origin, second].map(r => ({ id: r.provider, name: r.provider })),
        listModels: async p => [origin, second].filter(r => r.provider === p).map(r => ({ id: r.model, name: r.model })),
        resolveModelInfo: async () => ({ reasoning: { efforts: ['medium', 'high'].map(id => ({ id, name: id })), defaultEffort: 'medium' } }),
        isModelInCatalog: async () => online,
        resolveCallConfig: async value => value
      })
      await mount(pkg('api-settings-controller').ModelController)
      root.provide('webServer', { register(route) { routes.set(route.path, route); return () => routes.delete(route.path) } })
      root.provide('tools', { register(def) { tools.set(def.name, def); return () => tools.delete(def.name) } })
      // Deliberately never provide sessionController or agents: pure favorites must mount anyway.
      assert.equal(root.get('sessionController'), undefined)
      assert.equal(root.get('agents'), undefined)

      const first = await mount(bundle)
      assert.ok(tools.has('model_preferences'))
      await call({ action: 'state' })
      await call({ action: 'favorite', operation: 'add', revision: 0, ...high })
      await first.f.dispose()

      // Inject legacy disk content with rules/recent/mode/fixed alongside real favorites.
      const file = await findFile(dir, 'local_model_preferences.json')
      assert.ok(file)
      const rawDisk = JSON.parse(await (await import('node:fs/promises')).readFile(file, 'utf8'))
      await writeFile(file, JSON.stringify({
        ...rawDisk,
        global: { mode: 'fixed', fixed: origin, rules: [high], recent: [high], favorites: [medium, high], revision: 7 }
      }))

      const mounted = await mount(bundle)
      const loaded = await call({ action: 'favorites' })
      assert.deepEqual(loaded, { revision: 7, favorites: [medium, high] })

      online = false
      assert.equal((await raw({ action: 'favorite', operation: 'add', revision: 7, ...high })).body.error, 'unavailable')
      assert.deepEqual((await call({ action: 'favorite', operation: 'down', revision: 7, ...medium })).favorites, [high, medium])
      assert.deepEqual((await call({ action: 'favorite', operation: 'remove', revision: 8, ...high })).favorites, [medium])

      for (const action of ['rule', 'default', 'sessions', 'batch', 'favorite-intent']) {
        const res = await raw({ action, revision: 9 })
        assert.equal(res.status, 400)
        assert.deepEqual(res.body, { error: 'invalid' })
      }

      await mounted.f.dispose()
      assert.equal(routes.size, 0)

      await mount(bundle)
      const afterReload = await call({ action: 'favorites' })
      assert.deepEqual(afterReload, { revision: 9, favorites: [medium] })
      const savedOnDisk = JSON.parse(await (await import('node:fs/promises')).readFile(file, 'utf8')).global
      assert.deepEqual(savedOnDisk, { favorites: [medium], revision: 9 })
    } finally {
      await root.fiber.dispose()
      const actual = await realpath(dir)
      assert.equal(dirname(actual), cwd)
      assert.match(basename(actual), /^\.mx-check-[a-zA-Z0-9]+$/)
      await rm(actual, { recursive: true, force: true })
    }
  })
