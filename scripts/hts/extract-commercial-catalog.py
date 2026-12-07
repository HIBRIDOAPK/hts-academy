"""Extract customer-facing data and original images from the 327-model PDF."""

import argparse
import hashlib
import io
import json
import re
from collections import Counter
from decimal import Decimal
from pathlib import Path

import pymupdf
from PIL import Image


def page_lines(page):
    for block in page.get_text('dict', flags=pymupdf.TEXTFLAGS_TEXT)['blocks']:
        for line in block.get('lines', []):
            spans = line['spans']
            yield (
                line['bbox'][0], line['bbox'][1],
                ''.join(span['text'] for span in spans).strip(),
                max(span['size'] for span in spans),
                any('Bold' in span['font'] for span in spans),
            )


SIGNALS = {
    'technology': {'Wi-Fi': r'\bwi[ -]?fi\b', 'PoE': r'\bpoe(?:\+)?\b', '4G': r'\b4g\b',
                   'IP': r'\b(?:c[aá]mara|red)\s+ip\b|^\s*ip\s*[·/]',
                   'Analógica': r'\banal[oó]gic[ao]\b|\bhd.tvi\b|\bahd\b'},
    'features': {'PTZ': r'\bptz\b', 'Audio bidireccional': r'\b(?:audio|voz)\s+bidireccional\b',
                 'Micrófono': r'\bmicr[oó]fono\s+(?:integrado|incorporado)\b',
                 'Visión nocturna a color': r'\b(?:visi[oó]n|imagen)\s+nocturna\s+a\s+color\b',
                 'Batería': r'\bbater[ií]a\b', 'Panel solar': r'\bpanel\s+solar\b'},
}


def product(page, lines, anchor, category, images):
    x, y, code, *_ = anchor
    right = x > page.rect.width / 2
    card = [line for line in lines if (line[0] > page.rect.width / 2) == right
            and y - 5 <= line[1] < y + 335]
    brand, = [line[2] for line in card if abs(line[1] - y) < 5 and line[2] != code]
    price_start, = [line[1] for line in card if line[2].startswith('PRECIO FINAL')]
    price, = [line[2] for line in card if re.fullmatch(r'US\$\s*[\d,.]+', line[2])]
    pen, = [line[2] for line in card if line[2].startswith('S/')]
    if pen != 'S/ consultar':
        raise ValueError(f'{code}: review the printed PEN price before publishing')
    middle = [line for line in card if y + 5 < line[1] < price_start]
    model = max((line for line in middle if line[4] and not line[2].startswith('Ideal:')), key=lambda line: line[3])
    subcategory, = [line[2] for line in middle if line[4] and line != model and abs(line[1] - model[1]) < 35]
    description = ' '.join(line[2] for line in sorted(middle, key=lambda item: item[1]) if not line[4])
    environment = next((line[2] for line in middle if line[4] and re.match(r'^(?:INTERIOR|EXTERIOR)\b', line[2])), '')
    recommended = next((line[2].removeprefix('Ideal:').strip() for line in middle if line[2].startswith('Ideal:')), '')
    site = 'both' if 'INTERIOR' in environment and 'EXTERIOR' in environment else (
        'indoor' if 'INTERIOR' in environment else 'outdoor' if 'EXTERIOR' in environment else None)

    # Each card has one image layer, identified by the center of its placement.
    original, = [img for img in images if ((img['bbox'][0] + img['bbox'][2]) / 2 > page.rect.width / 2) == right
                 and y - 12 <= (img['bbox'][1] + img['bbox'][3]) / 2 < price_start]
    raw = page.parent.extract_image(original['xref'])['image']
    with Image.open(io.BytesIO(raw)) as source:
        source.thumbnail((560, 560), Image.Resampling.LANCZOS)
        encoded = io.BytesIO()
        source.convert('RGB').save(encoded, format='WEBP', quality=83, method=4)
    content = encoded.getvalue()
    image = f'{code.lower()}-{hashlib.sha256(content).hexdigest()[:12]}.webp'

    return {
        'code': code, 'brand': brand, 'model': model[2], 'category': category,
        'subcategory': subcategory, 'description': description, 'installation': environment or None,
        'recommended': recommended or None, 'site': site, 'image_path': image,
        'price_usd': str(Decimal(price.removeprefix('US$').strip().replace(',', ''))),
        **{field: [label for label, pattern in terms.items()
                   if re.search(pattern, f'{subcategory} {description}', re.I)]
           for field, terms in SIGNALS.items()},
    }, content


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()

    products, images = [], {}
    with pymupdf.open(args.source) as document:
        for page in document:
            lines = list(page_lines(page))
            anchors = [line for line in lines if re.fullmatch(r'HT-\d{3}', line[2])]
            if not anchors:
                continue
            category, = [line[2].split(' / ', 1)[1] for line in lines if re.match(r'^SECCIÓN \d{2} / ', line[2])]
            image_info = page.get_image_info(xrefs=True)
            for anchor in anchors:
                row, picture = product(page, lines, anchor, category, image_info)
                products.append(row)
                images[row['image_path']] = picture

    if {p['code'] for p in products} != {f'HT-{n:03}' for n in range(1, 328)} or len(products) != 327:
        raise ValueError('The PDF did not produce exactly the 327 distinct catalog codes')
    args.output.mkdir()
    (args.output / 'catalog.json').write_text(json.dumps(products, ensure_ascii=False, indent=2), encoding='utf-8')
    for name, picture in images.items():
        (args.output / name).write_bytes(picture)
    print(json.dumps({'products': len(products), 'images': len(images), 'image_bytes': sum(map(len, images.values())),
                      'categories': dict(Counter(p['category'] for p in products))}, ensure_ascii=False))


if __name__ == '__main__':
    main()
