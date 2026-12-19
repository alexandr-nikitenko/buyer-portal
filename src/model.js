export const steps = ['Принята', 'Подбор', 'Предложение', 'Сборка', 'Отгружена']

export const scenarios = {
  received: {
    label: 'Заявка принята',
    step: 0,
    payment: null,
    title: 'Получили вашу заявку',
    description: 'Проверяем список. Затем запросим у поставщиков цены и сроки отгрузки.',
    action: 'Пока ничего делать не нужно.',
  },
  matching: {
    label: 'Подбор товаров',
    step: 1,
    payment: 'unpaid',
    title: 'Подбираем товары',
    description: 'Уточняем цену и срок отгрузки тройника DN160/110.',
    action: 'Дождитесь полного предложения.',
  },
  ready: {
    label: 'Предложение готово',
    step: 2,
    payment: 'unpaid',
    title: 'Предложение готово',
    description: 'Тройника DN160/110 нет у поставщиков. Можем отгрузить остальные 9 позиций.',
    action: 'Проверьте состав и счёт перед оплатой.',
  },
  paid: {
    label: 'Оплата поступила',
    step: 2,
    payment: 'paid',
    title: 'Получили оплату',
    description: 'Передали на склад 9 позиций из счёта. Сборка ещё не началась.',
    action: 'Пока ничего делать не нужно.',
  },
  packing: {
    label: 'Заказ в сборке',
    step: 3,
    payment: 'paid',
    title: 'Собираем заказ',
    description: 'Оплата поступила. Готовим к отгрузке 9 позиций в сроки, указанные в таблице.',
    action: 'Дождитесь отгрузки.',
  },
  shipped: {
    label: 'Заказ отгружен',
    step: 4,
    payment: 'paid',
    title: 'Заказ отгружен',
    description: 'Все 9 позиций из счёта переданы в доставку. Обработка заявки завершена.',
    action: 'При получении проверьте комплектность.',
  },
}

export function snapshot(order, key) {
  const stage = scenarios[key]
  const items = order.items.map((item) => {
    if (key === 'received') {
      const { id, clientName, quantity, unit } = item
      return { id, clientName, quantity, unit, status: 'pending' }
    }
    if (item.status === 'pending' && stage.step > 1) return { ...item, status: 'unavailable' }
    return item
  })
  const matched = items.filter((item) => item.status === 'matched')
  const total = matched.reduce((sum, item) => sum + item.unitPriceKopecks * item.quantity, 0)
  return {
    ...stage,
    payment: key === 'matching' ? order.paymentStatus : stage.payment,
    items,
    count: matched.length,
    total: matched.length ? total : null,
  }
}

export function filterItems(items, filter, query) {
  const normalized = query.trim().toLowerCase().split(/\s+/)
  return items.filter((item) => {
    if (filter !== 'all' && item.status !== filter) return false
    const text = [item.clientName, item.supplierName, item.supplierSku].join(' ').toLowerCase()
    return normalized.every((word) => text.includes(word))
  })
}

export function rub(kopecks) {
  if (kopecks == null) return '—'
  return (
    (kopecks / 100)
      .toLocaleString('ru-RU', {
        minimumFractionDigits: kopecks % 100 ? 2 : 0,
        maximumFractionDigits: 2,
      })
      .replace(/^(\d)(\d{3})(?=,|$)/, '$1 $2') + ' ₽'
  )
}

export function shipping(item) {
  return item.shippingEta?.replace(/(\d)-(\d)/, '$1–$2') || 'Срок уточняется'
}
