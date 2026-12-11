"""Generate every figure of the article, in Spanish and English, from ../data (stdlib only).

Output: ../../images/<name>-<es|en>.svg and ../../images/cover.svg.
data/basemap.json holds Natural Earth 1:110m country outlines (public domain).
"""
import csv
import json
import sys
import urllib.request
import xml.etree.ElementTree as ET
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA, OUT = ROOT / 'data', ROOT.parent / 'images'
INK, MUTED, GRID, SURFACE = '#191919', '#595959', '#dddddd', '#ffffff'
BLUE, ORANGE, GREY = '#257de0', '#b8500f', '#8a8a8a'
RAMP = ['#f2f5f9', '#dbe9fb', '#b3d1f6', '#85b5ee', '#4f94e4', '#1b63b5']
REGIONS = ['Europe', 'Latin America']
CRITERIA = ['relevance', 'publications', 'clinical', 'recent', 'innovation', 'collaboration', 'open_science']
BASEMAP_URL = ('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
               'ne_110m_admin_0_countries.geojson')

T = {
    'es': {'Europe': 'Europa', 'Latin America': 'América Latina', 'nd': 's. d.'},
    'en': {'Europe': 'Europe', 'Latin America': 'Latin America', 'nd': 'n/a'},
}


def read(name):
    with open(DATA / name, newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


def text(x, y, s, size=15, fill=INK, anchor='start', weight=None, rotate=None):
    extra = f' font-weight="{weight}"' if weight else ''
    if rotate:
        extra += f' transform="rotate({rotate} {x} {y})"'
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" text-anchor="{anchor}"{extra}>{escape(str(s))}</text>'


def rect(x, y, w, h, fill, rx=3, stroke=None):
    s = f' stroke="{stroke}"' if stroke else ''
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" fill="{fill}"{s}/>'


def line(x1, y1, x2, y2, stroke=GRID, width=1, dash=None):
    d = f' stroke-dasharray="{dash}"' if dash else ''
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{stroke}" stroke-width="{width}"{d}/>'


def circle(x, y, r, fill, stroke=SURFACE, width=2):
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>'


def save(name, w, h, title, desc, body):
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h:.0f}" width="{w}" height="{h:.0f}" role="img">'
           f'<title>{escape(title)}</title><desc>{escape(desc)}</desc>'
           f'<rect width="{w}" height="{h:.0f}" fill="{SURFACE}"/>'
           f'<g font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif">{"".join(body)}</g></svg>\n')
    ET.fromstring(svg)  # fail loudly on malformed XML
    (OUT / f'{name}.svg').write_text(svg, encoding='utf-8')


class Study:
    def __init__(self):
        self.groups = {r['group_id']: r for r in read('candidates.csv')}
        self.results = {r['group_id']: r for r in read('results.csv')}
        self.scores = {(r['group_id'], r['criterion']): r['score'] for r in read('scores.csv')}
        self.pubs = read('publications.csv')
        self.areas = {r['group_id']: r for r in read('specialisation.csv')}

    def ordered(self, region):
        return sorted((g for g, r in self.results.items() if r['region'] == region),
                      key=lambda g: (-float(self.results[g]['score']), self.groups[g]['short_name']))

    def selected(self, g):
        return self.ordered(self.results[g]['region']).index(g) < 5

    def name(self, g):
        return self.groups[g]['short_name']


def flow(s, lang):
    es = lang == 'es'
    body, w, y = [], 640, 10
    for region, x in zip(REGIONS, (10, 330)):
        all_ = [g for g in s.groups.values() if g['region'] == region]
        doc = [g for g in all_ if g['status'] == 'documented']
        chosen = min(5, len(doc))
        body.append(text(x + 150, 26, T[lang][region], 17, anchor='middle', weight=600))
        steps = [(len(all_), 'entradas examinadas' if es else 'entries screened', None),
                 (len(doc), 'documentadas y puntuadas' if es else 'documented and scored',
                  (len(all_) - len(doc), 'no puntuadas' if es else 'not scored')),
                 (chosen, 'seleccionadas' if es else 'selected',
                  (len(doc) - chosen, 'fuera de las cinco' if es else 'outside top five'))]
        y = 44
        for i, (n, label, out) in enumerate(steps):
            if out:
                body.append(line(x + 150, y, x + 150, y + 44, MUTED, 1.5))
                body.append(f'<path d="M{x+145} {y+38}l5 8 5-8z" fill="{MUTED}"/>')
                body.append(text(x + 158, y + 19, f'− {out[0]}', 14, MUTED))
                body.append(text(x + 158, y + 36, out[1], 12.5, MUTED))
                y += 48
            body.append(rect(x, y, 300, 58, RAMP[1] if i == 2 else RAMP[0], 8, BLUE if i == 2 else GRID))
            body.append(text(x + 150, y + 27, n, 24, anchor='middle', weight=600))
            body.append(text(x + 150, y + 48, label, 13.5, MUTED, 'middle'))
            y += 58
    title = 'Flujo de selección de grupos' if es else 'Group selection flow'
    save(f'flow-{lang}', w, y + 12, title, title, body)


def basemap():
    path = DATA / 'basemap.json'
    if not path.exists():
        raw = json.load(urllib.request.urlopen(BASEMAP_URL, timeout=120))
        rings = []
        for f in raw['features']:
            g = f['geometry']
            polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
            if f['properties']['CONTINENT'] not in ('Europe', 'South America', 'North America', 'Africa', 'Asia'):
                continue
            rings += [[[round(a, 1), round(b, 1)] for a, b in p[0]] for p in polys]
        path.write_text(json.dumps(rings, separators=(',', ':')), encoding='utf-8')
    return json.loads(path.read_text(encoding='utf-8'))


# Label offsets in pixels, chosen to separate nearby cities.
NUDGE = {'eu-amsterdam-tue': (-4, -26), 'eu-leuven': (-30, 6), 'eu-wurzburg': (26, -14),
         'eu-augsburg-regensburg': (30, 14), 'eu-oslo-ceg': (-22, -6), 'eu-simulamet': (24, -6),
         'eu-vigo-ourense': (-6, -26), 'eu-porto-saojoao': (-8, 28), 'eu-ucl': (-28, -8),
         'eu-humanitas': (4, 28), 'la-hcfmusp-colonoscopy': (28, 4), 'la-unesp-recogna': (-28, -10),
         'la-unal-cimalab': (-30, -16), 'la-uis-bivl2ab': (24, -20), 'la-ieced': (-28, 10)}


def geo_map(s, lang):
    es = lang == 'es'
    rings, body, w = basemap(), [], 640
    panels = {'Europe': ((-12, 22, 34, 63), (10, 36, 360, 470)),
              'Latin America': ((-112, -32, -37, 27), (380, 36, 250, 470))}
    y_list = 540
    for pi, (region, ((lon0, lon1, lat0, lat1), (px, py, pw, ph))) in enumerate(panels.items()):
        import math
        k = math.cos(math.radians((lat0 + lat1) / 2))
        scale = min(pw / ((lon1 - lon0) * k), ph / (lat1 - lat0))
        ox = px + (pw - (lon1 - lon0) * k * scale) / 2
        oy = py + (ph - (lat1 - lat0) * scale) / 2

        def pr(lon, lat):
            return ox + (lon - lon0) * k * scale, oy + (lat1 - lat) * scale

        body.append(text(px, 22, T[lang][region], 17, weight=600))
        body.append(f'<clipPath id="c{pi}"><rect x="{px}" y="{py}" width="{pw}" height="{ph}"/></clipPath>')
        paths = ''.join('M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in (pr(*p) for p in r)) + 'Z' for r in rings
                        if any(lon0 - 25 < p[0] < lon1 + 25 and lat0 - 20 < p[1] < lat1 + 20 for p in r))
        body.append(f'<g clip-path="url(#c{pi})">{rect(px, py, pw, ph, "#f7f9fb", 0)}'
                    f'<path d="{paths}" fill="#e6e8eb" stroke="#ffffff" stroke-width="0.8"/></g>')
        col_x = 10 if region == 'Europe' else 345
        for i, g in enumerate(s.ordered(region), 1):
            r = s.groups[g]
            x, y = pr(float(r['lon']), float(r['lat']))
            dx, dy = NUDGE.get(g, (0, -22))
            colour = (BLUE if region == 'Europe' else ORANGE) if s.selected(g) else GREY
            body.append(line(x, y, x + dx, y + dy, MUTED, 1))
            body.append(circle(x, y, 3, INK, SURFACE, 1))
            body.append(circle(x + dx, y + dy, 11, colour))
            body.append(text(x + dx, y + dy + 4.5, i, 12.5, '#ffffff', 'middle', 700))
            body.append(text(col_x, y_list + (i - 1) * 21, f'{i}. {s.name(g)}' + ('' if any(c in s.name(g) for c in r['city'].split(' / ')) else f' · {r["city"].split(" (")[0].split(" / ")[0]}'), 13.5,
                             INK if s.selected(g) else MUTED))
    h = y_list + 10 * 21 + 14
    body.append(text(10, h - 8, ('Color: seleccionados · gris: puntuados no seleccionados' if es else
                                 'Colour: selected · grey: scored, not selected'), 12.5, MUTED))
    title = 'Ubicación de los grupos puntuados' if es else 'Location of the scored groups'
    save(f'map-{lang}', w, h + 4, title, title, body)


def scores_plot(s, lang):
    es = lang == 'es'
    body, w, left, right = [], 640, 185, 590
    x = lambda v: left + (v - 40) / 60 * (right - left)
    y = 30
    for region in REGIONS:
        body.append(text(10, y, T[lang][region], 16, weight=600))
        y += 14
        top = y
        for g in s.ordered(region):
            r = s.results[g]
            colour = (BLUE if region == 'Europe' else ORANGE) if s.selected(g) else GREY
            cy = y + 12
            body.append(text(left - 12, cy + 5, s.name(g), 14, INK, 'end'))
            lo, hi, v = float(r['lower']), float(r['upper']), float(r['score'])
            if hi - lo > 0.05:
                body.append(line(x(lo), cy, x(hi), cy, colour, 3))
                body.append(line(x(lo), cy - 5, x(lo), cy + 5, colour, 2))
                body.append(line(x(hi), cy - 5, x(hi), cy + 5, colour, 2))
            body.append(circle(x(v), cy, 6, colour))
            body.append(text(634, cy + 5, f'{v:.0f}', 14, INK, 'end'))
            y += 25
        for tick in range(40, 101, 10):
            body.insert(0, line(x(tick), top, x(tick), y))
        y += 26
    for tick in range(40, 101, 10):
        body.append(text(x(tick), y - 10, tick, 12.5, MUTED, 'middle'))
    body.append(text(10, y + 12, ('Puntuación 0–100 (el eje empieza en 40). Barra: límites si falta un criterio.' if es else
                                  'Score 0–100 (axis starts at 40). Bar: bounds when a criterion is missing.'), 12.5, MUTED))
    title = 'Puntuación ponderada' if es else 'Weighted score'
    save(f'scores-{lang}', w, y + 24, title, title, body)


def matrix(s, lang, name, columns, value, shade, label, title, note, top=118):
    body, w, left = [], 640, 200
    cw = (578 - left) / len(columns)
    for i, c in enumerate(columns):
        body.append(text(left + i * cw + cw / 2 - 4, top - 10, c[1], 12.5, INK, rotate=-42))
    y = top
    for region in REGIONS:
        body.append(text(10, y + 17, T[lang][region], 15, weight=600))
        y += 28
        for g in s.ordered(region):
            body.append(text(left - 12, y + 18, s.name(g), 14, INK, 'end', 600 if s.selected(g) else None))
            for i, c in enumerate(columns):
                v = value(g, c[0])
                level = shade(v)
                body.append(rect(left + i * cw + 1, y + 1, cw - 2, 24, RAMP[level] if level is not None else SURFACE,
                                 stroke=None if level is not None else GREY))
                body.append(text(left + i * cw + cw / 2, y + 18, label(v), 13,
                                 '#ffffff' if level == 5 else INK if level is not None else MUTED, 'middle'))
            y += 26
        y += 8
    body.append(text(10, y + 12, note, 12.5, MUTED))
    save(f'{name}-{lang}', w, y + 26, title, f'{title}. {note}', body)


def heatmap(s, lang):
    es = lang == 'es'
    names = (['Relevancia 25', 'Publicación 20', 'Clínica 20', 'Actividad 10', 'Innovación 10', 'Colaboración 10', 'Ciencia abierta 5'] if es else
             ['Relevance 25', 'Publications 20', 'Clinical 20', 'Recency 10', 'Innovation 10', 'Collaboration 10', 'Open science 5'])
    matrix(s, lang, 'heatmap', list(zip(CRITERIA, names)),
           lambda g, c: s.scores[g, c], lambda v: None if v == 'NA' else int(v),
           lambda v: T[lang]['nd'] if v == 'NA' else v,
           'Puntuación por criterio' if es else 'Score by criterion',
           'Escala 0–5; el número junto al criterio es su peso. s. d.: sin dato.' if es else
           'Scale 0–5; the number beside each criterion is its weight. n/a: no evidence.')


def designs(s, lang):
    es = lang == 'es'
    keys = ['rct', 'prospective_clinical', 'external_validation', 'retrospective', 'methods', 'dataset_benchmark']
    names = (['Aleatorizado', 'Prospectivo', 'Val. externa', 'Retrospectivo', 'Métodos', 'Datos/reto'] if es else
             ['Randomised', 'Prospective', 'External val.', 'Retrospective', 'Methods', 'Data/benchmark'])
    count = lambda g, k: sum(p['group_id'] == g and p['design'] == k for p in s.pubs)
    matrix(s, lang, 'designs', list(zip(keys, names)), count, lambda v: min(v, 5), lambda v: v or '·',
           'Diseño de los estudios revisados' if es else 'Design of the reviewed studies',
           'Estudios de la muestra revisada (máx. 8 por grupo), no toda la producción.' if es else
           'Studies in the reviewed sample (at most 8 per group), not total output.')


def presence(s, lang, name, keys, names, title, note):
    matrix(s, lang, name, list(zip(keys, names)), lambda g, k: int(s.areas[g][k]),
           lambda v: 4 if v else 0, lambda v: '●' if v else '', title, note)


def specialisation(s, lang):
    es = lang == 'es'
    presence(s, lang, 'areas',
             ['colon_detection', 'colon_characterisation', 'oesophagus', 'stomach', 'capsule', 'ibd', 'pancreatobiliary'],
             (['Colon: detección', 'Colon: tipo/tamaño', 'Esófago', 'Estómago', 'Cápsula', 'Enf. inflamatoria', 'Biliopancreático'] if es else
              ['Colon: detection', 'Colon: type/size', 'Oesophagus', 'Stomach', 'Capsule', 'Bowel disease', 'Pancreatobiliary']),
             'Áreas de trabajo' if es else 'Areas of work',
             'Marca: hay un estudio recuperado en el área. Vacío no prueba ausencia.' if es else
             'Mark: a retrieved study covers the area. Blank does not prove absence.')
    presence(s, lang, 'doctoral',
             ['video_analysis', 'foundation_models', 'self_supervised', 'multimodal', 'domain_generalisation',
              'robustness', 'clinical_validation', 'public_data'],
             (['Video/imagen', 'Fundacionales', 'Autosupervisión', 'Multimodal', 'Gen. de dominio', 'Robustez', 'Val. clínica', 'Datos o código'] if es else
              ['Video/image', 'Foundation', 'Self-supervised', 'Multimodal', 'Domain general.', 'Robustness', 'Clinical val.', 'Data or code']),
             'Afinidad temática para un doctorado' if es else 'Topic alignment for doctoral work',
             'Afinidad según publicaciones; no indica vacantes ni supervisión disponible.' if es else
             'Alignment based on publications; it does not imply vacancies or supervision.')


def sensitivity(s, lang):
    es = lang == 'es'
    body, w, left, right = [], 640, 185, 430
    x = lambda v: left + (v - 1) / 9 * (right - left)
    y = 30
    for region in REGIONS:
        body.append(text(10, y, T[lang][region], 16, weight=600))
        body.append(text(630, y - 14, '% en el top 5' if es else '% in top 5', 12.5, MUTED, 'end'))
        body.append(text(550, y, 'azar' if es else 'random', 12.5, MUTED, 'end'))
        body.append(text(630, y, '±1', 12.5, MUTED, 'end'))
        y += 14
        top = y
        for g in s.ordered(region):
            r = s.results[g]
            colour = (BLUE if region == 'Europe' else ORANGE) if s.selected(g) else GREY
            cy = y + 12
            body.append(text(left - 14, cy + 5, s.name(g), 14, INK, 'end'))
            body.append(line(x(int(r['best_rank'])), cy, x(int(r['worst_rank'])), cy, colour, 4))
            body.append(circle(x(int(r['rank'])), cy, 6, colour))
            body.append(text(550, cy + 5, f'{100 * float(r["share_top5"]):.0f} %', 14, INK, 'end'))
            body.append(text(630, cy + 5, f'{100 * float(r["share_top5_scorer_error"]):.0f} %', 14, INK, 'end'))
            y += 25
        for tick in range(1, 11):
            body.insert(0, line(x(tick), top, x(tick), y))
        y += 28
    for tick in range(1, 11):
        body.append(text(x(tick), y - 12, tick, 12.5, MUTED, 'middle'))
    notes = (['Puesto regional. Punto: ponderación base. Línea: de mejor a peor en 11 ponderaciones.',
              'Azar: 10.000 ponderaciones aleatorias. ±1: error supuesto (−1, 0 o +1) en cada nota.'] if es else
             ['Regional rank. Dot: base weights. Line: best to worst across 11 weightings.',
              'Random: 10,000 random weightings. ±1: assumed error (−1, 0 or +1) in each mark.'])
    for i, n in enumerate(notes):
        body.append(text(10, y + 10 + 18 * i, n, 12.5, MUTED))
    title = 'Estabilidad del orden' if es else 'Rank stability'
    save(f'sensitivity-{lang}', w, y + 42, title, ' '.join(notes), body)


def cover(s):
    body = [rect(0, 0, 780, 440, '#0b1e3d', 0)]
    for k, region in enumerate(REGIONS):
        for i, g in enumerate(s.ordered(region)):
            r = s.results[g]
            h = (float(r['score']) - 30) * 4.2
            colour = ('#4f94e4' if k == 0 else '#f47230') if s.selected(g) else '#5b6b85'
            x = 60 + (k * 380) + i * (31 if k == 0 else 42)
            body.append(rect(x, 370 - h, 22, h, colour, 4))
    save('cover', 780, 440, 'Latent Frontiers: research groups', 'Bar silhouette of the scored groups in two regions.', body)


def main():
    OUT.mkdir(exist_ok=True)
    s = Study()
    for lang in ('es', 'en'):
        for figure in (flow, geo_map, scores_plot, heatmap, designs, specialisation, sensitivity):
            figure(s, lang)
    cover(s)
    print(len(list(OUT.glob('*.svg'))), 'figures')


if __name__ == '__main__':
    sys.exit(main())
