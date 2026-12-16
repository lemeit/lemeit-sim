"""Genera los íconos de las aplicaciones instalables de SimProX.

- SimProX Online (PWA): redondea las esquinas de site/assets/pwa-icon-192.png y
  pwa-icon-512.png con el mismo radio que el ícono de Desktop (rx 42 de 192).
  El ícono maskable queda cuadrado: el sistema operativo le aplica su máscara.
- SimProX Desktop: parte de site/assets/icon-512.png, redondea las esquinas y
  agrega la insignia «Desktop» en azul pizarra (#3d5a80), el color de Desktop
  en la portada y en el editor. No verde (es Online) ni óxido (parece alerta).
  Escribe desktop/assets/icon-desktop-512.png, los PNG del tema hicolor de
  Debian y desktop/assets/icon-desktop.ico.

Uso: python3 tools/generar-iconos-app.py  (requiere Pillow).
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site" / "assets"
DESKTOP = ROOT / "desktop" / "assets"
RADIUS = 42 / 192  # mismo redondeo que site/assets/favicon.svg y site/favicon.ico
SS = 4  # supermuestreo para bordes suaves
DESKTOP_COLOR = "#3d5a80"
FONT = Path("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf")
ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]
HICOLOR_SIZES = [48, 64, 128, 256, 512]
BADGE_MIN = 0  # la insignia va en todos los tamaños, también en la barra de tareas (16 a 32 px), como en Online


def rounded_mask(size):
    big = Image.new("L", (size * SS, size * SS), 0)
    ImageDraw.Draw(big).rounded_rectangle(
        (0, 0, size * SS - 1, size * SS - 1), radius=round(size * SS * RADIUS), fill=255
    )
    return big.resize((size, size), Image.LANCZOS)


def round_corners(img):
    img = img.convert("RGBA")
    alpha = Image.new("L", img.size, 0)
    alpha.paste(img.getchannel("A"), mask=rounded_mask(img.width))
    img.putalpha(alpha)
    return img


def with_badge(base, text, color):
    """Insignia con la geometría de la de Online (512 px: alto 76, borde derecho 486, arriba 28)."""
    size = 512
    img = base.convert("RGBA").resize((size * SS, size * SS), Image.LANCZOS)
    draw = ImageDraw.Draw(img)
    font = ImageFont.truetype(str(FONT), 50 * SS)
    left, top, right, bottom = draw.textbbox((0, 0), text, font=font)
    pad, height, x1, y0 = 24 * SS, 76 * SS, 486 * SS, 28 * SS
    x0 = x1 - (right - left) - 2 * pad
    draw.rounded_rectangle((x0, y0, x1, y0 + height), radius=height // 2, fill=color)
    cap_top, cap_bottom = draw.textbbox((0, 0), "D", font=font)[1::2]
    ty = y0 + (height - (cap_bottom - cap_top)) / 2 - cap_top
    draw.text((x0 + pad - left, ty), text, font=font, fill="white")
    return img.resize((size, size), Image.LANCZOS)


def main():
    for name in ("pwa-icon-192.png", "pwa-icon-512.png"):
        path = SITE / name
        img = Image.open(path).convert("RGBA")
        if img.getpixel((0, 0))[3] == 0:
            continue  # ya redondeado: volver a aplicar la máscara afinaría el borde
        round_corners(img).save(path, optimize=True)

    plain = Image.open(SITE / "icon-512.png").convert("RGBA")
    tagged = round_corners(with_badge(plain, "Desktop", DESKTOP_COLOR))
    small = round_corners(plain)
    DESKTOP.mkdir(parents=True, exist_ok=True)
    tagged.save(DESKTOP / "icon-desktop-512.png", optimize=True)
    for n in HICOLOR_SIZES:
        if n != 512:
            tagged.resize((n, n), Image.LANCZOS).save(DESKTOP / f"icon-desktop-{n}.png", optimize=True)
    frames = [(tagged if n >= BADGE_MIN else small).resize((n, n), Image.LANCZOS) for n in ICO_SIZES]
    frames[-1].save(
        DESKTOP / "icon-desktop.ico", format="ICO",
        sizes=[(n, n) for n in ICO_SIZES], append_images=frames[:-1],
    )


if __name__ == "__main__":
    main()
