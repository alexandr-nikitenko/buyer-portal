import { steps, rub, shipping } from './model.js'
import { icon } from './icons.js'

function escapeText(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function productName(name) {
  return escapeText(name).replace(/(\d) (мм|м|\d+°)(?=$|[, ])/gu, '$1&nbsp;$2')
}
const statuses = { pending: 'Ожидает подбора', unavailable: 'Нет в наличии' }

export function tracking(state) {
  const track = steps
    .map((step, index) => {
      const done = index < state.step || state.step === steps.length - 1
      return `<li class="${done ? 'done' : ''}" ${index === state.step ? 'aria-current="step"' : ''}>
      <span>${done ? icon('check') : ''}</span>${step}</li>`
    })
    .join('')
  const matching = state.step === 1
  const title = matching ? `Подобрано ${state.count} из ${state.items.length} позиций` : state.title
  const description = matching
    ? 'Уточняем цену и срок отгрузки для <span class="reference"><button id="pendingItem">тройника DN160/110</button>.</span>'
    : state.description
  return `<ol aria-label="Обработка заявки">${track}</ol><h2>${title}</h2><p>${description} ${state.action}</p>`
}

export function invoice(order, state) {
  if (!state.count)
    return `<div><h2>Счёт пока не выставлен</h2><p>Он появится здесь, когда поставщики подтвердят цены.</p></div>`
  const paid = state.payment === 'paid'
  const file = `/schet-${encodeURIComponent(order.invoice.number)}.pdf`
  return `<div class="bill">
    <h2>Счёт № ${escapeText(order.invoice.number)}</h2>
    <div class="price"><strong class="total">${rub(state.total)}</strong>
    <span class="payment ${paid ? 'paid' : ''}">${paid ? 'Оплачен' : 'Не оплачен'}</span></div>
    <p>${state.step === 1 ? 'За 9 позиций. Сумма может измениться.' : 'За 9 позиций без тройника DN160/110.'}</p>
    <div class="download">
      <a class="primary" href="${file}" download>${icon('download')}Скачать PDF</a>
      <a class="preview" href="${file}" target="_blank" rel="noopener" aria-label="Открыть PDF в новой вкладке">Открыть</a>
    </div>
    </div>
    <a class="paper" href="${file}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true"><img src="/schet.png" alt="" width="105" height="149"></a>`
}

export function filters(state) {
  const other = state.step > 1 ? 'unavailable' : 'pending'
  const list = [
    ['all', 'Все позиции', state.items.length],
    ['matched', 'Подобраны', state.count],
    [other, other === 'pending' ? 'В подборе' : 'Нет в наличии', state.items.length - state.count],
  ]
  return list
    .filter(([, , n]) => n)
    .map(
      ([id, label, n]) =>
        `<button data-filter="${id}" aria-pressed="${id === 'all'}">${id === 'all' ? 'Все<span class="wide"> позиции</span>' : label} <span class="count">${n}</span></button>`,
    )
    .join('')
}

function row(item) {
  const matched = item.status === 'matched'
  const name = productName(item.clientName)
  const label = productName(item.supplierName || statuses[item.status])
  return `<tr data-item="${item.id}">
    <td class="idx">${item.id}</td>
    <td class="request"><small>В заявке</small>${name}</td>
    <td class="offer">
      <button class="product ${item.status}" data-view="${item.id}" aria-label="Подробнее о позиции ${item.id}. ${label}">${label}</button>
      ${matched ? `<span class="sku">${escapeText(item.supplierSku)}</span>` : ''}
    </td>
    <td class="numeric"><small>Кол-во</small>${item.quantity}&nbsp;${escapeText(item.unit)}</td>
    ${
      matched
        ? `<td class="numeric"><small>Цена за ед.</small>${rub(item.unitPriceKopecks)}</td>
    <td class="numeric amount"><small>Сумма</small>${rub(item.lineTotalKopecks)}</td>
    <td class="eta"><small>Отгрузка</small>${escapeText(shipping(item))}</td>`
        : `<td colspan="3" class="missing">${item.status === 'pending' ? 'Цена и срок уточняются' : 'Исключено из поставки'}<br>В сумму не входит</td>`
    }
    <td class="arrow">${icon('right')}</td>
  </tr>`
}

export function table(items, state) {
  if (!items.length)
    return `<div class="empty"><h3>Таких позиций не нашлось</h3><button id="reset">Сбросить поиск и фильтр</button></div>`
  return `<table aria-label="Товары и цены">
    <thead><tr><th>№</th><th>В вашей заявке</th><th>Товар поставщика</th><th>Кол-во</th><th>Цена за ед.</th><th>Сумма</th><th>Отгрузка</th><th></th></tr></thead>
    <tbody>${items.map(row).join('')}</tbody>
  </table>${state.count ? `<div class="subtotal">Всего по счёту за ${state.count} позиций <strong>${rub(state.total)}</strong></div>` : ''}`
}

function pairs(data) {
  return `<dl>${Object.entries(data)
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeText(value)}</dd></div>`)
    .join('')}</dl>`
}

export function payerDetails(payer) {
  return pairs({
    'Покупатель и плательщик': payer.name,
    ИНН: payer.inn,
    КПП: payer.kpp,
    Адрес: payer.address,
    'Электронная почта': payer.email,
  })
}

export function productDetails(item) {
  const info = { 'В вашей заявке': item.clientName, Количество: `${item.quantity} ${item.unit}` }
  if (item.status === 'matched') {
    Object.assign(info, {
      Артикул: item.supplierSku,
      'Цена за единицу': rub(item.unitPriceKopecks),
      Сумма: rub(item.lineTotalKopecks),
      Отгрузка: shipping(item),
    })
  } else info['В счёте'] = 'Не учитывается'
  return `<div class="position-label">Позиция № ${item.id}</div>
    <h2 id="dialogTitle">${productName(item.supplierName || statuses[item.status])}</h2>${pairs(info)}`
}
