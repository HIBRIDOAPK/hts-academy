"""Read the rendered QR, independently of the app's encoder.
Requires Python with pymupdf, Pillow and zxing-cpp on PYTHONPATH.
The PDF and its code stay in memory, never in an evidence file.
"""
import sys

import pymupdf
from PIL import Image
import zxingcpp

with pymupdf.open(stream=sys.stdin.buffer.read(), filetype='pdf') as pdf:
    if len(pdf) != 1:
        raise ValueError('Expected one page')
    page = pdf[0]
    if 'SIN VALIDEZ' not in page.get_text():
        raise ValueError('Missing test label')
    pix = page.get_pixmap(dpi=300, colorspace=pymupdf.csRGB, alpha=False)
    result = zxingcpp.read_barcode(Image.frombytes('RGB', (pix.width, pix.height), pix.samples))
    if not result or result.format != zxingcpp.BarcodeFormat.QRCode:
        raise ValueError('QR not readable')
    sys.stdout.write(result.text)
