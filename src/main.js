import '@fontsource-variable/inter'
import './style.css'
import './overview.css'
import './positions.css'
import './responsive.css'
import { scenarios, snapshot, filterItems } from './model.js'
import { exportRows } from './csv.js'
import { icon } from './icons.js'
import { filters, invoice, payerDetails, productDetails, table, tracking } from './views.js'

const el = (id) => document.getElementById(id)
const popup = el('dialog')
const menu = el('scenarios')
const demo = el('demo')
const search = el('query')
let state, filter, order, timer

function renderItems() {
  const items = filterItems(state.items, filter, search.value)
  el('results').innerHTML = table(items, state)
  el('export').disabled = items.length === 0
  el('export').onclick = () => exportRows(items, order.number)
  el('found').textContent = `Найдено позиций: ${items.length}`
  el('clear').hidden = !search.value
}

function selectFilter(value) {
  filter = value
  for (const button of el('filters').children) {
    button.setAttribute('aria-pressed', button.dataset.filter === filter)
  }
  renderItems()
}

function changeStage(key) {
  state = snapshot(order, key)
  for (const button of menu.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', button.dataset.key === key)
  }
  el('tracking').innerHTML = tracking(state)
  el('invoice').innerHTML = invoice(order, state)
  el('filters').innerHTML = filters(state)
  search.value = ''
  selectFilter('all')
}

function showMenu(open) {
  menu.hidden = !open
  demo.setAttribute('aria-expanded', open)
  if (open) menu.querySelector('[aria-pressed="true"]').focus()
}

function show(html) {
  el('content').innerHTML = html
  history.pushState({ dialog: true }, '')
  popup.showModal()
  popup.scrollTop = 0
}

function init() {
  for (const i of document.querySelectorAll('[data-icon]')) i.outerHTML = icon(i.dataset.icon)
  el('companyName').textContent = order.payer.name
  el('number').textContent = `№ ${order.number}`
  document.title = `Заявка № ${order.number} · Снаблайн`
  el('details').innerHTML = `<h2>Реквизиты покупателя</h2>${payerDetails(order.payer)}`
  el('company').onclick = () =>
    show(`<h2 id="dialogTitle">Реквизиты покупателя</h2>${payerDetails(order.payer)}`)
  el('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(order.number)
      el('notice').textContent = 'Номер заявки скопирован'
    } catch {
      el('notice').textContent = `Номер заявки: ${order.number}`
    }
    clearTimeout(timer)
    timer = setTimeout(() => {
      el('notice').textContent = ''
    }, 2200)
  }
  for (const [key, scenario] of Object.entries(scenarios)) {
    menu.insertAdjacentHTML(
      'beforeend',
      `<button data-key="${key}">${scenario.label}${icon('check')}</button>`,
    )
  }
  demo.onclick = () => showMenu(menu.hidden)
  menu.onclick = (event) => {
    const button = event.target.closest('button')
    if (!button) return
    changeStage(button.dataset.key)
    showMenu(false)
    demo.focus()
  }
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.switcher')) showMenu(false)
  })
  document.addEventListener('focusin', (event) => {
    if (!event.target.closest('.switcher')) showMenu(false)
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      showMenu(false)
      demo.focus()
    }
  })
  el('filters').onclick = (event) => {
    const button = event.target.closest('button')
    if (button) selectFilter(button.dataset.filter)
  }
  el('tracking').onclick = (event) => {
    if (!event.target.closest('#pendingItem')) return
    search.value = ''
    selectFilter('pending')
    el('filters').querySelector('[aria-pressed=true]').focus({ preventScroll: true })
    el('filters').scrollIntoView({ block: 'start' })
  }
  search.oninput = renderItems
  el('clear').onclick = () => {
    search.value = ''
    renderItems()
    search.focus()
  }
  el('results').onclick = (event) => {
    if (event.target.closest('#reset')) {
      search.value = ''
      selectFilter('all')
      search.focus()
    }
    const row = event.target.closest('[data-item]')
    if (row && !window.getSelection().toString()) {
      show(productDetails(state.items.find((item) => item.id === Number(row.dataset.item))))
    }
  }
  window.onpopstate = () => popup.close()
  popup.onclose = () => {
    if (history.state?.dialog) history.back()
  }
  popup.onclick = (event) => {
    const box = popup.getBoundingClientRect()
    if (
      event.target === popup &&
      (event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom)
    )
      popup.close()
  }
  changeStage('matching')
}

try {
  const response = await fetch('/order.json', { signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  order = await response.json()
  if (
    !Array.isArray(order.items) ||
    order.items.length !== order.totalCount ||
    order.items.some(
      (item) =>
        !Number.isSafeInteger(item.id) ||
        !Number.isSafeInteger(item.quantity) ||
        !['matched', 'pending'].includes(item.status),
    ) ||
    order.invoice.filename !== 'invoice-demo.pdf'
  ) {
    throw new Error('Неверные данные заявки')
  }
  init()
} catch (error) {
  console.error(error)
  document.querySelector('main').innerHTML =
    '<h1>Не удалось открыть заявку</h1><p>Проверьте соединение и <a href="/">попробуйте ещё раз</a>.</p>'
}
