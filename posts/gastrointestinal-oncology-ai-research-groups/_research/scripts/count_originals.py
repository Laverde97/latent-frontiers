"""Re-run the European PubMed count queries excluding reviews, editorials, letters and comments.

Writes ../data/publication_counts.csv. Network access required; counts change over time.
"""
import csv, json, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXCLUDE = ' NOT (review[pt] OR editorial[pt] OR letter[pt] OR comment[pt])'


def count(term):
    url = ('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=0&'
           + urllib.parse.urlencode({'term': term}))
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'research-script'}), timeout=60) as r:
        return int(json.load(r)['esearchresult']['count'])


def main():
    rows = []
    for c in json.loads((ROOT / 'evidence' / 'europe.json').read_text(encoding='utf-8'))['candidates']:
        how = c['counts']['how_counted']
        query = how.split('Exact query: ')[1].split(' Queries by')[0].split(' PubMed under-counts')[0].strip()
        for period, term in (('2019-2026', query + EXCLUDE),
                             ('2023-2026', query.replace('"2019/01/01"[dp]', '"2023/01/01"[dp]') + EXCLUDE)):
            rows.append({'group_id': c['id'], 'period': period, 'originals': count(term),
                         'source': 'PubMed', 'run_date': '2026-12-11', 'query': term})
            time.sleep(0.5)
    with open(ROOT / 'data' / 'publication_counts.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        w.writeheader()
        w.writerows(rows)
    for r in rows:
        print(r['group_id'], r['period'], r['originals'])


if __name__ == '__main__':
    main()
