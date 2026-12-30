import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName.toUpperCase()
    this.ownerDocument = ownerDocument
    this.attributes = {}
    this.childNodes = []
    this.parentNode = null
    this.listeners = {}
    this.clicks = 0
    this.className = ''
  }
  get children() { return this.childNodes }
  get firstChild() { return this.childNodes[0] || null }
  get isConnected() {
    let cur = this
    while (cur) {
      if (cur === this.ownerDocument) return true
      cur = cur.parentNode
    }
    return false
  }
  setAttribute(key, value) { this.attributes[key] = String(value) }
  getAttribute(key) { return Object.hasOwn(this.attributes, key) ? this.attributes[key] : null }
  insertBefore(node, ref) {
    if (node.parentNode) node.parentNode.removeChild(node)
    const index = ref ? this.childNodes.indexOf(ref) : -1
    if (index < 0) this.childNodes.push(node)
    else this.childNodes.splice(index, 0, node)
    node.parentNode = this
    return node
  }
  appendChild(node) { return this.insertBefore(node, null) }
  removeChild(node) {
    const index = this.childNodes.indexOf(node)
    if (index >= 0) this.childNodes.splice(index, 1)
    node.parentNode = null
    return node
  }
  matches(selector) {
    const m = selector.match(/^([a-zA-Z0-9]+)?\[([a-zA-Z-]+)(?:="([^"]*)")?\]$/)
    if (!m) throw Error(`Unsupported selector in test: ${selector}`)
    if (m[1] && this.tagName !== m[1].toUpperCase()) return false
    const value = this.getAttribute(m[2])
    if (value === null) return false
    return m[3] === undefined || value === m[3]
  }
  querySelectorAll(selector) {
    const out = []
    for (const child of this.childNodes) {
      if (child instanceof FakeElement) {
        if (child.matches(selector)) out.push(child)
        out.push(...child.querySelectorAll(selector))
      }
    }
    return out
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null }
  dispatchEvent(event) { for (const fn of this.listeners[event.type] || []) fn(event); return true }
  click() { this.clicks += 1 }
}

function createFakeDocument() {
  const doc = new FakeElement('#document', null)
  doc.ownerDocument = doc
  doc.observers = []
  doc.documentElement = new FakeElement('html', doc)
  doc.body = new FakeElement('body', doc)
  doc.appendChild(doc.documentElement)
  doc.documentElement.appendChild(doc.body)
  doc.createElement = tag => new FakeElement(tag, doc)
  return doc
}

let activeHooks = null
function createRunner() {
  const states = [], refs = [], effects = [], cleanups = []
  let cursor = 0, effectIndex = 0, pending = []
  const hooks = {
    useState(init) {
      const i = cursor++
      if (!(i in states)) states[i] = typeof init === 'function' ? init() : init
      return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next }]
    },
    useRef(init) {
      const i = cursor++
      if (!(i in refs)) refs[i] = { current: init }
      return refs[i]
    },
    useEffect(cb, deps) { pending.push({ i: effectIndex++, cb, deps }) },
    useSyncExternalStore(subscribe, get) { return get() }
  }
  return {
    render(fn, props) {
      cursor = 0; effectIndex = 0; pending = []
      const prev = activeHooks
      activeHooks = hooks
      try { return fn(props) } finally { activeHooks = prev }
    },
    flush() {
      for (const item of pending.splice(0)) {
        const prevDeps = effects[item.i]
        if (prevDeps && prevDeps.deps && item.deps && prevDeps.deps.length === item.deps.length &&
            item.deps.every((v, k) => Object.is(v, prevDeps.deps[k]))) continue
        if (cleanups[item.i]) cleanups[item.i]()
        const cleanup = item.cb()
        effects[item.i] = { deps: item.deps }
        cleanups[item.i] = typeof cleanup === 'function' ? cleanup : undefined
      }
    },
    unmount() { for (const c of cleanups) if (c) c() }
  }
}

const ReactStub = {
  Fragment: Symbol('Fragment'),
  createElement: (type, props, ...children) => ({
    type,
    props: { ...(props || {}), children: children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false) }
  }),
  useState: (...args) => activeHooks.useState(...args),
  useRef: (...args) => activeHooks.useRef(...args),
  useEffect: (...args) => activeHooks.useEffect(...args),
  useSyncExternalStore: (...args) => activeHooks.useSyncExternalStore(...args)
}

function findAll(node, pred) {
  if (!node || typeof node !== 'object') return []
  const kids = node.props?.children || []
  return [...(pred(node) ? [node] : []), ...kids.flatMap(child => findAll(child, pred))]
}
const textOf = node => {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node !== 'object') return String(node)
  return (node.props?.children || []).map(textOf).join('')
}
const tick = () => new Promise(resolve => setTimeout(resolve, 10))

function loadClient({ snapshot, favorites, choose }) {
  const doc = createFakeDocument()
  let registration
  class Observer {
    constructor(cb) { this.cb = cb; this.disconnected = false; doc.observers.push(this) }
    observe(target, options) { this.options = options }
    disconnect() { this.disconnected = true }
  }
  const sandbox = {
    window: { __ModuleLoader__: { load: reg => { registration = reg } } },
    document: doc,
    MutationObserver: Observer,
    AbortController, Promise, JSON, Object, Array, Symbol, setTimeout, clearTimeout,
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ value: structuredClone(favorites) }) })
  }
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })
  const selectCalls = []
  const directory = {
    store: { subscribe: () => () => {}, getSnapshot: () => snapshot },
    select: async row => { selectCalls.push(row); return choose ? choose(row) : { ok: true, value: undefined } }
  }
  const requireStub = spec => spec === 'react' ? ReactStub : spec === 'react-dom'
    ? { createPortal: (node, container) => ({ __portal: true, node, container }) }
    : (() => { throw Error(`Unexpected module ${spec}`) })()
  const exported = registration.factory(requireStub)
  const pkgName = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).name
  assert.equal(registration.id, pkgName, 'client module registration id must match package.json name')
  const zh = {}
  const registrations = new Map()
  const fakeSlots = {
    inject(slot, fn) { fn() },
    register(opts, component) { registrations.set(opts.name, { opts, component }) }
  }
  const scope = { slots: fakeSlots, modelDirectories: { directoryFor: () => directory } }
  const ctx = {
    effect(fn) { const d = fn(); return d },
    locale: {
      register(ns, dicts) { Object.assign(zh, dicts.zh) },
      bind() { return key => zh[key] ?? key }
    },
    slots: fakeSlots,
    inject(deps, fn) { fn(scope) }
  }
  exported.apply(ctx)
  const t = ctx.locale.bind()
  const flushObservers = () => { for (const o of [...doc.observers]) if (!o.disconnected) o.cb([]) }
  return { doc, exported, registrations, t, directory, selectCalls, flushObservers, favoriteComponent: registrations.get('conversation.input.model.options').component }
}

const catalogGroups = [
  { id: 'p1', name: 'Provider One', models: [{ id: 'm1', name: 'Model One', reasoning: { defaultEffort: 'high', efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] } }] }
]
const favRow = { provider: 'p1', model: 'm1', reasoningEffort: 'high' }

test('client registers root favorites outlet and session dock bridge using native directory.select', async () => {
  const c = loadClient({ snapshot: { current: null, groups: catalogGroups, status: 'ready' }, favorites: { revision: 1, favorites: [favRow] } })
  assert.deepEqual([...c.exported.inject], ['slots', 'locale'])
  assert.equal(c.registrations.get('conversation.input.model.options').opts.id, 'moxing-favorites')
  assert.equal(c.registrations.get('conversation.input.dock').opts.id, 'moxing-model-list-bridge')
  const reg = c.registrations.get('conversation.input.dock')
  const injected = reg.opts.inject('session-123')
  assert.equal(injected.sessionId, 'session-123')
  assert.equal(injected.directory, c.directory.store)
  const result = await injected.chooseFavorite(favRow)
  assert.equal(result.ok, true)
  assert.deepEqual(c.selectCalls, [favRow])
})

test('Bridge portals into model list top only, avoids root/detail panes and duplicates, and cleans up', () => {
  const snapshot = { current: null, groups: catalogGroups, status: 'ready' }
  const c = loadClient({ snapshot, favorites: { revision: 1, favorites: [favRow] } })
  const reg = c.registrations.get('conversation.input.dock')
  const props = { t: c.t, ...reg.opts.inject('session-123') }
  const runner = createRunner()

  // 1. No menu open -> nothing rendered.
  assert.equal(runner.render(reg.component, props), null)
  runner.flush()
  assert.equal(c.doc.body.childNodes.length, 0)

  // 2. Root menu (role=menu) -> bridge stays out of the way of the native slot.
  const menu = c.doc.createElement('div')
  menu.setAttribute('data-model-menu', '')
  menu.setAttribute('role', 'menu')
  menu.setAttribute('id', 'mx-menu-1')
  menu.appendChild(c.doc.createElement('button'))
  c.doc.body.appendChild(menu)
  c.flushObservers()
  assert.equal(runner.render(reg.component, props), null)
  assert.equal(menu.childNodes.length, 1)

  // 3. Model list pane (role=group with direct role=menu child) -> inserted at top.
  menu.setAttribute('role', 'group')
  const list = c.doc.createElement('div')
  list.setAttribute('role', 'menu')
  menu.appendChild(list)
  const search = c.doc.createElement('div')
  search.className = 'searchRow'
  menu.insertBefore(search, list)
  c.flushObservers()
  const portal1 = runner.render(reg.component, props)
  assert.equal(portal1.__portal, true)
  assert.equal(portal1.container.className, 'mxf-bridge')
  assert.equal(menu.firstChild, portal1.container)
  assert.equal(menu.childNodes.indexOf(search), 2)

  // 4. Repeated mutations do not duplicate or recreate the container.
  menu.appendChild(c.doc.createElement('div'))
  c.flushObservers()
  runner.flush()
  const portal2 = runner.render(reg.component, props)
  assert.equal(portal2.container, portal1.container)
  assert.equal(menu.firstChild, portal1.container)
  assert.equal(menu.childNodes.filter(n => n.className === 'mxf-bridge').length, 1)

  // 5. Plugin detail pane (role=group without role=menu child) -> removed.
  menu.removeChild(list)
  c.flushObservers()
  assert.equal(runner.render(reg.component, props), null)
  assert.equal(portal1.container.parentNode, null)

  // 6. Back to model list -> dismiss closes matching trigger only while menu is connected.
  menu.appendChild(list)
  c.flushObservers()
  runner.flush()
  const portal3 = runner.render(reg.component, props)
  const trigger = c.doc.createElement('button')
  trigger.setAttribute('aria-controls', 'mx-menu-1')
  c.doc.body.appendChild(trigger)
  portal3.node.props.dismiss()
  assert.equal(trigger.clicks, 1)
  c.doc.body.removeChild(menu) // already closed -> must not click trigger again and reopen it
  portal3.node.props.dismiss()
  assert.equal(trigger.clicks, 1)
  c.flushObservers()
  assert.equal(runner.render(reg.component, props), null)
  runner.unmount()
  assert.equal(c.doc.observers.every(o => o.disconnected), true)
})

test('FavoriteMenu in unselected-model mode lists favorites, hides save-current and shows inline errors when bridge-mounted', async () => {
  const c = loadClient({ snapshot: { current: null, groups: catalogGroups, status: 'ready' }, favorites: { revision: 1, favorites: [favRow] } })
  // Bridge mode: no reportFailure prop, chooseFavorite fails -> inline alert.
  const props = {
    t: c.t, sessionId: 's1', directory: c.directory.store,
    chooseFavorite: async () => ({ ok: false, error: { code: 'session/writer-held', message: 'held' } }),
    dismiss() {}
  }
  const runner = createRunner()
  assert.equal(runner.render(c.favoriteComponent, props), null)
  runner.flush()
  await tick()
  let tree = runner.render(c.favoriteComponent, props)
  assert.ok(tree)
  const rows = findAll(tree, n => n.type === 'button' && n.props.role === 'menuitemradio')
  assert.equal(rows.length, 1)
  const headButtons = findAll(tree, n => n.type === 'button' && n.props.role === 'menuitem')
  assert.equal(headButtons.length, 0, 'save-current button hidden when no model selected')

  // Select favorite that fails -> inline error shown, dismiss not called.
  await rows[0].props.onClick()
  await tick()
  tree = runner.render(c.favoriteComponent, props)
  const alerts = findAll(tree, n => n.props.role === 'alert')
  assert.equal(alerts.length, 1)
  assert.equal(textOf(alerts[0]), c.t('sessionInUse'))

  // Native slot mode: reportFailure prop receives failures, no inline alert.
  const reported = []
  const nativeProps = { ...props, reportFailure: m => reported.push(m) }
  const nativeRunner = createRunner()
  nativeRunner.render(c.favoriteComponent, nativeProps)
  nativeRunner.flush()
  await tick()
  const nativeTree1 = nativeRunner.render(c.favoriteComponent, nativeProps)
  await findAll(nativeTree1, n => n.type === 'button' && n.props.role === 'menuitemradio')[0].props.onClick()
  await tick()
  const nativeTree2 = nativeRunner.render(c.favoriteComponent, nativeProps)
  assert.deepEqual(reported, [c.t('sessionInUse')])
  assert.equal(findAll(nativeTree2, n => n.props.role === 'alert').length, 0)

  // No favorites + no selected model -> renders nothing.
  const emptyC = loadClient({ snapshot: { current: null, groups: catalogGroups, status: 'ready' }, favorites: { revision: 2, favorites: [] } })
  const emptyRunner = createRunner()
  emptyRunner.render(emptyC.favoriteComponent, props)
  emptyRunner.flush()
  await tick()
  assert.equal(emptyRunner.render(emptyC.favoriteComponent, props), null)

  // Selected model -> save-current button appears again even with zero favorites.
  const selectedSnapshot = { current: favRow, groups: catalogGroups, status: 'ready' }
  const selC = loadClient({ snapshot: selectedSnapshot, favorites: { revision: 3, favorites: [] } })
  const selRunner = createRunner()
  const selProps = { ...props, directory: { subscribe: () => () => {}, getSnapshot: () => selectedSnapshot } }
  selRunner.render(selC.favoriteComponent, selProps)
  selRunner.flush()
  await tick()
  const selTree = selRunner.render(selC.favoriteComponent, selProps)
  assert.equal(findAll(selTree, n => n.type === 'button' && n.props.role === 'menuitem').length, 1)
  assert.equal(textOf(findAll(selTree, n => n.type === 'button' && n.props.role === 'menuitem')[0]), c.t('saveCurrent'))
})
