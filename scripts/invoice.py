"""Печатная форма одной учебной заявки. Python 3, ReportLab и шрифты Liberation."""
import json
import os
from pathlib import Path
from subprocess import run

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

public = Path(__file__).resolve().parents[1] / 'public'
order = json.loads((public / 'order.json').read_text(encoding='utf-8'))
rows = [i for i in order['items'] if i['status'] == 'matched']
payer = order['payer']
invoice = order['invoice']['number']
total = sum(i['quantity'] * i['unitPriceKopecks'] for i in rows)
if total != order['totalKopecks'] or total != 13178600 or len(rows) != 9:
    raise ValueError('Перепроверьте итог прописью и состав поставки')
if any(i['lineTotalKopecks'] != i['quantity'] * i['unitPriceKopecks'] for i in rows):
    raise ValueError('Сумма строки расходится с ценой и количеством')

fonts = Path(os.getenv('FONT_DIR', '/usr/share/fonts/truetype/liberation'))
for name, weight in [('Text', 'Regular'), ('Bold', 'Bold')]:
    pdfmetrics.registerFont(TTFont(name, str(fonts / f'LiberationSans-{weight}.ttf')))

pdf = public / f'schet-{invoice}.pdf'
os.environ["SOURCE_DATE_EPOCH"] = "1797724800"
c = Canvas(str(pdf), pagesize=A4, invariant=True)
c.setTitle(f'Счёт на оплату № {invoice} от 20 декабря 2026 г.')
c.setCreator('Снаблайн')
c.setSubject('Учебная заявка № 853933')
c.setAuthor('ООО Учебный поставщик')
c.translate(20 * mm, A4[1] - 20 * mm)
width = 180 * mm

def money(value):
    rubles, cents = divmod(value, 100)
    return f'{rubles:,}'.replace(',', ' ') + f',{cents:02d}'

def line(x, y, end, bottom, weight=0.5):
    c.setLineWidth(weight)
    c.line(x, -y, end, -bottom)

def text(x, y, label, size=10, font='Text', align='left'):
    w = pdfmetrics.stringWidth(label, font, size)
    left = x - {'left': 0, 'center': w / 2, 'right': w}[align]
    if left < -0.1 or left + w > width + 0.1 or y > 256 * mm:
        raise ValueError(f'Выход за поля: {label}')
    c.setFont(font, size)
    c.drawString(left, -y, label)

def frame(y, h, weight=0.75):
    c.setLineWidth(weight)
    c.rect(0, -y-h, width, h)

text(0, 10, 'Образец заполнения платёжного поручения', 10, 'Bold')
text(width, 10, 'Учебный счёт. Не для оплаты', 10, 'Bold', 'right')
frame(18, 83)
for x in [282, 329]:
    line(x, 18, x, 101)
line(282, 38, width, 38)
line(0, 58, width, 58)
line(0, 76, 282, 76)
line(142, 58, 142, 76)
for x, y, label in [(5, 54, 'Банк получателя'), (287, 32, 'БИК'), (287, 52, 'Сч. №'),
                    (287, 72, 'Сч. №'), (5, 71, 'ИНН'), (147, 71, 'КПП'), (5, 98, 'Получатель')]:
    text(x, y, label, 8.5)
text(5, 87, 'ООО Учебный поставщик', 10)
text(0, 130, f'Счёт на оплату № {invoice} от 20 декабря 2026 г.', 15, 'Bold')
line(0, 139, width, 139, 1.6)
for y, label, value in [(159, 'Поставщик', 'ООО Учебный поставщик'),
                        (180, 'Плательщик', payer['name']),
                        (218, 'Основание', 'Заявка покупателя № ' + order['number'])]:
    text(0, y, label, 11)
    text(93, y, value, 11, 'Bold')
text(93, 196, f'ИНН {payer["inn"]}, КПП {payer["kpp"]}, {payer["address"]}', 10)

edges = [0, 23, 276, 318, 353, 427, width]
y = 231
def goods_row(values, header=False):
    global y
    font = 'Bold' if header else 'Text'
    size = 9.5 if header else 10
    lines = simpleSplit(values[1], font, size, edges[2]-edges[1]-10)
    if len(lines) == 2 and len(lines[1]) <= 8:
        first, last = lines[0].rsplit(' ', 1)
        lines = [first, last + ' ' + lines[1]]
    height = max(23, len(lines)*12+8)
    for i, value in enumerate(values):
        left, right = edges[i:i+2]
        align = 'center' if header or i in (0, 2, 3) else ('left' if i == 1 else 'right')
        x = {'center': (left+right)/2, 'left': left+5, 'right': right-5}[align]
        strings = lines if i == 1 else [value]
        for j, string in enumerate(strings):
            if pdfmetrics.stringWidth(string, font, size) > right-left-5:
                raise ValueError(f'Ширина столбца: {string}')
            text(x, y + height/2 + 3.4 + (j-(len(strings)-1)/2)*12, string, size, font, align)
    y += height
    line(0, y, width, y, 0.8 if header else 0.38)

goods_row(['№', 'Наименование товара', 'Кол-во', 'Ед.', 'Цена, руб.', 'Сумма, руб.'], True)
for item in rows:
    goods_row([str(item['id']), item['supplierName'], str(item['quantity']), item['unit'],
               money(item['unitPriceKopecks']), money(item['lineTotalKopecks'])])
for x in edges[1:-1]:
    line(x, 231, x, y)
frame(231, y-231, 0.95)
text(421, y+18, 'Итого', 11, 'Bold', 'right')
text(width-5, y+18, money(total), 11, 'Bold', 'right')
text(width-5, y+34, 'НДС отдельно не начисляется', 10, 'Text', 'right')
text(421, y+54, 'Всего к оплате', 12, 'Bold', 'right')
text(width-5, y+54, money(total), 12, 'Bold', 'right')
text(0, y+76, f'Всего наименований {len(rows)}, на сумму {money(total)} руб.', 11)
text(0, y+94, 'Сто тридцать одна тысяча семьсот восемьдесят шесть рублей 00 копеек', 11, 'Bold')
line(0, y+104, width, y+104, 1.3)
text(0, y+122, 'Тройник DN160/110 45°, 4 шт., в счёт не включён. Подбор продолжается.', 10)
text(0, y+158, 'Руководитель', 11, 'Bold')
text(275, y+158, 'Бухгалтер', 11, 'Bold')
for x in [90, 343]:
    line(x, y+160, x+158, y+160)
    text(x+79, y+172, 'подпись, расшифровка подписи', 8, 'Text', 'center')
c.showPage()
c.save()
run(['pdftoppm', '-singlefile', '-scale-to', '420', '-png', str(pdf), str(public/'schet')], check=True)
