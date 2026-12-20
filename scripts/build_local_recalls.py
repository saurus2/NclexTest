#!/usr/bin/env python3
"""Build .nclex-local-recalls.json for the dev-only 기출 모음 page.

Inputs (all local, never committed):
  local-recalls/*.txt                  exam-taker recall posts, named "YYYY-MM-DD 장소.txt"
  --archive-text  text of "NCLEX 최신 기출 아카이브.pdf"  (months per item)
  --quick-text    text of a "NCLEX_복기_예상문제_MMDD…퀵리" PDF (Q lines)
Extract PDF text first with:  swiftc -O scripts/extract_pdf_text.swift -o /tmp/pdftext && /tmp/pdftext in.pdf out.txt
Recalled exam content must stay on this machine (NCSBN candidate rules).
"""
import argparse, hashlib, json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP = re.compile(r'(나렉|0720|기억이|추천|죄송|공부)')
MONTH = re.compile(r'(\d{1,2})월')
ARCHIVE_CATEGORIES = ['심혈관계', '호흡기계', '신경계', '내분비/대사', '소화기계', '비뇨기/신장', '혈액/종양', '여성건강', '모성간호',
                      '신생아 간호', '아동간호', 'BMI', '정신간호', '감염관리', '근골격/피부/상처', '감각기관', '우선순위/위임/리더십',
                      '지역사회/건강증진', '윤리/법', '안전/기타', 'NGN']


def make_id(*parts):
    return hashlib.sha1('|'.join(parts).encode()).hexdigest()[:12]


def split_topics(line):
    out, depth, cur = [], 0, ''
    for ch in line:
        depth += ch == '('
        depth -= ch == ')'
        if ch == ',' and depth == 0:
            out.append(cur); cur = ''
        else:
            cur += ch
    return [part.strip() for part in out + [cur] if part.strip()]


def parse_post(path):
    match = re.match(r'(\d{4}-\d{2}-\d{2})\s*(.*)', path.stem)
    date, place = (match.group(1), match.group(2).strip()) if match else (None, path.stem)
    items, ngn = [], False
    lines = [line.strip() for line in path.read_text().splitlines() if line.strip()]
    for line in lines[1:]:
        if SKIP.search(line):
            continue
        if 'NGN' in line and len(line) <= 8:
            ngn = True
            continue
        for topic in (split_topics(line) if ngn else [line]):
            items.append({'title': topic, 'tag': 'NGN' if ngn else None})
    source = f'{place} 복기 글'.strip()
    return [{'id': make_id(path.name, item['title']), 'source': source, 'date': date, 'place': place or None,
             'title': item['title'], 'category': item['tag'] or '복기 주제'} for item in items]


def parse_archive(text):
    lines = [line.strip() for line in text.splitlines()]
    items, category = [], None
    for index, line in enumerate(lines):
        header = re.match(r'^(.+?) (\d+)$', line)
        if header and header.group(1) in ARCHIVE_CATEGORIES:
            category = header.group(1)
            continue
        if not line.startswith('원문·'):
            continue
        prev = lines[index - 1]
        title_lines = [prev]
        if re.fullmatch(r'(N\s*)?((\d{1,2}월)\s*)+', prev) or prev == 'N':
            title_lines.insert(0, lines[index - 2])
        title = ' '.join(title_lines)
        months = sorted({int(month) for month in MONTH.findall(title)})
        title = re.sub(r'\s*(\d{1,2}월\s*)+$', '', MONTH.sub(lambda m: m.group(0), title)).strip()
        title = re.sub(r'(\s+\d{1,2}월)+\s*$', '', title)
        title = re.sub(r'\s+N$', '', title).strip()
        if not title or title.startswith('==='):
            continue
        for month in months or [None]:
            date = f'2026-{month:02d}' if month else None
            items.append({'id': make_id('archive', title, str(date)), 'source': '최신 기출 아카이브', 'date': date,
                          'place': None, 'title': title, 'category': category or '기타'})
    return items


def parse_quick(text, date):
    flat = re.sub(r'\n(?!Q\d+ |[A-F]\. |\d+\.\s|PART )', '', text)
    items, category = [], None
    for line in flat.splitlines():
        section = re.match(r'^(?:\d+\.\s*)?(.+?) (\d+)문제$', line.strip())
        if section:
            category = section.group(1).strip()
        match = re.match(r'^Q(\d+) \d{1,2}/\d{1,2} (\S+) 퀵리\s*(SATA|NGN|정리·서술)?\s*(.*)', line)
        if match:
            title = re.sub(r'\s+', ' ', match.group(4)).strip()
            items.append({'id': make_id('quick', date, match.group(1)), 'source': f'{match.group(2)} 퀵리 복기 예상문제',
                          'date': date, 'place': match.group(2), 'title': f'Q{match.group(1)} {title}'[:160],
                          'category': (category or '기타') + (f' · {match.group(3)}' if match.group(3) else '')})
    return items


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--archive-text')
    parser.add_argument('--quick-text', action='append', default=[], help='path=YYYY-MM-DD')
    args = parser.parse_args()
    items = []
    for path in sorted((ROOT / 'local-recalls').glob('*.txt')):
        items += parse_post(path)
    if args.archive_text:
        items += parse_archive(Path(args.archive_text).read_text())
    for spec in args.quick_text:
        path, date = spec.rsplit('=', 1)
        items += parse_quick(Path(path).read_text(), date)
    seen, unique = set(), []
    for item in items:
        if item['id'] not in seen:
            seen.add(item['id']); unique.append(item)
    out = ROOT / '.nclex-local-recalls.json'
    out.write_text(json.dumps({'items': unique}, ensure_ascii=False, indent=1))
    out.chmod(0o600)
    by_source = {}
    for item in unique:
        by_source[item['source']] = by_source.get(item['source'], 0) + 1
    print(len(unique), by_source)


if __name__ == '__main__':
    main()
