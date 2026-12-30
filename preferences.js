const sameRoute = (a, b) => !!a && !!b && a.provider === b.provider && a.model === b.model
const same = (a, b) => a === b || (sameRoute(a, b) && a.reasoningEffort === b.reasoningEffort)
const text = value => typeof value === 'string' && value.trim() !== '' && value.length <= 1024

export function route(value) {
  if (!text(value?.provider) || !text(value?.model) ||
      (value.reasoningEffort !== undefined && !text(value.reasoningEffort))) throw Error('invalid')
  const { provider, model, reasoningEffort } = value
  return reasoningEffort === undefined ? { provider, model } : { provider, model, reasoningEffort }
}

export const initial = () => ({ favorites: [], revision: 0 })

export function parsePreferences(value) {
  if (!value || !Number.isSafeInteger(value.revision)) throw Error('invalid')
  const favorites = value.favorites === undefined ? [] : value.favorites
  if (!Array.isArray(favorites)) throw Error('invalid')
  // Legacy rules, recent, mode and fixed fields are ignored, not persisted back.
  return { favorites: favorites.map(route), revision: value.revision }
}

async function checked(ctx, target, signal) {
  const selected = route(target)
  const { provider, model, reasoningEffort } = selected
  if (!await ctx.llm.isModelInCatalog(provider, model)) throw Error('unavailable')
  const info = await ctx.llm.resolveModelInfo(provider, model, signal)
  const levels = info.reasoning?.efforts ?? []
  if (reasoningEffort !== undefined ? !levels.some(level => level.id === reasoningEffort)
    : levels.length > 0) throw Error('effort')
  await ctx.llm.resolveCallConfig(selected, signal)
  signal?.throwIfAborted()
  return selected
}

function editFavorites(before, operation, selection) {
  const rows = [...before.favorites]
  const index = rows.findIndex(row => same(row, selection))
  if (operation === 'add') {
    if (index !== -1) return before
    rows.push(selection)
  } else if (index === -1) {
    throw Error('conflict')
  } else if (operation === 'remove') {
    rows.splice(index, 1)
  } else if (operation === 'up' || operation === 'down') {
    const other = index + (operation === 'up' ? -1 : 1)
    if (!rows[other]) throw Error('invalid')
    rows[index] = rows[other]
    rows[other] = selection
  } else throw Error('invalid')
  return { ...before, favorites: rows }
}

export function preferences(ctx, storage) {
  let pending = Promise.resolve()
  const prefs = () => storage.get()
  function update(change) {
    const task = pending.then(async () => {
      const before = prefs()
      const next = change(before)
      if (next === before) return before
      const saved = parsePreferences({ ...next, revision: before.revision + 1 })
      await storage.set(saved)
      return saved
    })
    pending = task.catch(() => {})
    return task
  }

  async function state() {
    const catalog = await ctx.modelController.catalog()
    const value = prefs()
    const models = catalog.groups.flatMap(group => group.models.map(item => ({
      provider: group.id, model: item.id, source: group.name, name: item.name,
      defaultEffort: item.reasoning?.defaultEffort,
      levels: (item.reasoning?.efforts ?? []).map(({ id, name }) => ({ id, name }))
    })))
    return { revision: value.revision, favorites: value.favorites.map(route),
      models, failed: catalog.failures.map(f => f.id) }
  }

  function favorites(value = prefs()) {
    return { revision: value.revision, favorites: value.favorites.map(route) }
  }

  async function favorite(input, signal) {
    // Offline routes must still be removable and reorderable.
    const target = input.operation === 'add' ? await checked(ctx, input, signal) : route(input)
    const result = await update(before => {
      signal.throwIfAborted()
      if (input.revision !== before.revision) throw Error('conflict')
      return editFavorites(before, input.operation, target)
    })
    return favorites(result)
  }

  return { state, favorites, favorite }
}
