#!/usr/bin/env python3
"""Key out the near-black background of a generated standee to transparency.

Usage: python3 key_standee.py <input.png> <output.png> [--verify-only]
Method (same as the v2/v3 standee pipeline): flood-fill from the four
corners through near-black pixels (luminance threshold), set those to
alpha 0, feather the edge with a 1px Gaussian blur, save as RGBA PNG
resized to 512x512. Portraits are NOT keyed (opaque JPG).
Verification rule (assets/TRANSPARENCY_CHECK.txt): all four corner pixels
alpha 0, and the subject centre opaque (opaque fraction > 5% in the
central quarter of the subject bounding box).
"""
import sys
from PIL import Image, ImageDraw, ImageFilter


def key_out(src, dst, size=512):
    im = Image.open(src).convert('RGBA')
    # Fit into a square canvas, centered, preserving aspect.
    im.thumbnail((size, size), Image.LANCZOS)
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    canvas.paste(im, ((size - im.width) // 2, (size - im.height) // 2))
    im = canvas

    gray = im.convert('L')
    # Flood-fill a COPY of the grayscale image from each corner through
    # near-black pixels (thresh 40): connected background becomes 0.
    flooded = gray.copy()
    for seed in [(0, 0), (size - 1, 0), (0, size - 1), (size - 1, size - 1)]:
        ImageDraw.floodfill(flooded, seed, 0, thresh=40)
    mask = flooded.point(lambda v: 0 if v == 0 else 255)
    # Fallback: if the flood found almost no background (non-uniform or
    # lighter backdrop), fall back to a plain luminance threshold.
    transparent_frac = sum(1 for v in mask.getdata() if v == 0) / (size * size)
    if transparent_frac < 0.10:
        mask = gray.point(lambda v: 0 if v < 55 else 255)
    # Feather the edge by 1px so the cutout is not hard.
    mask = mask.filter(ImageFilter.GaussianBlur(1))
    im.putalpha(mask)
    im.save(dst, 'PNG')
    return dst


def verify(path):
    im = Image.open(path)
    if im.mode != 'RGBA':
        return False, f'mode {im.mode}, expected RGBA'
    w, h = im.size
    corners = [im.getpixel((0, 0))[3], im.getpixel((w - 1, 0))[3],
               im.getpixel((0, h - 1))[3], im.getpixel((w - 1, h - 1))[3]]
    if any(a != 0 for a in corners):
        return False, f'corner alpha {corners}, expected all 0'
    # Subject centre: opaque fraction in the central quarter of the bbox of opaque pixels.
    alpha = im.split()[3]
    bbox = alpha.getbbox()
    if not bbox:
        return False, 'fully transparent'
    cx0 = bbox[0] + (bbox[2] - bbox[0]) // 4
    cy0 = bbox[1] + (bbox[3] - bbox[1]) // 4
    cx1 = bbox[2] - (bbox[2] - bbox[0]) // 4
    cy1 = bbox[3] - (bbox[3] - bbox[1]) // 4
    region = alpha.crop((cx0, cy0, cx1, cy1))
    px = list(region.getdata())
    opaque = sum(1 for a in px if a > 128) / max(1, len(px))
    if opaque <= 0.05:
        return False, f'centre opaque fraction {opaque:.2%}, expected > 5%'
    return True, f'corner_alpha={corners} centre_opaque={opaque:.0%} PASS'


if __name__ == '__main__':
    if len(sys.argv) < 3:
        print('usage: key_standee.py <input.png> <output.png> [--verify-only]')
        sys.exit(2)
    src, dst = sys.argv[1], sys.argv[2]
    if '--verify-only' not in sys.argv:
        key_out(src, dst)
    ok, msg = verify(dst)
    print(f'{dst}: {msg}')
    sys.exit(0 if ok else 1)
