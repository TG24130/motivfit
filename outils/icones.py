# Dessine les icônes de MotivFit (logo B : haltère vert citron + tracé de pouls corail, fond noir).
# Usage : python outils/icones.py   (écrit dans icones/). Nécessite Pillow.
from pathlib import Path
from PIL import Image, ImageDraw

FOND, CITRON, CORAIL = (14, 15, 18), (212, 255, 58), (255, 138, 102)
SUR = 4  # sur-échantillonnage pour des bords lisses
DOSSIER = Path(__file__).resolve().parent.parent / 'icones'


def dessiner(taille, marge=1.0):
    """Dessin prévu sur une grille de 120 ; marge < 1 réduit le logo (icône « maskable »)."""
    n = taille * SUR
    im = Image.new('RGB', (n, n), FOND)
    d = ImageDraw.Draw(im)
    k = n / 120 * marge
    o = n * (1 - marge) / 2
    p = lambda x, y: (o + x * k, o + y * k)

    def rect(x, y, w, h, r):
        d.rounded_rectangle([p(x, y), p(x + w, y + h)], radius=r * k, fill=CITRON)

    # Haltère
    rect(18, 34, 12, 34, 4); rect(90, 34, 12, 34, 4)
    rect(30, 41, 8, 20, 3); rect(82, 41, 8, 20, 3)
    rect(38, 48, 44, 6, 0)
    # Pouls (traits arrondis aux bouts et aux angles)
    pts = [p(*q) for q in [(16, 88), (44, 88), (51, 76), (60, 98), (68, 82), (73, 88), (104, 88)]]
    e = 5 * k
    d.line(pts, fill=CORAIL, width=round(e), joint='curve')
    for x, y in pts:
        d.ellipse([x - e / 2, y - e / 2, x + e / 2, y + e / 2], fill=CORAIL)
    return im.resize((taille, taille), Image.LANCZOS)


if __name__ == '__main__':
    dessiner(512).save(DOSSIER / 'icone-512.png', optimize=True)
    dessiner(192).save(DOSSIER / 'icone-192.png', optimize=True)
    dessiner(180).save(DOSSIER / 'apple-touch-icon.png', optimize=True)
    dessiner(512, 0.8).save(DOSSIER / 'icone-maskable-512.png', optimize=True)
    print('icônes écrites dans', DOSSIER)
