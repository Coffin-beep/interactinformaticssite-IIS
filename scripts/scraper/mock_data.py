"""Clearly synthetic offline examples for development and parser smoke tests.

This catalog is separate from the scraper output so live source runs cannot turn
real records into offline mock data. Keep it synchronized with data/tasks.json.
"""

from __future__ import annotations

from typing import Any

MOCK_TASKS: list[dict[str, Any]] = [{'source': 'mock',
  'external_id': 'mock:ege:01',
  'task_number': 1,
  'topic': 'Анализ и моделирование',
  'difficulty': 'easy',
  'condition': 'Демонстрационное синтетическое задание. Между пунктами A, B, C, D и E существуют '
               'дороги с длинами из таблицы. Пустая ячейка означает, что прямой дороги нет. '
               'Найдите длину кратчайшего пути из A в E.\n'
               '\n'
               '|   | A | B | C | D | E |\n'
               '|---|---|---|---|---|---|\n'
               '| A | — | 2 |   |   | 5 |\n'
               '| B | 2 | — | 3 | 4 |   |\n'
               '| C |   | 3 | — | 1 | 2 |\n'
               '| D |   | 4 | 1 | — | 3 |\n'
               '| E | 5 |   | 2 | 3 | — |',
  'answer': '5',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:02',
  'task_number': 2,
  'topic': 'Логические выражения',
  'difficulty': 'easy',
  'condition': 'Демонстрационное синтетическое задание. Для какого варианта истинно выражение (X ∨ '
               '¬X) → (X ∧ ¬X)?\n'
               '\n'
               '1) При X = 0\n'
               '2) При X = 1\n'
               '3) Выражение тождественно ложно\n'
               '4) Выражение тождественно истинно',
  'answer': '3',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:03',
  'task_number': 3,
  'topic': 'Базы данных',
  'difficulty': 'easy',
  'condition': 'Демонстрационное синтетическое задание. В таблице Sales хранятся товары и '
               'проданное количество. Какое число вернёт запрос SELECT SUM(quantity) FROM Sales '
               "WHERE product = 'Клавиатура'?\n"
               '\n'
               '| product | quantity |\n'
               '|---|---:|\n'
               '| Клавиатура | 3 |\n'
               '| Мышь | 4 |\n'
               '| Клавиатура | 2 |\n'
               '| Коврик | 5 |\n'
               '| Мышь | 1 |',
  'answer': '5',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:04',
  'task_number': 4,
  'topic': 'Кодирование и системы счисления',
  'difficulty': 'easy',
  'condition': 'Демонстрационное синтетическое задание. Переведите число 101101₂ из двоичной '
               'системы счисления в десятичную.',
  'answer': '45',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:05',
  'task_number': 5,
  'topic': 'Анализ алгоритмов',
  'difficulty': 'easy',
  'condition': 'Демонстрационное синтетическое задание. Выполните алгоритм и укажите значение s '
               'после завершения: s = 0; for i in range(1, 8): if i делится на 3 без остатка, то s '
               '= s + i, иначе s = s − 1.',
  'answer': '4',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:06',
  'task_number': 6,
  'topic': 'Программирование',
  'difficulty': 'easy',
  'condition': 'Демонстрационное синтетическое задание. Что выведет программа?\n'
               '\n'
               '```python\n'
               'a = 14\n'
               'while a > 1:\n'
               '    if a % 2 == 0:\n'
               '        a //= 2\n'
               '    else:\n'
               '        a -= 1\n'
               'print(a)\n'
               '```',
  'answer': '1',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:07',
  'task_number': 7,
  'topic': 'Кодирование информации',
  'difficulty': 'easy',
  'condition': 'Демонстрационное синтетическое задание. Сообщение DBAC закодировано префиксным '
               'кодом: A — 0, B — 10, C — 110, D — 111. Сколько бит потребуется для кодирования '
               'всего сообщения?',
  'answer': '9',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:08',
  'task_number': 8,
  'topic': 'Комбинаторика и теория вероятностей',
  'difficulty': 'easy',
  'condition': 'Демонстрационное синтетическое задание. В мешке лежат 5 красных и 3 синих шара. '
               'Наугад вынимают два шара подряд без возвращения. Какова вероятность того, что оба '
               'шара красные? Запишите несократимую дробь.',
  'answer': '5/14',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:09',
  'task_number': 9,
  'topic': 'Электронные таблицы',
  'difficulty': 'easy',
  'condition': 'Демонстрационное синтетическое задание. В ячейке C1 записано 5, а в C3 — 7. В C2 '
               'стоит формула =B2*$C$1. Формулу скопировали из C2 в D3. Какое значение получит D3?',
  'answer': '35',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:10',
  'task_number': 10,
  'topic': 'Поиск информации в файловой системе',
  'difficulty': 'easy',
  'condition': 'Демонстрационное синтетическое задание. Маска имени файла имеет вид report_??.txt, '
               'где символ ? заменяет ровно один любой символ. Сколько из перечисленных имён '
               'подходят под маску: report_01.txt, report_ab.txt, report_1.txt, report_123.txt, '
               'report_12.csv, summary_01.txt?',
  'answer': '2',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:11',
  'task_number': 11,
  'topic': 'Кодирование чисел',
  'difficulty': 'medium',
  'condition': 'Демонстрационное синтетическое задание. В восьмиразрядном дополнительном коде '
               'записано число 11110110₂. Какое десятичное целое число представлено этой записью?',
  'answer': '-10',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:12',
  'task_number': 12,
  'topic': 'Алгоритмы для исполнителей',
  'difficulty': 'medium',
  'condition': 'Демонстрационное синтетическое задание. Робот начинает в точке (0, 0), направлен '
               'вправо и выполняет команды: вправо 4 клетки, вверх 3 клетки, влево 2 клетки, вниз '
               '1 клетку. Найдите манхэттенское расстояние от конечной точки до начала координат.',
  'answer': '4',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:13',
  'task_number': 13,
  'topic': 'Информационный объём сообщений',
  'difficulty': 'medium',
  'condition': 'Демонстрационное синтетическое задание. Передаётся одно из 64 равновероятных '
               'сообщений. Каков минимальный объём информации в битах, необходимый для '
               'однозначного кодирования одного сообщения?',
  'answer': '6',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:14',
  'task_number': 14,
  'topic': 'Измерение информации и скорость передачи данных',
  'difficulty': 'medium',
  'condition': 'Демонстрационное синтетическое задание. Файл размером 2 MB передают по каналу со '
               'скоростью 8 Mbit/s. Считайте, что 1 MB = 1 000 000 байт, 1 Mbit = 1 000 000 бит, а '
               '1 байт = 8 бит. За сколько секунд файл будет передан без учёта задержек?',
  'answer': '2',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:15',
  'task_number': 15,
  'topic': 'Алгоритмы с ветвлением',
  'difficulty': 'medium',
  'condition': 'Демонстрационное синтетическое задание. Выполните фрагмент программы: x = 13; if x '
               '% 2 == 0: y = x // 2; else: y = 3*x + 1. Чему равно y после выполнения условия?',
  'answer': '40',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:16',
  'task_number': 16,
  'topic': 'Рекурсивные алгоритмы',
  'difficulty': 'medium',
  'condition': 'Демонстрационное синтетическое задание. Функция задана рекурсивно: f(n) = 1 при n '
               '≤ 1; f(n) = n + f(n − 2) при n > 1. Чему равно f(6)?',
  'answer': '13',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:17',
  'task_number': 17,
  'topic': 'Программирование: циклы и массивы',
  'difficulty': 'medium',
  'condition': 'Демонстрационное синтетическое задание. Напишите программу, которая находит сумму '
               'элементов массива, кратных 3.\n'
               '\n'
               'Входные данные:\n'
               'Первая строка содержит количество элементов n (1 ≤ n ≤ 1000).\n'
               'Вторая строка содержит n целых чисел.\n'
               '\n'
               'Выходные данные:\n'
               'Выведите сумму элементов, кратных 3.\n'
               '\n'
               'Пример:\n'
               'Вход: 5\n'
               '1 3 5 6 9\n'
               'Выход: 18',
  'answer': '18',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:18',
  'task_number': 18,
  'topic': 'Файловая система',
  'difficulty': 'medium',
  'condition': 'Демонстрационное синтетическое задание. В папке project/data находятся три файла '
               'размером 1024, 2048 и 4096 байт. Сколько кибибайт (KiB) занимает их суммарный '
               'объём, если 1 KiB = 1024 байта?',
  'answer': '7',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:19',
  'task_number': 19,
  'topic': 'Электронные таблицы: диаграммы и графики',
  'difficulty': 'medium',
  'condition': 'Демонстрационное синтетическое задание. В электронной таблице для целых x от −3 до '
               '3 вычисляется y = x² − 4, а по данным строится точечная диаграмма. Сколько точек '
               'диаграммы окажется ниже оси Ox?',
  'answer': '3',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:20',
  'task_number': 20,
  'topic': 'Моделирование и перебор параметров',
  'difficulty': 'medium',
  'condition': 'Демонстрационное синтетическое задание. Перебираются целые значения параметра a от '
               '1 до 10 включительно. Сколько значений удовлетворяют одновременно условиям a² < 50 '
               'и число 2a + 1 делится на 3?',
  'answer': '3',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:21',
  'task_number': 21,
  'topic': 'Анализ программ',
  'difficulty': 'hard',
  'condition': 'Демонстрационное синтетическое задание. Что выведет программа?\n'
               '\n'
               '```python\n'
               's = 0\n'
               'for i in range(1, 4):\n'
               '    for j in range(i):\n'
               '        s += i + j\n'
               'print(s)\n'
               '```',
  'answer': '18',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:22',
  'task_number': 22,
  'topic': 'Алгоритмы обработки данных',
  'difficulty': 'hard',
  'condition': 'Демонстрационное синтетическое задание. Алгоритм просматривает строку a12b304c и '
               'складывает все символы, являющиеся десятичными цифрами. Какое значение будет '
               'выведено?',
  'answer': '10',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:23',
  'task_number': 23,
  'topic': 'Программирование: строки и символы',
  'difficulty': 'hard',
  'condition': 'Демонстрационное синтетическое задание. Напишите программу, которая считает '
               'количество гласных a, e, i, o, u без учёта регистра в строке Informatics. Какое '
               'число выведет программа?',
  'answer': '4',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:24',
  'task_number': 24,
  'topic': 'Обработка числовой информации: массивы и сортировка',
  'difficulty': 'hard',
  'condition': 'Демонстрационное синтетическое задание. Напишите программу для массива [8, -1, 5, '
               '3, 0, 5]: найдите второй по величине различный элемент и выведите, сколько раз он '
               'встречается в массиве.',
  'answer': '2',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:25',
  'task_number': 25,
  'topic': 'Программирование: функции и рекурсия',
  'difficulty': 'hard',
  'condition': 'Демонстрационное синтетическое задание. Рекурсивная функция задана так: '
               'popcount(n) = n при n < 2; иначе popcount(n) = (n mod 2) + popcount(n div 2), где '
               'div означает целочисленное деление. Чему равно popcount(13)?',
  'answer': '3',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:26',
  'task_number': 26,
  'topic': 'Обработка данных: перебор и оптимизация',
  'difficulty': 'hard',
  'condition': 'Демонстрационное синтетическое задание. Есть предметы массой 2, 3, 4, 5 и 7 кг и '
               'рюкзак вместимостью 12 кг. Выберите подмножество предметов так, чтобы суммарная '
               'масса не превышала вместимость и была максимальной. Какую массу удастся набрать?',
  'answer': '12',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'},
 {'source': 'mock',
  'external_id': 'mock:ege:27',
  'task_number': 27,
  'topic': 'Программирование: оптимальный алгоритм',
  'difficulty': 'hard',
  'condition': 'Демонстрационное синтетическое задание. Даны интервалы мероприятий (начало, '
               'конец): (1,3), (2,5), (4,6), (6,8), (7,9), (9,10). Мероприятия, у которых конец '
               'одного совпадает с началом другого, можно посещать подряд. Найдите максимальное '
               'количество непересекающихся мероприятий; ожидается алгоритм, работающий за O(n log '
               'n).',
  'answer': '4',
  'solution_draft': None,
  'raw_html': None,
  'parsed_at': '2026-11-28T00:00:00Z'}]
