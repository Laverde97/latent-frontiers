"""Reproducible eligibility (5-paper rule) and C1 volume indicator for every candidate. Stdlib only.

Qualifying paper = type 'original' or 'conference' (peer-reviewed), group member first/last/corresponding author,
identifier verified in identifier_checks.csv (status 'verified'), year 2019-2026, counted once per group (DOI or PMID),
and not marked out of scope (publication field in_scope == false: not about cancer or a cancer precursor; amendment 2026-12-22).
Rule (amendment 2026-12-19, METHODOLOGY.md): eligible if >= 5 qualifying papers and the latest is from 2024 or later.
C1 volume n = max(PubMed 2019-2026 count, qualifying papers); level by the pre-registered thresholds
0-1 -> 0, 2-4 -> 1, 5-7 -> 2, 8-14 -> 3, 15-29 -> 4, >= 30 -> 5 (5 also requires > 1 modality or task).
Also lists DOIs shared by two or more groups (overlap check). Output: _research/data/eligibility.csv, shared_dois.csv
"""
import csv
import collections
from common import RESEARCH, load_evidence, norm_doi

ROLES = {'first', 'last', 'corresponding'}
TYPES = {'original', 'conference'}


def level(n):
    for lim, lv in ((30, 5), (15, 4), (8, 3), (5, 2), (2, 1)):
        if n >= lim:
            return lv
    return 0


def merged():
    out = {}
    for region, ev in load_evidence().items():
        base = {c['id']: dict(c, publications=list(c.get('publications', [])), region=region)
                for c in ev['candidates'] if not c.get('supplements')}
        for c in ev['candidates']:
            t = c.get('supplements')
            if t and t in base:
                base[t]['publications'] += c.get('publications', [])
                base[t].setdefault('supp_flags', []).extend(c.get('flags', []))
                if c.get('eligibility_assessment'):
                    base[t]['eligibility_assessment'] = c['eligibility_assessment']
        out.update(base)
    return out


def main():
    checks = list(csv.DictReader((RESEARCH / 'data' / 'identifier_checks.csv').open(encoding='utf-8')))
    ok_doi = {norm_doi(r['doi']) for r in checks if r['status'] == 'verified' and r['doi']}
    ok_pmid = {r['pmid'].strip() for r in checks if r['status'] == 'verified' and r['pmid']}
    pm = {r['group_id']: r for r in csv.DictReader((RESEARCH / 'data' / 'pubmed_counts.csv').open(encoding='utf-8'))}
    groups = merged()
    owners = collections.defaultdict(set)
    rows = []
    for gid, c in groups.items():
        seen, qual, unverified, reviews, years = set(), [], 0, 0, []
        for p in c['publications']:
            key = norm_doi(p.get('doi')) or (str(p.get('pmid')) if p.get('pmid') else None)
            if not key or key in seen:
                continue
            seen.add(key)
            owners[key].add(gid)
            verified = key in ok_doi or key in ok_pmid
            typ = (p.get('type') or '').lower()
            if typ == 'review':
                reviews += 1
            if p.get('in_scope') is False:
                continue
            if typ in TYPES and (p.get('group_role') or '').lower() in ROLES and 2019 <= int(p.get('year') or 0) <= 2026:
                if verified:
                    qual.append(key)
                    years.append(int(p['year']))
                else:
                    unverified += 1
        pmn = pm.get(gid, {}).get('n_2019_2026', 'NA')
        pmi = int(pmn) if str(pmn).isdigit() else 0
        n = max(pmi, len(qual))
        lv = level(n)
        if lv == 5 and len(c.get('modalities') or []) <= 1 and len(c.get('tasks') or []) <= 1:
            lv = 4
        rows.append({'region': c['region'], 'group_id': gid, 'records': len(c['publications']), 'unique': len(seen),
                     'qualifying_verified': len(qual), 'qualifying_unverified': unverified, 'reviews': reviews,
                     'latest_year': max(years) if years else '', 'pubmed_2019_2026': pmn, 'c1_volume_n': n, 'c1_level': lv,
                     'meets_5_rule': len(qual) >= 5 and bool(years) and max(years) >= 2024,
                     'agent_verdict': (c.get('eligibility_assessment') or {}).get('verdict', '')})
    with (RESEARCH / 'data' / 'eligibility.csv').open('w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(sorted(rows, key=lambda r: (r['region'], -r['qualifying_verified'])))
    shared = [{'id': k, 'groups': ';'.join(sorted(v))} for k, v in owners.items() if len(v) > 1]
    with (RESEARCH / 'data' / 'shared_dois.csv').open('w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=['id', 'groups'])
        w.writeheader()
        w.writerows(shared)
    by = collections.Counter((r['region'], r['meets_5_rule']) for r in rows)
    print('meets 5-rule by region:', {k: v for k, v in by.items() if k[1]}, '| shared DOIs:', len(shared))


if __name__ == '__main__':
    main()
