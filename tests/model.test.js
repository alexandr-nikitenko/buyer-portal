import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { snapshot, filterItems, rub, scenarios } from '../src/model.js'
import order from '../public/order.json' with { type: 'json' }

test('Сверка с CSV поставщика, суммы в копейках', () => {
  const rows = readFileSync('tests/positions.csv', 'utf8').trim().split(/\r?\n/).slice(1)
  assert.equal(rows.length, 10)
  for (const [i, item] of order.items.entries()) {
    const line = [
      'id',
      'clientName',
      'supplierName',
      'supplierSku',
      'quantity',
      'unit',
      'unitPriceKopecks',
      'lineTotalKopecks',
      'shippingEta',
      'status',
    ].map((k) => item[k] ?? '')
    assert.equal(rows[i].replaceAll('"', ''), line.join(','))
    if (item.status === 'matched')
      assert.equal(item.lineTotalKopecks, item.quantity * item.unitPriceKopecks)
  }
  const s = snapshot(order, 'matching')
  assert.equal(s.count, 9)
  assert.equal(s.total, 13178600)
  assert.equal(s.total, order.totalKopecks)
  assert.equal(s.items[9].unitPriceKopecks, null)
  assert.equal(order.paymentStatus, 'unpaid')
})
test('Каждый этап строится независимо, без преждевременной цены', () => {
  const before = JSON.stringify(order)
  for (const key of Object.keys(scenarios)) {
    const s = snapshot(order, key)
    assert.equal(s.total, key === 'received' ? null : 13178600)
    if (s.step === 0) assert.ok(s.items.every((i) => !i.supplierName && i.lineTotalKopecks == null))
    if (s.step >= 2) assert.equal(s.items[9].status, 'unavailable')
  }
  assert.equal(JSON.stringify(order), before)
})
test('Поиск по обоим названиям и артикулу вместе с фильтром', () => {
  for (const q of ['sinikon', 'НПВХ 3 м', '  demo-001 '])
    assert.deepEqual(
      filterItems(order.items, 'all', q).map((x) => x.id),
      [1],
    )
  assert.equal(filterItems(order.items, 'pending', 'DN160').length, 1)
  assert.equal(filterItems(order.items, 'matched', 'DN160/110').length, 0)
})
test('Пустая цена отличается от нуля, есть поддержка копеек', () => {
  assert.equal(rub(null), '—')
  assert.equal(rub(0), '0 ₽')
  assert.equal(rub(123456), '1 234,56 ₽')
  assert.equal(rub(13178600), '131 786 ₽')
})
test('Исходный PDF не изменён', () => {
  assert.equal(
    createHash('sha256').update(readFileSync('public/invoice-demo.pdf')).digest('hex'),
    '2ef1a0789df8505bd1e3615409a79b0af3f1978f07ba7931021730a383d8c7fd',
  )
})

test('Выгрузка не подменяет пропущенную цену нулём и не исполняет формулы', async () => {
  const { asCsv } = await import('../src/csv.js')
  const csv = asCsv([{ ...order.items.at(-1), clientName: '=2+2' }, order.items[0]])
  assert.ok(csv.includes("'=2+2"))
  assert.ok(csv.includes('"шт.";"";"";"";"В подборе"'))
  assert.ok(csv.includes('"2038,00";"16304,00"'))
})
