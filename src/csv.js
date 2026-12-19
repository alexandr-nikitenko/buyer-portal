import { shipping } from './model.js'

const amount = (value) => (value == null ? '' : (value / 100).toFixed(2).replace('.', ','))
function cell(value) {
  const text = String(value ?? '')
  const prefix = /^[\s]*[=+@-]/.test(text) ? "'" : ''
  return '"' + prefix + text.replaceAll('"', '""') + '"'
}

export function asCsv(items) {
  const rows = [
    [
      '№',
      'В заявке',
      'Товар поставщика',
      'Артикул',
      'Количество',
      'Ед.',
      'Цена, руб.',
      'Сумма, руб.',
      'Отгрузка',
      'Статус',
    ],
  ]
  for (const item of items) {
    const status = { pending: 'В подборе', unavailable: 'Нет в наличии', matched: 'Подобрано' }[
      item.status
    ]
    rows.push([
      item.id,
      item.clientName,
      item.supplierName,
      item.supplierSku,
      item.quantity,
      item.unit,
      amount(item.unitPriceKopecks),
      amount(item.lineTotalKopecks),
      item.shippingEta ? shipping(item) : '',
      status,
    ])
  }
  return '\uFEFF' + rows.map((row) => row.map(cell).join(';')).join('\r\n') + '\r\n'
}

export function exportRows(items, number) {
  const url = URL.createObjectURL(new Blob([asCsv(items)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.download = `Заявка-${number}.csv`
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
