import { initial, parsePreferences, preferences } from './preferences.js'

export const inject = ['webServer', 'storageDomain', 'modelController', 'llm']

export function service(ctx, storage) {
  const prefs = preferences(ctx, storage)
  async function run(input, signal) {
    signal.throwIfAborted()
    switch (input?.action) {
      case 'state': return prefs.state()
      case 'favorites': return prefs.favorites()
      case 'favorite': return prefs.favorite(input, signal)
      default: throw Error('invalid')
    }
  }
  return { run }
}

const errors = new Set(['unavailable', 'effort', 'conflict', 'invalid', 'denied'])
const code = error => errors.has(error?.message) ? error.message : 'failed'

export function endpoint(run, lifetime) {
  return async (req, res, peer) => {
    const send = (status, body) => {
      if (res.destroyed) return
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(body))
    }
    if (peer?.principal?.kind !== 'owner') return send(403, { error: 'denied' })
    if (req.method !== 'POST' || req.headers['x-dsh-moxing'] !== '1' ||
        req.headers['content-type']?.split(';')[0] !== 'application/json') return send(400, { error: 'invalid' })
    const controller = new AbortController()
    res.once('close', () => controller.abort())
    const signal = AbortSignal.any([controller.signal, lifetime, peer.signal])
    try {
      let size = 0
      const chunks = []
      for await (const chunk of req) {
        size += chunk.length
        if (size > 65536) return send(413, { error: 'invalid' })
        chunks.push(chunk)
      }
      let input
      try { input = JSON.parse(Buffer.concat(chunks).toString()) } catch { throw Error('invalid') }
      const value = await run(input, signal)
      send(200, { value })
    } catch (error) { send(400, { error: code(error) }) }
  }
}

export function tool(ctx, run, lifetime) {
  const name = 'model_preferences'
  return {
    name, host: 'independent',
    description: 'Inspect favorite provider/model/effort combinations, or add, reorder and remove them on explicit user request. Write operations require approval.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['action'], properties: {
        action: { type: 'string', enum: ['state', 'favorites', 'favorite'] },
        operation: { type: 'string', enum: ['add', 'remove', 'up', 'down'], description: 'For favorite: change the exact provider/model/effort combination.' },
        revision: { type: 'integer', description: 'From state or favorites; required for favorite.' },
        provider: { type: 'string' }, model: { type: 'string' },
        reasoningEffort: { type: 'string', description: 'Exact effort ID. Omit for models without effort levels.' },
        offset: { type: 'integer', description: 'Start of a 30-row models page for state.' }
      }
    },
    output: { schema: { type: 'string' }, render: (_, value) => [{ type: 'text', text: value }] },
    async execute(input, exec) {
      const signal = AbortSignal.any([lifetime, exec.signal])
      try {
        const agent = exec.agent
        if (!agent || agent.session.header.origin === 'subagent') throw Error('denied')
        if (input.action !== 'state' && input.action !== 'favorites') {
          const approval = ctx.get('approval')
          const args = JSON.stringify(input)
          if (!approval || args.length > 8192 || await approval.request({ agent, signal, toolName: name,
            callId: exec.callId, reason: `Model favorites: ${args}` }) !== 'allowed-once') throw Error('denied')
        }
        const value = await run(input, signal)
        if (input.action === 'state') {
          const { models, ...state } = value
          const offset = Number.isSafeInteger(input.offset) && input.offset > 0 ? input.offset : 0
          return JSON.stringify({ ...state, items: models.slice(offset, offset + 30), total: models.length })
        }
        return JSON.stringify(value)
      } catch (error) { return JSON.stringify({ error: code(error) }) }
    }
  }
}

export async function apply(ctx) {
  const domain = await ctx.storageDomain.open({ name: 'local_model_preferences', version: 1, tables: {},
    global: { initial: initial(), schema: { parse: parsePreferences } } })
  const lifetime = new AbortController()
  const tasks = new Set()
  ctx.effect(() => async () => {
    lifetime.abort()
    await Promise.allSettled([...tasks])
    await domain.close()
  })
  const api = service(ctx, domain.global)
  function run(input, signal) {
    const task = api.run(input, signal)
    tasks.add(task)
    return task.finally(() => tasks.delete(task))
  }
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: '/dsh-moxing/v1', auth: 'required',
    handler: endpoint(run, lifetime.signal) }))
  ctx.inject(['tools'], scope => { scope.tools.register(tool(scope, run, lifetime.signal)) })
}
