"""Build references.bib from Crossref metadata (cached) for every DOI in evidence and deep dossiers.

Keys: <firstauthor-surname><year><first-title-word>, ASCII, deduplicated with a/b suffixes.
Writes ../../references.bib and ../data/citekeys.json (doi -> key). Stdlib only.
"""
import json
import re
import unicodedata
from common import POST, RESEARCH, get_json, load_evidence, norm_doi, q

STOP = {'a', 'an', 'the', 'on', 'of', 'for', 'in', 'and', 'to', 'with', 'from', 'by', 'using', 'towards', 'is'}


def ascii(s):
    return unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode()


def esc(s):
    s = re.sub(r'<[^>]+>', '', s or '')
    return s.replace('\\', '').replace('{', '').replace('}', '').replace('&', '\\&').replace('%', '\\%').replace('#', '\\#').replace('_', '\\_')


def all_dois():
    dois = []
    for f in sorted((RESEARCH / 'deep').glob('*.json')):
        if f.stem.endswith('.es'):
            continue
        d = json.loads(f.read_text(encoding='utf-8'))
        dois += [p.get('doi') for p in d.get('publications', [])]
        for ln in d.get('research_lines', []):
            dois += [x for x in ln.get('evidence', []) if x and x.startswith('10.')]
    import csv
    ok = {norm_doi(r['doi']) for r in csv.DictReader((RESEARCH / 'data' / 'identifier_checks.csv').open(encoding='utf-8'))
          if r['status'] == 'verified' and r.get('doi')}
    for r, ev in load_evidence().items():
        for c in ev.get('candidates', []):
            dois += [p.get('doi') for p in c.get('publications', []) if norm_doi(p.get('doi')) in ok]  # verified screening DOIs only
    # v0.2: investigation summaries and supervisors' recent publications (Crossref-verified by the batch agents;
    # entry() only writes a record when Crossref returns metadata for the DOI)
    for prefix in ('investigations', 'profiles'):
        for f in sorted((RESEARCH / 'evidence').glob(f'{prefix}-*.json')):
            if f.stem.endswith('.es'):
                continue
            d = json.loads(f.read_text(encoding='utf-8'))
            for g in d.get('groups', d.get('profiles', [])):
                dois += [x.get('doi') for x in g.get('investigations', []) if isinstance(x, dict)]
                for sup in g.get('supervisors', []):
                    dois += [x.get('doi') if isinstance(x, dict) else x for x in sup.get('recent_publications') or []]
    seen, out = set(), []
    for d in dois:
        if not isinstance(d, str) or not d.lower().startswith(('10.', 'https://doi.org/10.')):
            continue
        d = norm_doi(d)
        if d and d not in seen:
            seen.add(d)
            out.append(d)
    return out


def entry(doi, keys):
    j = get_json(f'https://api.crossref.org/works/{q(doi)}')
    if not j or 'message' not in j:
        return None, None
    m = j['message']
    authors = m.get('author') or []
    year = None
    for k in ('published-print', 'published-online', 'issued'):
        dp = (m.get(k) or {}).get('date-parts')
        if dp and dp[0] and dp[0][0]:
            year = dp[0][0]
            break
    title = (m.get('title') or [''])[0]
    first = ascii(authors[0].get('family', 'anon') if authors else 'anon').lower()
    first = re.sub(r'[^a-z]', '', first) or 'anon'
    word = next((re.sub(r'[^a-z]', '', ascii(w).lower()) for w in title.split()
                 if re.sub(r'[^a-z]', '', ascii(w).lower()) not in STOP and re.sub(r'[^a-z]', '', ascii(w).lower())), 'x')
    key = f'{first}{year}{word}'
    base, n = key, 0
    while key in keys:
        n += 1
        key = base + 'abcdefghijklmnopqrstuvwxyz'[n - 1]
    keys.add(key)
    typ = {'journal-article': 'article', 'proceedings-article': 'inproceedings', 'posted-content': 'misc',
           'book-chapter': 'incollection'}.get(m.get('type'), 'article')
    names = ' and '.join(esc(f"{a.get('family', '')}, {a.get('given', '')}".strip(', ')) if a.get('family') else '{' + esc(a.get('name', '')) + '}'
                         for a in authors) or 'Anonymous'
    venue = esc((m.get('container-title') or [''])[0])
    fields = {'author': names, 'title': '{' + esc(title) + '}', 'year': str(year or ''), 'doi': doi,
              ('booktitle' if typ in ('inproceedings', 'incollection') else 'journal'): venue,
              'volume': m.get('volume'), 'number': m.get('issue'), 'pages': m.get('page'),
              'publisher': esc(m.get('publisher', ''))}
    body = ',\n'.join(f'  {k} = {{{v}}}' for k, v in fields.items() if v)
    return key, f'@{typ}{{{key},\n{body}\n}}\n'


def main():
    keys, out, mapping, missing = set(), [], {}, []
    for doi in all_dois():
        k, e = entry(doi, keys)
        if e:
            out.append(e)
            mapping[doi] = k
        else:
            missing.append(doi)
    (POST / 'references.bib').write_text('\n'.join(out), encoding='utf-8')
    (RESEARCH / 'data' / 'citekeys.json').write_text(json.dumps(mapping, indent=1), encoding='utf-8')
    print('bib entries', len(out), 'missing', len(missing), missing[:5])


if __name__ == '__main__':
    main()
