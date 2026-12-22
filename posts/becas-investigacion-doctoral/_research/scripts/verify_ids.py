"""Verify every DOI/PMID in evidence/*.json (and _data/publications.json if present).

Checks: Crossref title similarity and first-author surname; PubMed title; Crossref
update-to/relation for retractions and corrections; OpenAlex for year, OA status and
cited_by_count (dated). Writes data/identifier_checks.csv. Network required, cached.
"""
import csv
import json
import os
import sys
from common import DATA, RESEARCH, get_json, load_evidence, norm, norm_doi, q, sim


USE_OPENALEX = os.environ.get('OPENALEX') == '1'


def surname(a):
    a = (a or '').strip()
    if ',' in a:
        return a.split(',')[0]
    return a.split(' ')[0] if a else ''


def crossref(doi):
    j = get_json(f'https://api.crossref.org/works/{q(doi)}')
    if not j or 'message' not in j:
        return None
    m = j['message']
    title = (m.get('title') or [''])[0]
    authors = m.get('author') or []
    first = authors[0].get('family', '') if authors else ''
    last = authors[-1].get('family', '') if authors else ''
    year = None
    for k in ('published-print', 'published-online', 'issued'):
        dp = (m.get(k) or {}).get('date-parts')
        if dp and dp[0] and dp[0][0]:
            year = dp[0][0]
            break
    upd = [u.get('type') for u in (m.get('update-to') or [])]
    rel = list((m.get('relation') or {}).keys())
    return {'title': title, 'first': first, 'last': last, 'year': year,
            'venue': (m.get('container-title') or [''])[0], 'type': m.get('type'),
            'updates': ';'.join(x for x in upd if x), 'relations': ';'.join(rel)}


def pubmed(pmids):
    out = {}
    pmids = [p for p in pmids if p]
    for i in range(0, len(pmids), 150):
        chunk = ','.join(pmids[i:i + 150])
        j = get_json('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi'
                     f'?db=pubmed&retmode=json&id={chunk}')
        res = (j or {}).get('result', {})
        for p in pmids[i:i + 150]:
            r = res.get(p)
            if r and 'title' in r:
                out[p] = {'title': r['title'], 'pubtype': ';'.join(r.get('pubtype', [])),
                          'doi': next((a['value'] for a in r.get('articleids', [])
                                       if a.get('idtype') == 'doi'), None)}
    return out


def openalex(doi):
    j = get_json(f'https://api.openalex.org/works/doi:{q(doi)}')
    if not j or 'id' not in j:
        return None
    return {'openalex': j['id'], 'cited_by': j.get('cited_by_count'),
            'oa': (j.get('open_access') or {}).get('is_oa'),
            'retracted': j.get('is_retracted'), 'year': j.get('publication_year')}


def collect():
    rows = []
    for region, ev in load_evidence().items():
        for c in ev.get('candidates', []):
            for p in c.get('publications', []):
                rows.append((region, c['id'], p))
    pub_file = DATA / 'publications.json'
    if pub_file.exists():
        for p in json.loads(pub_file.read_text(encoding='utf-8')):
            rows.append(('data', p.get('group_id'), {
                'doi': p.get('doi'), 'pmid': p.get('pmid'), 'title': p.get('title'),
                'first_author': p.get('first_author'), 'year': p.get('year')}))
    # In-depth dossiers (English master files only): their papers must be verified too.
    for f in sorted((RESEARCH / 'deep').glob('*.json')):
        if f.stem.endswith('.es'):
            continue
        d = json.loads(f.read_text(encoding='utf-8'))
        for p in d.get('publications', []):
            first = (p.get('authors_main') or '').split(',')[0].split(';')[0].strip() if isinstance(p.get('authors_main'), str) else None
            if first:
                tok = first.replace('*', '').split()
                if len(tok) > 1 and not (tok[-1].isupper() and len(tok[-1]) <= 3):
                    first = tok[-1] + ' ' + ''.join(t[0] for t in tok[:-1])  # 'Anindo Saha' -> 'Saha A'
            rows.append(('deep', d.get('id', f.stem), {'doi': p.get('doi'), 'pmid': p.get('pmid'), 'title': p.get('title'),
                                                      'first_author': first, 'year': p.get('year')}))
    return rows


def main():
    rows = collect()
    pm = pubmed(sorted({str(p['pmid']) for _, _, p in rows if p.get('pmid')}))
    out = []
    for region, gid, p in rows:
        doi = norm_doi(p.get('doi'))
        cr = crossref(doi) if doi else None
        oa = openalex(doi) if (doi and USE_OPENALEX) else None
        pmr = pm.get(str(p.get('pmid'))) if p.get('pmid') else None
        t_cr = sim(p.get('title'), cr['title']) if cr else None
        t_pm = sim(p.get('title'), pmr['title']) if pmr else None
        fa_ok = None
        if cr and p.get('first_author'):
            fa_ok = norm(surname(p['first_author'])) in norm(cr['first']) or \
                norm(cr['first']) in norm(surname(p['first_author']))
        pm_doi_ok = None
        if pmr and doi and pmr.get('doi'):
            pm_doi_ok = norm_doi(pmr['doi']) == doi
        best = max([x for x in (t_cr, t_pm) if x is not None], default=None)
        status = 'verified' if (best is not None and best >= 0.85 and fa_ok is not False
                                and pm_doi_ok is not False) else (
            'unresolved' if best is None else 'mismatch')
        flag = ''
        if cr and ('retraction' in (cr['updates'] or '') or 'retract' in (cr['relations'] or '')):
            flag = 'retraction'
        if oa and oa.get('retracted'):
            flag = 'retraction'
        if cr and 'correction' in (cr['updates'] or '') + (cr['relations'] or ''):
            flag = (flag + ';correction').strip(';')
        if pmr and 'Retracted' in pmr['pubtype']:
            flag = 'retraction'
        out.append({
            'region': region, 'group_id': gid, 'doi': doi or '', 'pmid': p.get('pmid') or '',
            'title_given': p.get('title', ''), 'title_crossref': cr['title'] if cr else '',
            'sim_crossref': t_cr if t_cr is not None else '', 'sim_pubmed': t_pm if t_pm is not None else '',
            'first_author_given': p.get('first_author', ''), 'first_author_crossref': cr['first'] if cr else '',
            'first_author_ok': fa_ok if fa_ok is not None else '',
            'pubmed_doi_ok': pm_doi_ok if pm_doi_ok is not None else '',
            'year_given': p.get('year', ''), 'year_crossref': cr['year'] if cr else '',
            'venue_crossref': cr['venue'] if cr else '', 'type_crossref': cr['type'] if cr else '',
            'pubtype_pubmed': pmr['pubtype'] if pmr else '',
            'openalex': oa['openalex'] if oa else '', 'cited_by_openalex': oa['cited_by'] if oa else '',
            'is_oa': oa['oa'] if oa else '', 'flag': flag, 'status': status})
    dst = RESEARCH / 'data' / 'identifier_checks.csv'
    with dst.open('w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(out[0].keys()))
        w.writeheader()
        w.writerows(out)
    from collections import Counter
    print(Counter(r['status'] for r in out), Counter(r['flag'] for r in out if r['flag']))
    print('wrote', dst, len(out), 'rows')


if __name__ == '__main__':
    sys.exit(main())
