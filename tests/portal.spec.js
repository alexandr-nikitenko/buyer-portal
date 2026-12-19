import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import order from '../public/order.json' with { type: 'json' }

const press = (locator) => (test.info().project.name === 'mobile' ? locator.tap() : locator.click())
const stage = async (page, key) => {
  await press(page.locator('#demo'))
  await press(page.locator(`[data-key="${key}"]`))
  await expect(page.locator('#scenarios')).toBeHidden()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#tracking')).toContainText('Подобрано 9 из 10')
})

test('Оригинальная заявка, товарные пары, цены и сроки', async ({ page }) => {
  await expect(page.locator('h1')).toContainText('853933')
  await expect(page.locator('#invoice')).toContainText('Не оплачен')
  await expect(page.locator('.total')).toHaveText('131 786 ₽')
  for (const i of order.items) {
    const line = page.locator(`tr[data-item="${i.id}"]`)
    await expect(line).toContainText(i.clientName)
    await expect(line).toContainText(`${i.quantity} ${i.unit}`)
    if (i.status === 'matched') {
      await expect(line).toContainText(i.supplierName)
      await expect(line).toContainText(i.supplierSku)
      await expect(line.locator('.eta')).toContainText(i.shippingEta.replace('-', '–'))
      for (const [pos, value] of [
        [1, i.unitPriceKopecks],
        [2, i.lineTotalKopecks],
      ]) {
        const cell = await line.locator('.numeric').nth(pos).innerText()
        expect(Number(cell.replace(/\D/g, '')) * 100).toBe(value)
      }
    } else {
      await expect(line).toContainText('В сумму не входит')
      await expect(line).not.toContainText('₽')
    }
  }
  await expect
    .poll(() => page.evaluate(() => Array.from(document.images).every((i) => i.naturalWidth > 0)))
    .toBe(true)
})

test('Переходы по этапам, независимый статус оплаты, исходное состояние после обновления', async ({
  page,
}) => {
  await stage(page, 'received')
  await expect(page.locator('#invoice')).toContainText('пока не выставлен')
  await expect(page.locator('tbody')).not.toContainText('₽')
  await expect(page.locator('.primary')).toHaveCount(0)
  for (const [key, payment] of [
    ['ready', 'Не оплачен'],
    ['paid', 'Оплачен'],
    ['packing', 'Оплачен'],
    ['shipped', 'Оплачен'],
  ]) {
    await stage(page, key)
    await expect(page.locator('.payment')).toHaveText(payment)
    await expect(page.locator('.total')).toHaveText('131 786 ₽')
    await expect(page.locator('tbody')).toContainText('Нет в наличии')
    await expect(page.locator('li[aria-current]')).toHaveCount(1)
    if (key === 'ready' || key === 'paid')
      await expect(page.locator('li[aria-current]')).toContainText('Предложение')
  }
  await page.reload()
  await expect(page.locator('.payment')).toHaveText('Не оплачен')
  await expect(page.locator('tbody')).toContainText('Ожидает подбора')
})

test('Фильтры и поиск, пустой результат и сброс', async ({ page }) => {
  const rows = page.locator('tbody tr')
  await press(page.locator('[data-filter=matched]'))
  await expect(rows).toHaveCount(9)
  await press(page.locator('[data-filter=pending]'))
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Тройник DN160/110')
  await page.locator('#query').fill('sinikon')
  await press(page.locator('#reset'))
  await expect(rows).toHaveCount(10)
  await page.locator('#query').fill('demo-008')
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('48 700 ₽')
  await press(page.locator('#clear'))
  await expect(rows).toHaveCount(10)
})

test('Реквизиты, карточка товара и возврат назад', async ({ page }) => {
  await press(page.locator('#company'))
  for (const field of ['name', 'inn', 'kpp', 'email', 'address'])
    await expect(page.locator('dialog')).toContainText(order.payer[field])
  await press(page.getByRole('button', { name: 'Закрыть' }))
  await expect(page.locator('dialog')).toBeHidden()
  await press(page.locator('[data-view="3"]'))
  await expect(page.locator('dialog')).toContainText('DEMO-003')
  await page.goBack()
  await expect(page.locator('dialog')).toBeHidden()
  await expect(page.locator('tbody tr')).toHaveCount(10)
})

test('Скачивание новой печатной формы, просмотр в отдельной вкладке', async ({ page }) => {
  const [file] = await Promise.all([page.waitForEvent('download'), press(page.locator('.primary'))])
  expect(file.suggestedFilename()).toBe('schet-DEMO-853933.pdf')
  expect(readFileSync(await file.path()).equals(readFileSync('public/schet-DEMO-853933.pdf'))).toBe(true)
  const link = page.getByRole('link', { name: 'Открыть PDF в новой вкладке' })
  await expect(link).toHaveAttribute('target', '_blank')
  const pdf = await page.request.get(await link.getAttribute('href'))
  expect(pdf.headers()['content-type']).toContain('application/pdf')
  expect((await pdf.body()).equals(readFileSync('public/schet-DEMO-853933.pdf'))).toBe(true)
})

test('Ни один этап не выходит за ширину экрана', async ({ page }, info) => {
  const widths =
    info.project.name === 'mobile'
      ? [320, 360, 375, 390, 430, 640]
      : [641, 768, 980, 981, 1024, 1180, 1366, 1920]
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 })
    for (const key of ['ready', 'matching']) {
      await stage(page, key)
      await page.evaluate(() => document.fonts.ready)
      const overflow = await page.evaluate(() =>
        [...document.querySelectorAll('body,.list,#tracking,#invoice,#filters,td,.summary h2,li,.tools')]
          .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.tagName + ' ' + el.className),
      )
      expect(overflow, `${key} ${width} px`).toEqual([])
    }
  }
})

test('Ошибка загрузки и восстановление', async ({ page }) => {
  await page.route('**/order.json', (route) => route.fulfill({ status: 503 }))
  await page.reload()
  await expect(page.locator('main')).toContainText('Не удалось открыть заявку')
  await page.unroute('**/order.json')
  await press(page.locator('main a'))
  await expect(page.locator('.total')).toHaveText('131 786 ₽')
})

test('Переход из сводки и выгрузка только нужного товара', async ({ page }) => {
  await page.locator('#query').fill('sinikon')
  await press(page.locator('#pendingItem'))
  await expect(page.locator('#query')).toHaveValue('')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('[data-filter=pending]')).toHaveAttribute('aria-pressed', 'true')
  const [file] = await Promise.all([page.waitForEvent('download'), press(page.locator('#export'))])
  const csv = readFileSync(await file.path(), 'utf8')
  expect(csv.trim().split(/\r?\n/)).toHaveLength(2)
  expect(csv).toContain('Тройник DN160/110 45°')
  expect(csv).not.toContain('DEMO-001')
  await page.locator('#query').fill('sinikon')
  await expect(page.locator('#export')).toBeDisabled()
})

test('Оригинал задания остаётся доступен для сверки', async ({ page }) => {
  const response = await page.request.get('/invoice-demo.pdf')
  expect((await response.body()).equals(readFileSync('public/invoice-demo.pdf'))).toBe(true)
})

test('Точка остаётся на строке с названием тройника', async ({ page }, info) => {
  if (info.project.name === 'desktop') await page.setViewportSize({ width: 1366, height: 900 })
  await page.evaluate(() => document.fonts.ready)
  const aligned = await page.locator('#pendingItem').evaluate((link) => {
    const dot = document.createRange()
    dot.setStart(link.nextSibling, 0)
    dot.setEnd(link.nextSibling, 1)
    return Math.abs(dot.getBoundingClientRect().top - link.getBoundingClientRect().top) < 5
  })
  expect(aligned).toBe(true)
})
