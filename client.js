window.__ModuleLoader__.load({
  id: 'dsh-model-favorites',
  factory(require) {
    const React = require('react')
    const { createElement: h, useEffect, useState, useRef } = React
    const { createPortal } = require('react-dom')
    const ns = 'dsh-moxing'
    const copy = {
      title: ['模型收藏', 'Model favorites'], favorites: ['收藏', 'Favorites'],
      addFavorite: ['添加收藏', 'Add favorite'],
      saveCurrent: ['收藏当前组合', 'Favorite current'], removeCurrent: ['取消当前收藏', 'Unfavorite current'],
      chooseLevel: ['先选择思考强度再收藏', 'Choose an effort to favorite'],
      already: ['已收藏', 'Favorited'], remove: ['取消收藏', 'Remove favorite'],
      up: ['上移', 'Move up'], down: ['下移', 'Move down'],
      favoriteHint: ['收藏会排在输入框模型菜单顶部。可以为同一模型收藏多个强度，点击任一组合即可同时切换模型和强度。', 'Favorites appear at the top of the composer model menu. Save multiple efforts for one model and switch both in one click.'],
      noFavorites: ['还没有收藏。可在这里添加，或打开输入框的模型菜单，点击「收藏当前组合」。', 'No favorites yet. Add one here or choose “Favorite current” in the composer model menu.'],
      unavailableFavorite: ['暂不可用，已从快捷列表隐藏', 'Unavailable · hidden from shortcuts'],
      savedFavorites: ['已更新收藏', 'Favorites updated'],
      manageHint: ['在「设置 → 模型收藏」调整顺序', 'Reorder in Settings → Model favorites'],
      refresh: ['刷新', 'Refresh'],
      loading: ['正在加载…', 'Loading…'], saving: ['正在保存…', 'Saving…'], retry: ['重试', 'Retry'],
      provider: ['来源', 'Provider'], model: ['模型', 'Model'],
      effort: ['思考强度', 'Reasoning effort'], none: ['不支持分档', 'No effort levels'],
      choose: ['请选择', 'Select…'],
      noModels: ['没有可用模型。请先在「设置 → 模型」添加来源，再刷新。', 'Add a provider in Settings → Models, then refresh.'],
      partial: ['这些来源加载失败：{names}', 'Could not load: {names}'],
      conflict: ['设置已变化，请刷新后重试。', 'Settings changed. Refresh and try again.'],
      failed: ['操作失败，请刷新后重试。', 'Operation failed. Refresh and retry.'],
      sessionInUse: ['会话正被使用，请稍后重试。', 'This session is in use. Try again shortly.'],
      actionError: ['操作失败：{message}', 'Action failed: {message}'],
      denied: ['请在本机已登录的主窗口使用。', 'Use the signed-in owner window.'],
      invalid: ['选择无效，请刷新后重试。', 'Invalid selection. Refresh and try again.'],
      unavailable: ['模型不可用，请刷新并重新选择。', 'Model unavailable. Refresh and choose another.'],
      invalidEffort: ['该模型不支持此强度，请重新选择。', 'Unsupported effort. Choose another level.']
    }
    const dictionary = index => Object.fromEntries(Object.entries(copy).map(([key, pair]) => [key, pair[index]]))
    const style = `
      .mxp { container-type:inline-size; min-width:0; width:100%; padding:8px 0 20px; color:var(--dsw-alias-label-primary); font-size:13px; line-height:1.55 }
      .mxp * { box-sizing:border-box; min-width:0 }
      .mxp h2,.mxp p { margin:0; overflow-wrap:anywhere }
      .mxp h2 { font-size:18px; line-height:28px; font-weight:500 }
      .mxp label,.mxp button,.mxp select { color:inherit; font:inherit }
      .mxp button,.mxp select { max-width:100%; border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-layer-1); border-radius:8px; padding:6px 10px; min-height:34px }
      .mxp select,.mxp progress { width:100% }
      .mxp select,.mxp button { cursor:pointer }
      .mxp option { background:var(--dsw-alias-bg-overlay); color:var(--dsw-alias-label-primary) }
      .mxp :is(button,select):disabled { cursor:default; opacity:.52 }
      .mxp :is(button,select):enabled:hover { background:var(--dsw-alias-bg-layer-2) }
      .mxp :focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px }
      .mxp .mx-bar,.mxp .mx-inline { display:flex; gap:8px; align-items:center; flex-wrap:wrap }
      .mxp .mx-bar { justify-content:space-between }
      .mxp .mx-stack { display:grid; gap:14px; grid-template-columns:minmax(0,1fr); padding-top:18px }
      .mxp .mx-sub,.mxp .mx-hint { display:block; font-size:12px; color:var(--dsw-alias-label-secondary); overflow-wrap:anywhere }
      .mxp .mx-link { background:none; border:0; padding:5px 2px; color:var(--dsw-alias-label-secondary) }
      .mxp .mx-primary { background:var(--dsw-alias-label-primary); color:var(--dsw-alias-bg-base); padding-inline:16px; border-color:transparent; font-weight:500 }
      .mxp .mx-primary:enabled:hover { background:var(--dsw-alias-label-primary); opacity:.86 }
      .mxp .mx-fields { display:grid; gap:10px; grid-template-columns:1fr 1.35fr .9fr }
      .mxp .mx-fields label { display:grid; gap:5px; grid-template-columns:minmax(0,1fr) }
      .mxp .mx-list { border-block:1px solid var(--dsw-alias-border-l1); max-height:min(48vh,480px); overflow:auto; overscroll-behavior:contain; padding:3px 5px; scrollbar-gutter:stable }
      .mxp .mx-row { display:flex; align-items:center; gap:10px; padding:11px 4px }
      .mxp .mx-row + .mx-row { border-top:1px solid var(--dsw-alias-border-l1) }
      .mxp .mx-name { flex:1; overflow-wrap:anywhere }
      .mxp .mx-good { color:var(--dsw-alias-state-success-primary); overflow-wrap:anywhere }
      .mxp .mx-error { color:var(--dsw-alias-state-error-primary); overflow-wrap:anywhere }
      .mxp .mx-favorites { padding:0; max-height:none; overflow:visible; scrollbar-gutter:auto }
      .mxp .mx-favorites .mx-row { padding:10px 0; gap:6px; flex-wrap:wrap }
      .mxp .mx-favorites .mx-name { min-width:min(150px,100%) }
      .mxp .mx-favorites button { display:grid; place-items:center; width:32px; min-height:32px; padding:4px; border-color:transparent; background:none }
      .mxp .mx-favorites .mx-inline { gap:2px; margin-inline-start:auto }
      .mxp .mx-unstar,.mxp .mx-favorites svg { color:var(--dsw-alias-state-warn-primary) }
      @container (max-width:490px) { .mxp .mx-fields { grid-template-columns:1fr } }
    `
    const match = (m, r) => m.provider === r?.provider && m.model === r?.model
    const comboKey = m => JSON.stringify([m.provider, m.model, m.reasoningEffort])
    const exact = (m, r) => !!m && match(m, r) && m.reasoningEffort === r?.reasoningEffort
    const star = (filled, size = 15) => h('svg', { 'aria-hidden': true, width: size, height: size, viewBox: '0 0 24 24',
      stroke: 'currentColor', strokeWidth: 1.65, strokeLinejoin: 'round', fill: filled ? 'currentColor' : 'none' },
      h('path', { d: 'M12 2.8 14.9 9l6.8.8-5 4.7 1.3 6.7-6-3.3-6 3.3 1.3-6.7-5-4.7L9.1 9Z' }))
    const name = (label, id) => !label || label === id ? id : `${label} (${id})`
    const label = (m, id) => m?.levels.find(level => level.id === id)?.name || id
    const preferred = m => m?.levels.length ? (m.levels.some(l => l.id === m.defaultEffort) ? m.defaultEffort : m.levels[0].id) : undefined
    const routeFor = (m, effort = preferred(m)) => !m ? undefined : effort !== undefined
      ? { provider: m.provider, model: m.model, reasoningEffort: effort }
      : { provider: m.provider, model: m.model }
    const show = (models, r) => {
      const m = models.find(item => match(item, r))
      const level = label(m, r.reasoningEffort)
      return `${r.provider} / ${r.model}${level ? ` · ${level}` : ''}`
    }
    const valid = (m, r) => m && (m.levels.length ? m.levels.some(l => l.id === r.reasoningEffort) : !r.reasoningEffort)
    const option = (id, caption) => h('option', { key: id, value: id }, caption)
    const btn = (caption, onClick, disabled = false, cls = '', attrs = {}) => h('button', { type: 'button', className: cls, onClick, disabled, ...attrs }, caption)
    const note = text => h('p', { className: 'mx-hint' }, text)
    const box = (cls, ...children) => h('div', { className: cls }, ...children)
    const bar = (...children) => box('mx-bar', ...children)
    const status = (message, error = false) => h('div', { role: error ? 'alert' : 'status', className: error ? 'mx-error' : 'mx-good' }, message)
    const reason = (t, error) => t(error === 'effort' ? 'invalidEffort' : Object.hasOwn(copy, error) ? error : 'failed')
    const loading = t => h('progress', { 'aria-label': t('loading') })

    async function call(input, signal) {
      const response = await fetch('/dsh-moxing/v1', { method: 'POST', credentials: 'same-origin', signal,
        headers: { 'Content-Type': 'application/json', 'X-DSH-Moxing': '1' }, body: JSON.stringify(input) })
      if ([401, 403].includes(response.status)) throw Error('denied')
      const data = await response.json()
      if (!response.ok || data.error) throw Error(data.error || 'failed')
      return data.value
    }

    function Picker({ models, value, change, t, locked }) {
      const sources = [...new Map(models.map(m => [m.provider, m.source]))]
      const available = models.filter(m => m.provider === value?.provider)
      const m = available.find(item => match(item, value))
      const field = (key, id, onChange, options, disabled) => h('label', null, h('span', { className: 'mx-sub' }, t(key)),
        h('select', { value: id || '', disabled: locked || disabled, onChange: e => onChange(e.target.value) }, options))
      return box('mx-fields',
        field('provider', available.length ? value?.provider : '', id => change(routeFor(models.find(item => item.provider === id))),
          [!available.length && option('', t('choose')), ...sources.map(([id, source]) => option(id, name(source, id)))]),
        field('model', m?.model, id => change(routeFor(available.find(item => item.model === id))),
          [!m && option('', t('choose')), ...available.map(item => option(item.model, name(item.name, item.model)))], !available.length),
        field('effort', valid(m, value) ? value.reasoningEffort : '', id => change(routeFor(m, id)),
          m?.levels.length ? [!valid(m, value) && option('', t('choose')), ...m.levels.map(l => option(l.id, l.name))] : [option('', t('none'))], !m?.levels.length))
    }

    function Favorites({ data, t, save, locked }) {
      const { models, favorites } = data
      const [target, setTarget] = useState(() => routeFor(models[0]))
      const chosen = models.find(item => match(item, target))
      const added = favorites.some(r => exact(r, target))
      const edit = (operation, item) => save({ action: 'favorite', operation, ...item }, t('savedFavorites'))
      return box('mx-stack', note(t('favoriteHint')),
        models.length > 0 && h(React.Fragment, null, h(Picker, { models, value: target, change: setTarget, t, locked }),
          bar(h('span'), btn(t(added ? 'already' : 'addFavorite'), () => edit('add', target), locked || added || !valid(chosen, target), 'mx-primary'))),
        favorites.length === 0 ? note(t('noFavorites')) : box('mx-list mx-favorites', ...favorites.map((item, index) => {
          const m = models.find(model => match(model, item))
          const title = show(models, item)
          const action = (op, icon, disabled = false) => btn(icon, () => edit(op, item), locked || disabled,
            op === 'remove' ? 'mx-unstar' : '', { title: t(op), 'aria-label': `${t(op)} · ${title}` })
          return h('div', { className: 'mx-row', key: comboKey(item) },
            h('div', { className: 'mx-name' }, item.model, item.reasoningEffort && ` · ${label(m, item.reasoningEffort)}`,
              h('span', { className: 'mx-sub' }, item.provider), !valid(m, item) && note(t('unavailableFavorite'))),
            box('mx-inline', action('up', '↑', !index), action('down', '↓', index === favorites.length - 1), action('remove', star(true, 17))))
        })))
    }

    function Page({ t }) {
      const [data, setData] = useState(null)
      const [version, refresh] = useState(0)
      const [locked, lock] = useState(false)
      const [error, setError] = useState('')
      const [message, setMessage] = useState('')
      useEffect(() => {
        const controller = new AbortController()
        setData(null); setError(''); setMessage('')
        call({ action: 'state' }, controller.signal).then(setData).catch(err => {
          if (!controller.signal.aborted) setError(err.message)
        })
        return () => controller.abort()
      }, [version])
      async function save(input, success) {
        lock(true); setMessage(''); setError('')
        try {
          const result = await call({ ...input, revision: data.revision })
          setData({ ...data, ...result })
          setMessage(success)
        } catch (err) { setError(err.message) } finally { lock(false) }
      }
      return h('div', { className: 'mxp' }, h('style', null, style),
        bar(h('h2', null, t('title')), btn(t(error ? 'retry' : 'refresh'), () => refresh(v => v + 1), locked, 'mx-link')),
        !data && !error && loading(t), error && status(reason(t, error), true),
        data?.failed.length > 0 && note(t('partial', { names: data.failed.join(', ') })),
        data && !data.models.length && note(t('noModels')),
        data && h(Favorites, { data, save, t, locked }),
        message && status(message))
    }

    // The native options outlet comes after the built-in rows. Flatten only our
    // slot wrappers; other extensions keep their original position and behavior.
    const menuStyle = `
      [data-model-menu][role=menu]:has(.mxf-root) { display:flex; flex-direction:column; reading-flow:flex-visual }
      [data-model-menu] [data-slot="conversation.input.model.options"]:has(.mxf-root),
      [data-model-menu] [data-slot-item]:has(.mxf-root) { display:contents }
      .mxf-root { order:-1; flex:none; min-width:0; width:100%; color:var(--dsw-alias-label-primary); padding-bottom:4px; margin-bottom:3px; border-bottom:1px solid var(--dsw-alias-border-l1); box-sizing:border-box }
      .mxf-root button { display:flex; align-items:center; gap:7px; border:0; border-radius:7px; padding:6px 8px; width:100%; min-height:32px; text-align:start; font:inherit; font-size:13px; line-height:17px; font-weight:400; color:inherit; background:none; cursor:pointer; box-sizing:border-box }
      .mxf-root button:enabled:not([aria-disabled=true]):is(:hover,:focus-visible) { background:var(--dsw-alias-bg-layer-2) }
      .mxf-root button:focus-visible { outline:1px solid var(--dsw-alias-brand-primary); outline-offset:-1px }
      .mxf-root button:disabled,.mxf-root button[aria-disabled=true] { opacity:.6; cursor:default }
      .mxf-head { display:flex; align-items:center; justify-content:space-between; color:var(--dsw-alias-label-secondary); gap:4px; font-size:12px }
      .mxf-head > span { padding-inline-start:8px; white-space:nowrap }
      .mxf-head button { width:auto; font-size:12px; min-height:30px; gap:5px }
      .mxf-head svg { color:var(--dsw-alias-state-warn-primary); flex:none }
      .mxf-list { max-height:min(192px,30vh); overflow-y:auto; overscroll-behavior:contain }
      .mxf-name { flex:1; min-width:0 }
      .mxf-name > span,.mxf-level { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
      .mxf-source,.mxf-level { font-size:11px; color:var(--dsw-alias-label-secondary); line-height:15px }
      .mxf-level { flex:none; max-width:36%; font-size:12px }
      .mxf-tick { flex:none; width:12px; color:var(--dsw-alias-brand-primary) }
      .mxf-list button[aria-checked=true] .mxf-level { color:var(--dsw-alias-brand-primary) }
      [data-model-menu]:has(.mxf-bridge) { max-height:min(560px, calc(100dvh - 96px)) }
      .mxf-bridge { display:flex; flex-direction:column; flex:0 1 auto; min-height:0; width:100%; align-self:stretch }
      .mxf-bridge .mxf-root { display:flex; flex-direction:column; flex:0 1 auto; min-height:0 }
      .mxf-bridge .mxf-head { flex:none }
      .mxf-bridge .mxf-list { flex:0 1 auto; min-height:0; max-height:min(168px,26vh) }
      .mxf-error { margin:3px 6px 2px; color:var(--dsw-alias-state-error-primary); font-size:12px; line-height:16px }
    `
    function FavoriteMenu({ t, directory, chooseFavorite, locked, dismiss, reportFailure, sessionId }) {
      const state = React.useSyncExternalStore(fn => directory.subscribe(fn), () => directory.getSnapshot())
      const [saved, setSaved] = useState(null)
      const [failed, setFailed] = useState(false)
      const [version, reload] = useState(0)
      const [pending, setPending] = useState('')
      const [localError, setLocalError] = useState('')
      const mounted = useRef(false)
      const busyRef = useRef(false)
      useEffect(() => {
        mounted.current = true
        const controller = new AbortController()
        setFailed(false)
        call({ action: 'favorites' }, controller.signal).then(value => {
          if (!controller.signal.aborted) setSaved(value)
        }).catch(error => {
          if (!controller.signal.aborted && error.message !== 'denied') setFailed(true)
        })
        return () => { mounted.current = false; controller.abort() }
      }, [sessionId, version])
      if (!saved && !failed) return null
      const groupFor = r => state.groups.find(group => group.id === r?.provider)
      const modelFor = r => groupFor(r)?.models.find(m => m.id === r.model)
      const describe = r => {
        const group = groupFor(r), model = modelFor(r)
        const level = model?.reasoning?.efforts.find(e => e.id === r.reasoningEffort)?.name ?? r.reasoningEffort
        return `${group?.name || r.provider} / ${model?.name || r.model}${level ? ` · ${level}` : ''}`
      }
      const available = r => {
        const model = modelFor(r)
        const efforts = model?.reasoning?.efforts ?? []
        return !!model && (efforts.length ? efforts.some(e => e.id === r.reasoningEffort) : !r.reasoningEffort)
      }
      const all = saved?.favorites ?? []
      const rows = all.filter(available)
      const currentModel = modelFor(state.current)
      const current = state.current && { provider: state.current.provider, model: state.current.model,
        reasoningEffort: state.current.reasoningEffort ?? currentModel?.reasoning?.defaultEffort }
      const canSave = current && available(current)
      const starred = canSave && rows.some(row => exact(row, current))
      const busy = locked || !!pending || state.status === 'selecting'
      const fail = message => { if (reportFailure) reportFailure(message); else setLocalError(message) }
      const toggle = async () => {
        if (busyRef.current || busy || !canSave) return
        busyRef.current = true; setLocalError('')
        setPending('edit')
        try {
          const result = await call({ action: 'favorite', operation: starred ? 'remove' : 'add', ...current, revision: saved.revision })
          if (mounted.current) setSaved(result)
        } catch (error) {
          fail(reason(t, error.message))
          if (mounted.current) reload(v => v + 1)
        } finally { busyRef.current = false; if (mounted.current) setPending('') }
      }
      const select = async row => {
        if (busyRef.current || busy) return
        if (exact(row, current)) { dismiss(); return }
        busyRef.current = true; setLocalError('')
        setPending(comboKey(row))
        try {
          const result = await chooseFavorite(row)
          if (result.ok) {
            if (mounted.current) dismiss()
          } else {
            const failure = result.error
            fail(failure ? failure.code === 'session/writer-held' ? t('sessionInUse')
              : t('actionError', { message: `${failure.code}: ${failure.message}` }) : t('failed'))
          }
        } catch (error) { fail(reason(t, error.message)) }
        finally { busyRef.current = false; if (mounted.current) setPending('') }
      }
      if (!current && rows.length === 0 && !failed) return null
      return h('div', { className: 'mxf-root', role: 'group', 'aria-label': t('favorites'), 'aria-busy': !!pending },
        h('style', null, menuStyle),
        box('mxf-head', h('span', { title: t('manageHint') }, t('favorites')),
          failed ? btn(`${t('favorites')} · ${t('retry')}`, () => reload(v => v + 1), busy, '', { role: 'menuitem' })
            : current ? btn(h(React.Fragment, null, star(starred, 14), t(pending === 'edit' ? 'saving' : !canSave ? 'chooseLevel' : starred ? 'removeCurrent' : 'saveCurrent')),
              toggle, false, '', { role: 'menuitem', 'aria-disabled': busy || !canSave,
                title: `${describe(current)} · ${t('manageHint')}` }) : null),
        rows.length > 0 && box('mxf-list', ...rows.map(row => {
          const group = groupFor(row)
          const model = modelFor(row)
          const selected = exact(row, current)
          const level = model.reasoning?.efforts.find(e => e.id === row.reasoningEffort)?.name ?? row.reasoningEffort
          const caption = describe(row)
          return btn(h(React.Fragment, null,
            h('span', { className: 'mxf-name' }, h('span', null, model.name || row.model), h('span', { className: 'mxf-source' }, group?.name || row.provider)),
            level && h('span', { className: 'mxf-level' }, level),
            h('span', { className: 'mxf-tick', 'aria-hidden': true }, pending === comboKey(row) ? '…' : selected ? '✓' : '')),
          () => select(row), false, '', { key: comboKey(row), role: 'menuitemradio', 'aria-checked': selected,
            'aria-disabled': busy, title: caption, 'aria-label': caption })
        })),
        localError && h('div', { className: 'mxf-error', role: 'alert' }, localError))
    }

    // ModelSelect opens its model list (role=group) directly when no model is selected,
    // bypassing the root options slot. Only the model list has a direct role=menu child.
    function modelListMenu(doc) {
      for (const menu of Array.from(doc.querySelectorAll('[data-model-menu]'))) {
        if (menu.getAttribute('role') !== 'group') continue
        if (Array.from(menu.children || []).some(child => child.getAttribute('role') === 'menu')) return menu
      }
      return null
    }

    function closeModelMenu(target) {
      const menu = target && target.parentNode
      if (!menu || !menu.isConnected) return
      const doc = target.ownerDocument
      const id = menu.getAttribute('id')
      if (id) {
        const trigger = doc.querySelector(`button[aria-controls="${String(id).replace(/["\\]/g, '\\$&')}"]`)
        if (trigger) { trigger.click(); return }
      }
      const view = doc && doc.defaultView
      if (view && typeof view.KeyboardEvent === 'function') menu.dispatchEvent(new view.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    }

    function Bridge({ t, directory, chooseFavorite, sessionId }) {
      const [target, setTarget] = useState(null)
      useEffect(() => {
        const doc = document
        const container = doc.createElement('div')
        container.className = 'mxf-bridge'
        const sync = () => {
          const menu = modelListMenu(doc)
          if (menu) {
            if (container.parentNode !== menu || menu.firstChild !== container) menu.insertBefore(container, menu.firstChild)
            setTarget(current => current === container ? current : container)
          } else {
            if (container.parentNode) container.parentNode.removeChild(container)
            setTarget(current => current === null ? current : null)
          }
        }
        const observer = new MutationObserver(sync)
        observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['role'] })
        sync()
        return () => {
          observer.disconnect()
          if (container.parentNode) container.parentNode.removeChild(container)
        }
      }, [sessionId])
      if (!target) return null
      return createPortal(h(FavoriteMenu, { t, directory, chooseFavorite, sessionId,
        dismiss: () => closeModelMenu(target) }), target)
    }

    function Icon({ size }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.65, strokeLinecap: 'round', 'aria-hidden': true },
        h('path', { d: 'M3 5h3m5 0h10M3 12h11m5 0h2M3 19h5m5 0h8' }), ...[[8.5, 5], [16.5, 12], [10.5, 19]].map(([cx, cy]) => h('circle', { key: cy, cx, cy, r: 2.5 })))
    }
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(ns, { zh: dictionary(0), en: dictionary(1) }))
        const t = ctx.locale.bind(ns)
        ctx.slots.inject('settings.section', () => ctx.slots.register({ name: 'settings.section', id: ns, order: 11, locale: ns, label: () => t('title') }, Page))
        ctx.slots.inject('settings.section.icon', () => ctx.slots.register({ name: 'settings.section.icon', id: ns }, Icon))
        ctx.inject(['modelDirectories'], scope => {
          const outlets = [
            ['conversation.input.model.options', 'moxing-favorites', FavoriteMenu],
            ['conversation.input.dock', 'moxing-model-list-bridge', Bridge]
          ]
          for (const [slot, id, component] of outlets) {
            scope.slots.inject(slot, () => scope.slots.register({
              name: slot, id, order: 1000, locale: ns,
              inject: sessionId => {
                const directory = scope.modelDirectories.directoryFor(sessionId)
                return { sessionId, directory: directory.store, chooseFavorite: row => directory.select(row) }
              }
            }, component))
          }
        })
      }
    }
  }
})
