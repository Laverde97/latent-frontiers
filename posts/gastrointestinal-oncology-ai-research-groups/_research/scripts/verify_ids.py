"""Check every PMID/DOI in ../evidence/*.json against PubMed and Crossref (stdlib only).

Writes ../data/identifier_checks.csv. Network access required.
"""
import csv, difflib, json, re, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = {'User-Agent': 'research-verification-script'}


def get(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            time.sleep(3 * (attempt + 1))
        except Exception:
            time.sleep(3 * (attempt + 1))
    return None


def norm(t):
    return re.sub(r'[^a-z0-9]', '', re.sub(r'<[^>]+>', '', t or '').lower())


def sim(a, b):
    return round(difflib.SequenceMatcher(None, norm(a), norm(b)).ratio(), 2)


def main():
    pubs = []
    for f in sorted((ROOT / 'evidence').glob('*.json')):
        for c in json.loads(f.read_text(encoding='utf-8'))['candidates']:
            pubs += [(c['id'], p) for p in c.get('publications', [])]
    pmids = sorted({str(p['pmid']) for _, p in pubs if p.get('pmid')})
    summaries = {}
    for i in range(0, len(pmids), 100):
        d = get('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id='
                + ','.join(pmids[i:i + 100]))
        summaries.update(d['result'] if d else {})
        time.sleep(0.5)
    rows = []
    for gid, p in pubs:
        pmid, doi, title = str(p.get('pmid') or ''), p.get('doi') or '', p.get('title') or ''
        row = {'group_id': gid, 'pmid': pmid, 'doi': doi, 'source': '', 'status': '', 'title_similarity': '',
               'record_year': '', 'record_journal': '', 'first_author': '', 'last_author': '', 'types': ''}
        s = summaries.get(pmid)
        if s and 'title' in s:
            ids = {x['idtype']: x['value'] for x in s.get('articleids', [])}
            authors = [a['name'] for a in s.get('authors', [])]
            similarity = sim(title, s['title'])
            doi_ok = not doi or not ids.get('doi') or doi.lower() == ids['doi'].lower()
            row.update(source='pubmed', title_similarity=similarity, record_year=s['pubdate'][:4],
                       record_journal=s['source'], first_author=authors[0] if authors else '',
                       last_author=authors[-1] if authors else '', types=';'.join(s.get('pubtype', [])),
                       status='ok' if similarity >= 0.85 and doi_ok else 'MISMATCH' if doi_ok else 'DOI_MISMATCH')
        elif doi:
            d = get('https://api.crossref.org/works/' + urllib.parse.quote(doi))
            time.sleep(0.2)
            if d:
                m = d['message']
                similarity = sim(title, (m.get('title') or [''])[0])
                authors = [f"{a.get('family','')} {a.get('given','')[:1]}" for a in m.get('author', [])]
                row.update(source='crossref', title_similarity=similarity,
                           record_year=str(m['issued']['date-parts'][0][0]),
                           record_journal=(m.get('container-title') or [''])[0],
                           first_author=authors[0] if authors else '', last_author=authors[-1] if authors else '',
                           types=m.get('type', ''), status='ok' if similarity >= 0.85 else 'MISMATCH')
            else:
                row['status'] = 'NOT_FOUND'
        else:
            row['status'] = 'NO_IDENTIFIER'
        rows.append(row)
    (ROOT / 'data').mkdir(exist_ok=True)
    with open(ROOT / 'data' / 'identifier_checks.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        w.writeheader()
        w.writerows(rows)
    print(len(rows), 'checked;', {s: sum(r['status'] == s for r in rows) for s in {r['status'] for r in rows}})
    for r in rows:
        if r['status'] != 'ok':
            print(r['group_id'], r['status'], r['pmid'], r['doi'], r['title_similarity'])
        if re.search('retract', r['types'], re.I):
            print('RETRACTION', r['group_id'], r['pmid'], r['types'])


if __name__ == '__main__':
    main()
