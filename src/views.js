import { steps, rub, shipping } from './model.js'
import { icon } from './icons.js'

function escapeText(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

const pictures = ['pipe', 'short', 'elbow', 'bend', 'tee', 'socket', 'cap', 'wide', 'valve', 'tee']
const statuses = { pending: 'Ожидает подбора', unavailable: 'Нет в наличии' }
const picture = (item) => `<img src="/art/${pictures[item.id - 1]}.webp" width="54" height="54" alt="">`

export function tracking(state) {
  const track = steps
    .map((step, index) => {
      const done = index < state.step || state.step === steps.length - 1
      return `<li class="${done ? 'done' : ''}" ${index === state.step ? 'aria-current="step"' : ''}>
      <span>${done ? icon('check') : index + 1}</span>${step}</li>`
    })
    .join('')
  return `<div class="summary">
    <img class="pipes" src="/art/pipes.webp" alt="">
    <h2>${escapeText(state.title)}</h2>
    <p>${state.step === 1 ? `<strong>Подобрано ${state.count} из ${state.items.length} позиций.</strong> ` : ''}${state.description}</p>
    <p class="action">${state.action}</p>
  </div><ol aria-label="Обработка заявки">${track}</ol>`
}

export function invoice(order, state) {
  if (!state.count)
    return `<h2>Счёт пока не выставлен</h2><p>Здесь появятся сумма и PDF, когда поставщики подтвердят цены.</p>`
  const paid = state.payment === 'paid'
  return `<div class="bill"><h2>Счёт ${escapeText(order.invoice.number)}</h2>
    <span class="payment ${paid ? 'paid' : ''}">${paid ? 'Оплачен' : 'Не оплачен'}</span></div>
    <strong class="total">${rub(state.total)}</strong>
    <p>${
      state.step === 1
        ? 'За 9 позиций. После подбора последней позиции сумма может измениться.'
        : 'За 9 позиций. Тройник DN160/110 в счёт не входит.'
    }</p>
    <div class="download">
      <a class="primary" href="/invoice-demo.pdf" download>${icon('download')}Скачать счёт<span>PDF</span></a>
      <a class="preview" href="/invoice-demo.pdf" target="_blank" rel="noopener" title="Открыть PDF в новой вкладке" aria-label="Открыть PDF в новой вкладке">${icon('eye')}</a>
    </div>
    <small>${paid ? 'В PDF статус на дату выставления. ' : ''}Учебный счёт, не для оплаты</small>`
}

export function filters(state) {
  const other = state.step > 1 ? 'unavailable' : 'pending'
  const list = [
    ['all', 'Все', state.items.length],
    ['matched', 'Подобраны', state.count],
    [other, other === 'pending' ? 'В подборе' : 'Без предложения', state.items.length - state.count],
  ]
  return list
    .filter(([, , n]) => n)
    .map(
      ([id, label, n]) =>
        `<button data-filter="${id}" aria-pressed="${id === 'all'}">${escapeText(label)} <span>${n}</span></button>`,
    )
    .join('')
}

function row(item) {
  const matched = item.status === 'matched'
  const label = matched ? item.supplierName : statuses[item.status]
  return `<tr data-item="${item.id}">
    <td class="offer">${picture(item)}<div>
      <button class="product ${item.status}" data-view="${item.id}">${escapeText(label)}</button>
      ${matched ? `<span class="sku">${escapeText(item.supplierSku)}</span>` : ''}
    </div></td>
    <td class="request"><small>В заявке</small>${escapeText(item.clientName)}</td>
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
    <thead><tr><th>Товар поставщика</th><th>В вашей заявке</th><th>Кол-во</th><th>Цена за ед.</th><th>Сумма</th><th>Отгрузка</th><th></th></tr></thead>
    <tbody>${items.map(row).join('')}</tbody>
  </table>${state.count ? `<div class="subtotal">Всего по счёту за ${state.count} позиций <strong>${rub(state.total)}</strong></div>` : ''}`
}

function pairs(data) {
  return `<dl>${Object.entries(data)
    .map(([label, value]) => `<div><dt>${escapeText(label)}</dt><dd>${escapeText(value)}</dd></div>`)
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
  const info = {
    'В вашей заявке': item.clientName,
    Количество: `${item.quantity} ${escapeText(item.unit)}`,
  }
  if (item.status === 'matched') {
    Object.assign(info, {
      Артикул: item.supplierSku,
      'Цена за единицу': rub(item.unitPriceKopecks),
      Сумма: rub(item.lineTotalKopecks),
      Отгрузка: shipping(item),
    })
  } else info['В счёте'] = 'Не учитывается'
  return `<div class="illustration">${picture(item)}</div>
    <h2 id="dialogTitle">${escapeText(item.supplierName || statuses[item.status])}</h2>${pairs(info)}
    <small>Изображение схематичное. Ориентируйтесь на название и артикул.</small>`
}
