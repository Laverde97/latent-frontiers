"""SVG figures for the atlas (stdlib only). Every SVG has <title>/<desc> and is XML-validated.

Static figures are written to ../../images/<name>-<lang>.svg by write_all(); the clickable map is
returned as an inline SVG string by map_svg() so its links can be relative to the calling page.
Basemap: Natural Earth 1:110m country outlines (public domain), data/basemap.json.
"""
import json
import math
import xml.etree.ElementTree as ET
from html import escape
from common import DATA, POST, RESEARCH

INK, MUTED, GRID, SURFACE = '#1a1a1a', '#5b6472', '#dfe3e8', '#ffffff'
REGION_COLOR = {'latam': '#b8500f', 'continental-europe': '#257de0', 'ireland': '#2a7a4b', 'uk': '#6b4fa0'}
RAMP = ['#f3f5f8', '#1d4e89']
FONT = 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif'
OUT = POST / 'images'


def T(x, y, s, size=13, fill=INK, anchor='start', weight=None, extra=''):
    w = f' font-weight="{weight}"' if weight else ''
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" '
            f'text-anchor="{anchor}"{w}{extra}>{escape(str(s))}</text>')


def svg(w, h, title, desc, body, cls=''):
    c = f' class="{cls}"' if cls else ''
    s = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h:.0f}" role="img"{c} '
         f'aria-labelledby="t d"><title id="t">{escape(title)}</title><desc id="d">{escape(desc)}</desc>'
         f'<rect width="{w}" height="{h:.0f}" fill="{SURFACE}"/><g font-family="{FONT}">{"".join(body)}</g></svg>')
    ET.fromstring(s)
    return s


def save(name, s):
    OUT.mkdir(exist_ok=True)
    (OUT / f'{name}.svg').write_text(s + '\n', encoding='utf-8')


def short(g, n=30):
    s = g['short'] if g.get('short') else g['name']
    return s if len(s) <= n else s[:n - 1] + '…'


# ---------------------------------------------------------------- map
def _basemap():
    return json.loads((RESEARCH / 'data' / 'basemap.json').read_text(encoding='utf-8'))


def map_svg(groups, lang, href):
    """Two panels (Latin America; Europe incl. Ireland and UK). Markers link to href(g)."""
    es = lang == 'es'
    rings = _basemap()
    W = 920
    panels = [('latam', ((-118, -34, -56, 33), (10, 40, 330, 520)), 'Latinoamérica' if es else 'Latin America'),
              ('europe', ((-11, 31, 35, 62), (360, 40, 550, 520)), 'Europa, Irlanda y Reino Unido' if es else 'Europe, Ireland and the United Kingdom')]
    body = []
    sel = [g for g in groups if g.get('selected')]
    for pi, (key, ((lon0, lon1, lat0, lat1), (px, py, pw, ph)), label) in enumerate(panels):
        k = math.cos(math.radians((lat0 + lat1) / 2))
        sc = min(pw / ((lon1 - lon0) * k), ph / (lat1 - lat0))
        ox = px + (pw - (lon1 - lon0) * k * sc) / 2
        oy = py + (ph - (lat1 - lat0) * sc) / 2

        def pr(lon, lat):
            return ox + (lon - lon0) * k * sc, oy + (lat1 - lat) * sc
        body.append(T(px, 26, label, 15, weight=600))
        body.append(f'<clipPath id="mc{pi}"><rect x="{px}" y="{py}" width="{pw}" height="{ph}"/></clipPath>')
        d = ''.join('M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in (pr(*p) for p in r)) + 'Z' for r in rings
                    if any(lon0 - 20 < p[0] < lon1 + 20 and lat0 - 15 < p[1] < lat1 + 15 for p in r))
        body.append(f'<g clip-path="url(#mc{pi})"><rect x="{px}" y="{py}" width="{pw}" height="{ph}" fill="#f4f7fb"/>'
                    f'<path d="{d}" fill="#e3e7ec" stroke="#ffffff" stroke-width="0.7"/></g>')
        members = [g for g in sel if (g['region'] == 'latam') == (key == 'latam')]
        placed = []
        for g in sorted(members, key=lambda g: (g['region'], g['rank'] or 99)):
            if g.get('lat') is None or g.get('lon') is None:
                continue
            x, y = pr(float(g['lon']), float(g['lat']))
            # simple de-overlap: push markers that collide
            for _ in range(12):
                hit = next(((a, b) for a, b in placed if (a - x) ** 2 + (b - y) ** 2 < 15 ** 2), None)
                if not hit:
                    break
                ang = math.atan2(y - hit[1], x - hit[0]) if (x, y) != hit else len(placed)
                x, y = hit[0] + 15.5 * math.cos(ang), hit[1] + 15.5 * math.sin(ang)
            placed.append((x, y))
            name = f"{g['name']} — {g['institution']}, {g['city']}"
            body.append(f'<g class="atlas-pin" role="link" tabindex="0" data-href="{escape(href(g))}" aria-label="{escape(name)}"><title>{escape(name)}</title>'
                        f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7.5" fill="{REGION_COLOR[g["region"]]}" stroke="#fff" stroke-width="1.6"/>'
                        f'{T(x, y + 3.6, g["rank"], 9.5, "#ffffff", "middle", 700)}</g>')
    # legend
    lx, ly = 10, 585
    for i, (r, c) in enumerate(REGION_COLOR.items()):
        lab = {'latam': ('Latinoamérica', 'Latin America'), 'continental-europe': ('Europa continental', 'Continental Europe'),
               'ireland': ('Irlanda', 'Ireland'), 'uk': ('Reino Unido', 'United Kingdom')}[r][0 if es else 1]
        x = lx + i * 190
        body.append(f'<circle cx="{x + 7}" cy="{ly - 4}" r="6.5" fill="{c}"/>' + T(x + 19, ly, lab, 13))
    body.append(T(10, ly + 22, ('El número es la posición dentro de su región. Las ubicaciones son aproximadas (ciudad).' if es else
                                'The number is the rank within its region. Locations are approximate (city level).'), 12, MUTED))
    title = 'Mapa de los 40 grupos seleccionados' if es else 'Map of the 40 selected groups'
    desc = ('Mapa con dos paneles: Latinoamérica y Europa (incluidos Irlanda y Reino Unido). Cada punto enlaza a la ficha del grupo.' if es else
            'Two-panel map: Latin America and Europe (including Ireland and the UK). Each marker links to the group page.')
    return svg(W, ly + 34, title, desc, body, 'atlas-map-svg')


# ---------------------------------------------------------------- score bars
def scores_svg(groups, lang):
    es = lang == 'es'
    regions = ['latam', 'continental-europe', 'ireland', 'uk']
    labels = {'latam': ('Latinoamérica', 'Latin America'), 'continental-europe': ('Europa continental', 'Continental Europe'),
              'ireland': ('Irlanda', 'Ireland'), 'uk': ('Reino Unido', 'United Kingdom')}
    W, colw, rowh, top = 1000, 490, 22, 40
    body = []
    maxrows = 10
    for i, r in enumerate(regions):
        x0 = 10 + (i % 2) * (colw + 10)
        y0 = top + (i // 2) * (maxrows * rowh + 70)
        body.append(T(x0, y0 - 12, labels[r][0 if es else 1], 15, weight=600))
        members = sorted([g for g in groups if g['region'] == r and g.get('selected')], key=lambda g: g['rank'])
        if not members:
            body.append(T(x0, y0 + 20, 'Pendiente de puntuación' if es else 'Scoring pending', 13, MUTED))
            continue
        bx, bw = x0 + 200, colw - 250
        for t in (0, 50, 100):
            xx = bx + bw * t / 100
            body.append(f'<line x1="{xx:.1f}" y1="{y0}" x2="{xx:.1f}" y2="{y0 + maxrows * rowh}" stroke="{GRID}"/>')
            body.append(T(xx, y0 + maxrows * rowh + 14, t, 11, MUTED, 'middle'))
        for j, g in enumerate(members):
            y = y0 + j * rowh
            body.append(T(bx - 8, y + 15, f"{g['rank']}. {short(g, 28)}", 12, INK, 'end'))
            col = REGION_COLOR[r]
            lo = g.get('lower_bound') if g.get('lower_bound') is not None else g['score']
            up = g.get('upper_bound') if g.get('upper_bound') is not None else g['score']
            # solid = evidence-backed (lower bound); hatched = share coming only from redistributing missing weights
            body.append(f'<rect x="{bx}" y="{y + 4}" width="{bw * lo / 100:.1f}" height="13" rx="2" fill="{col}"/>')
            if g['score'] - lo > 0.05:
                body.append(f'<rect x="{bx + bw * lo / 100:.1f}" y="{y + 4}" width="{bw * (g["score"] - lo) / 100:.1f}" height="13" '
                            f'fill="url(#hatch-{r})" stroke="{col}" stroke-width="0.8"/>')
            if up - g['score'] > 0.05:
                ux = bx + bw * up / 100
                sx = bx + bw * g['score'] / 100
                body.append(f'<line x1="{sx:.1f}" y1="{y + 10.5}" x2="{ux:.1f}" y2="{y + 10.5}" stroke="{INK}" stroke-width="1"/>'
                            f'<line x1="{ux:.1f}" y1="{y + 6}" x2="{ux:.1f}" y2="{y + 15}" stroke="{INK}" stroke-width="1"/>')
            lab = f"{g['score']:.0f}" + (f"  NA: {g['na'].replace(';', ', ')}" if g.get('na') else '')
            body.append(T(bx + bw * max(up, g['score']) / 100 + 5, y + 15, lab, 11, INK))
    h = top + 2 * (maxrows * rowh + 70) + 6
    defs = ''.join(f'<pattern id="hatch-{r}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
                   f'<rect width="5" height="5" fill="#ffffff"/><line x1="0" y1="0" x2="0" y2="5" stroke="{c}" stroke-width="2.2"/></pattern>'
                   for r, c in REGION_COLOR.items())
    body.insert(0, f'<defs>{defs}</defs>')
    body.append(T(10, h - 22, ('Tramo sólido: puntuación respaldada por evidencia (cota inferior, criterios sin verificar = 0). Tramo rayado: aporte que solo proviene de redistribuir el peso de los criterios sin verificar.' if es else
                               'Solid segment: evidence-backed score (lower bound, unverified criteria = 0). Hatched segment: contribution that comes only from redistributing the weight of unverified criteria.'), 11, MUTED))
    body.append(T(10, h - 6, ('Bigote: cota superior (criterios sin verificar = 5). NA: criterios sin verificar; no equivalen a ausencia confirmada.' if es else
                              'Whisker: upper bound (unverified criteria = 5). NA: unverified criteria, not confirmed absence.'), 11, MUTED))
    title = 'Puntuación de afinidad por región' if es else 'Affinity score by region'
    desc = ('Diez grupos seleccionados por región con su puntuación ponderada y cota inferior.' if es else
            'Ten selected groups per region with weighted score and lower bound.')
    return svg(W, h, title, desc, body)


# ---------------------------------------------------------------- heatmaps
def matrix_svg(groups, lang, key, cats, title, desc):
    es = lang == 'es'
    sel = sorted([g for g in groups if g.get('selected')],
                 key=lambda g: (['latam', 'continental-europe', 'ireland', 'uk'].index(g['region']), g['rank']))
    left, top, cw, rh = 230, 150, 44, 17
    W = left + cw * len(cats) + 20
    body = []
    for j, (k, les, len_) in enumerate(cats):
        x = left + j * cw + cw / 2
        body.append(T(x, top - 8, les if es else len_, 11.5, INK, 'start',
                      extra=f' transform="rotate(-50 {x:.1f} {top - 8:.1f})"'))
    for i, g in enumerate(sel):
        y = top + i * rh
        body.append(f'<rect x="4" y="{y + 3}" width="6" height="{rh - 6}" fill="{REGION_COLOR[g["region"]]}"/>')
        body.append(T(left - 8, y + 12.5, short(g, 34), 11, INK, 'end'))
        for j, (k, _, _) in enumerate(cats):
            on = k in g.get(key, [])
            body.append(f'<rect x="{left + j * cw + 1}" y="{y + 1}" width="{cw - 2}" height="{rh - 2}" '
                        f'fill="{RAMP[1] if on else "url(#nd)"}"><title>{"detectado" if (on and es) else ("detected" if on else ("no detectado en la muestra cribada" if es else "not detected in the screened sample"))}</title></rect>')
    h = top + len(sel) * rh + 52
    body.insert(0, f'<defs><pattern id="nd" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="{RAMP[0]}"/>'
                   f'<circle cx="3" cy="3" r="0.9" fill="#9aa4b2"/></pattern></defs>')
    body.append(T(10, h - 24, ('Celda oscura: categoría detectada en los artículos verificados del cribado (clasificación automática por palabras clave sobre título y resumen).' if es else
                               'Dark cell: category detected in the verified screening papers (automatic keyword classification of titles and abstracts).'), 11, MUTED))
    body.append(T(10, h - 8, ('Celda punteada: no detectada en la muestra cribada. Es información faltante, no ausencia confirmada del tema en el grupo.' if es else
                              'Dotted cell: not detected in the screened sample. This is missing information, not confirmed absence of the topic in the group.'), 11, MUTED))
    return svg(W, h, title, desc, body)


def write_all(groups, tax):
    for lang in ('es', 'en'):
        es = lang == 'es'
        save(f'scores-{lang}', scores_svg(groups, lang))
        for key, tk, t_es, t_en in (('modalities', 'modality', 'Grupos y modalidades de imagen', 'Groups and imaging modalities'),
                                    ('cancers', 'cancer', 'Grupos y tipos de cáncer', 'Groups and cancer types'),
                                    ('methods', 'method', 'Grupos y metodologías', 'Groups and methods')):
            title = t_es if es else t_en
            desc = (f'Matriz de los grupos seleccionados frente a categorías de {tk}.' if es else
                    f'Matrix of the selected groups against {tk} categories.')
            save(f'heat-{tk}-{lang}', matrix_svg(groups, lang, key, tax[tk], title, desc))
