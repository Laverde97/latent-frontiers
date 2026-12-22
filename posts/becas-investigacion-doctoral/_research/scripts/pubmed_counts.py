"""Approximate oncology-imaging AI output per candidate from PubMed (cached; stdlib only).

For each candidate: union of PMIDs over its senior investigators for
  "<Surname> <Initial>"[au] AND <city>[ad] AND <TOPIC> AND 2019:2026[dp] NOT review[pt]
The [ad] filter matches any author's affiliation, and common surnames can merge people,
so counts are approximate indicators for criterion C1, not exact output. Queries are
stored next to each count for audit.

Output: _research/data/pubmed_counts.csv
"""
import csv
import re
import unicodedata
from common import RESEARCH, get_json, load_evidence, q

AI = ('("deep learning"[tiab] OR "machine learning"[tiab] OR "artificial intelligence"[tiab] OR '
      '"neural network"[tiab] OR radiomic*[tiab] OR "computer-aided"[tiab] OR "foundation model"[tiab] OR '
      '"self-supervised"[tiab] OR "computational pathology"[tiab])')
CANCER = ('(cancer*[tiab] OR tumor*[tiab] OR tumour*[tiab] OR carcinoma*[tiab] OR neoplas*[tiab] OR '
          'oncolog*[tiab] OR lymphoma*[tiab] OR melanoma*[tiab] OR glioma*[tiab] OR glioblastoma*[tiab] OR '
          'sarcoma*[tiab] OR myeloma*[tiab] OR metasta*[tiab] OR polyp*[tiab] OR adenoma*[tiab] OR dysplasia*[tiab])')
IMG = ('(imag*[tiab] OR radiolog*[tiab] OR patholog*[tiab] OR histolog*[tiab] OR "whole slide"[tiab] OR '
       'MRI[tiab] OR CT[tiab] OR PET[tiab] OR mammogra*[tiab] OR ultrasound[tiab] OR endoscop*[tiab] OR '
       'colonoscop*[tiab] OR dermoscop*[tiab] OR tomograph*[tiab] OR microscop*[tiab])')
PARTICLES = {'van', 'von', 'de', 'da', 'dos', 'del', 'der', 'la', 'le', 'di'}


def ascii(s):
    return unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()


def au(name):
    name = re.sub(r'\(.*?\)', '', name).replace('Dr ', '').strip()
    toks = [t.strip('.,') for t in name.split() if t.strip('.,')]
    if len(toks) >= 2 and re.fullmatch(r'[A-Z]{1,3}', toks[-1]):  # already PubMed form "Kerin MJ"
        return f'"{" ".join(toks[:-1])} {toks[-1]}"[au]'
    if len(toks) < 2:
        return None
    for i, t in enumerate(toks[1:], 1):
        if t.lower() in PARTICLES:
            return f'{" ".join(toks[i:])} {toks[0][0]}[au]'
    return f'{toks[-1]} {toks[0][0]}[au]'


def au_from_pubs(name, pubs):
    """Exact PubMed author form taken from the group's own papers when it matches the name."""
    nt = {t.lower() for t in re.split(r'[\s\-]+', ascii(re.sub(r'\(.*?\)', '', name))) if len(t) > 2}
    for p in pubs:
        for a in (p.get('first_author'), p.get('last_author')):
            if not a:
                continue
            a = ascii(a).strip()
            parts = a.rsplit(' ', 1)
            if len(parts) != 2 or not re.fullmatch(r'[A-Z]{1,3}', parts[1]):
                continue
            st = {t.lower() for t in re.split(r'[\s\-]+', parts[0]) if len(t) > 2}
            if st and st <= nt and parts[1][0].lower() == next(iter(sorted(nt, key=lambda t: ascii(name).lower().find(t))))[0]:
                return f'"{a}"[au]'
    return None


def city_term(c):
    city = ascii((c.get('city') or '').split('(')[0].split('/')[0].strip())
    return f'"{city}"[ad]' if city else ''


def search(term):
    url = ('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json'
           f'&retmax=2000&term={q(term)}')
    j = get_json(url)
    if j is None:
        raise RuntimeError('PubMed request failed: ' + term[:80])
    return set((j.get('esearchresult') or {}).get('idlist', []))


def main():
    rows = []
    for region, ev in load_evidence().items():
        for c in ev.get('candidates', []):
            if c.get('supplements'):
                continue
            ids, ids22, queries, failed = set(), set(), [], False
            for inv in c.get('senior_investigators', [])[:4]:
                a = au_from_pubs(inv.get('name', ''), c.get('publications', [])) or au(ascii(inv.get('name', '')))
                if not a:
                    continue
                base = f'{a} AND {city_term(c)} AND {AI} AND {CANCER} AND {IMG} NOT review[pt]'
                queries.append(base)
                try:
                    ids |= search(base + ' AND 2019:2026[dp]')
                    ids22 |= search(base + ' AND 2022:2026[dp]')
                except RuntimeError:
                    failed = True
            rows.append({'region': region, 'group_id': c['id'],
                         'n_2019_2026': 'NA' if failed else len(ids),
                         'n_2022_2026': 'NA' if failed else len(ids22), 'queries': ' || '.join(queries)})
            print(region[:6], c['id'], len(ids), len(ids22))
    with (RESEARCH / 'data' / 'pubmed_counts.csv').open('w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)


if __name__ == '__main__':
    main()
