"""Group-level bibliometric indicators from OpenAlex (cached; stdlib only).

For each group in _data/groups.json that lists senior investigators with an ORCID or an
OpenAlex author id, retrieve their works in the window and keep the subset matching an
oncology-imaging query. Indicators are a description of the *retrieved* corpus, not of
the group's full output, and depend on OpenAlex author disambiguation.

Output: _data/bibliometrics.json
"""
import json
import statistics
import time
from collections import Counter
from common import DATA, get_json, q

WINDOW = (2019, 2026)
TOPIC = ('(cancer OR tumor OR tumour OR carcinoma OR oncology OR neoplasm OR lymphoma OR melanoma OR glioma) '
         'AND (imaging OR image OR radiology OR pathology OR histopathology OR MRI OR CT OR PET OR '
         'mammography OR ultrasound OR endoscopy OR colonoscopy OR dermoscopy OR "whole slide" OR radiomics)')
SELECT = ('id,doi,title,publication_year,cited_by_count,open_access,primary_location,'
          'authorships,counts_by_year,type')


def author_id(inv):
    if inv.get('openalex'):
        return inv['openalex'].rsplit('/', 1)[-1]
    if inv.get('orcid'):
        j = get_json(f'https://api.openalex.org/authors/orcid:{inv["orcid"]}')
        if j and j.get('id'):
            return j['id'].rsplit('/', 1)[-1]
    return None


def author_summary(aid):
    j = get_json(f'https://api.openalex.org/authors/{aid}')
    if not j:
        return None
    ss = j.get('summary_stats') or {}
    inst = [i.get('display_name') for i in (j.get('last_known_institutions') or [])]
    return {'openalex': aid, 'display_name': j.get('display_name'), 'works_count': j.get('works_count'),
            'cited_by_count': j.get('cited_by_count'), 'h_index': ss.get('h_index'),
            'last_known_institutions': inst}


def works(aid):
    out, cursor = [], '*'
    flt = f'author.id:{aid},publication_year:{WINDOW[0]}-{WINDOW[1]}'
    while cursor:
        url = (f'https://api.openalex.org/works?filter={q(flt)}&search={q(TOPIC)}'
               f'&per-page=200&cursor={q(cursor)}&select={SELECT}')
        j = get_json(url)
        if not j:
            break
        out += j.get('results', [])
        cursor = (j.get('meta') or {}).get('next_cursor')
        if not j.get('results'):
            break
    return out


def indicators(ws, home_country):
    years = Counter(w['publication_year'] for w in ws)
    cites = [w.get('cited_by_count') or 0 for w in ws]
    venues = Counter(((w.get('primary_location') or {}).get('source') or {}).get('display_name')
                     for w in ws)
    venues.pop(None, None)
    oa = sum(1 for w in ws if (w.get('open_access') or {}).get('is_oa'))
    countries, intl = Counter(), 0
    for w in ws:
        cs = {c for a in w.get('authorships', []) for c in (a.get('countries') or [])}
        countries.update(cs)
        if cs - {home_country}:
            intl += 1
    cit_year = Counter()
    for w in ws:
        for c in w.get('counts_by_year') or []:
            cit_year[c['year']] += c['cited_by_count']
    n = len(ws)
    return {
        'n_works': n,
        'works_per_year': {str(y): years.get(y, 0) for y in range(WINDOW[0], WINDOW[1] + 1)},
        'citations_total': sum(cites),
        'citations_mean': round(statistics.mean(cites), 1) if cites else None,
        'citations_median': statistics.median(cites) if cites else None,
        'citations_per_year': {str(y): cit_year.get(y, 0) for y in sorted(cit_year) if y >= WINDOW[0]},
        'open_access_share': round(oa / n, 3) if n else None,
        'international_coauthorship_share': round(intl / n, 3) if n else None,
        'top_coauthor_countries': countries.most_common(8),
        'top_venues': venues.most_common(6),
    }


def main():
    groups = json.loads((DATA / 'groups.json').read_text(encoding='utf-8'))
    out = {}
    for g in groups:
        if not g.get('selected'):
            continue
        seen, authors = {}, []
        for inv in g.get('senior_investigators', []):
            aid = author_id(inv)
            if not aid:
                continue
            s = author_summary(aid)
            if s:
                authors.append({'name': inv['name'], **s})
            for w in works(aid):
                seen[w['id']] = w
        cc = {'Ireland': 'IE', 'United Kingdom': 'GB'}.get(g['country'], g.get('country_code'))
        out[g['id']] = {
            'source': 'OpenAlex API', 'queried': time.strftime('%Y-%m-%d'),
            'window': f'{WINDOW[0]}-{WINDOW[1]}', 'query': TOPIC,
            'basis': 'union of works by the listed senior investigators matching the query',
            'authors': authors, **indicators(list(seen.values()), cc)}
    (DATA / 'bibliometrics.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
    print('groups with bibliometrics:', len(out))


if __name__ == '__main__':
    main()
