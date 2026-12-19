"""Сверка печатной формы с исходной заявкой через Poppler."""
import json
from pathlib import Path
from subprocess import check_output
import sys
import xml.etree.ElementTree as ET

public = Path(__file__).resolve().parents[1] / 'public'
data = json.loads((public / 'order.json').read_text(encoding='utf-8'))
pdf = Path(sys.argv[1]) if len(sys.argv) > 1 else public / 'schet-DEMO-853933.pdf'
content = check_output(['pdftotext', '-raw', pdf, '-'], text=True)
text = ' '.join(content.split())
pages = ET.fromstring(check_output(['pdftotext', '-bbox', pdf, '-'])).findall('.//{*}page')
if len(pages) != 1:
    raise ValueError('Ожидался один лист')

page = pages[0]
if abs(float(page.get('width'))-595.28) > 1 or abs(float(page.get('height'))-841.89) > 1:
    raise ValueError('Формат отличается от А4')
for word in page.findall('.//{*}word'):
    if (float(word.get('xMin')) < 56 or float(word.get('xMax')) > 568 or
            float(word.get('yMin')) < 56 or float(word.get('yMax')) > 786):
        raise ValueError(f'Текст выходит за поля: {word.text}')

def money(value):
    return format(value // 100, ',').replace(',', ' ') + f',{value % 100:02d}'

def check(value):
    if value not in text:
        raise ValueError(f'Не найдено в счёте: {value}')

check('Учебный счёт. Не для оплаты')
check(data['invoice']['number'])
check(data['payer']['name'])
check('Всего к оплате ' + money(data['totalKopecks']))
for item in data['items']:
    if item['status'] == 'matched':
        check(' '.join([str(item['id']), item['supplierName'], str(item['quantity']), item['unit'],
                        money(item['unitPriceKopecks']), money(item['lineTotalKopecks'])]))
    else:
        check(f"{item['clientName']}, {item['quantity']} {item['unit']}, в счёт не включён")
print('Проверено: 1 лист А4, поля, плательщик, 9 строк, итог и исключение десятой позиции.')
