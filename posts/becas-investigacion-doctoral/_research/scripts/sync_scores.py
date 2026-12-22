"""Write _data/scores.json: manual C2-C8 (Opus review) + computed C1 and eligibility (eligibility.csv).

- C1 = c1_level from eligibility.py for every group (the previous manual C1 is kept as C1_v1 for audit).
- eligible = meets_5_rule AND not scope-excluded. Scope exclusions (e.g. radiotherapy toxicity, not imaging
  for detection/characterisation/prognosis) are kept from the earlier review in field scope_exclusion.
Run order: verify_ids.py -> eligibility.py -> sync_scores.py -> score.py -> build_data.py -> build_pages.py
"""
import csv
import json
from common import DATA, RESEARCH
from manual_scores_la_ie import S as LA_IE

SCOPE_KEYWORDS = ('toxicity', 'radiotherapy toxicity', 'not imaging', 'out of scope', 'scope')


def main():
    path = DATA / 'scores.json'
    data = json.loads(path.read_text(encoding='utf-8'))
    el = {r['group_id']: r for r in csv.DictReader((RESEARCH / 'data' / 'eligibility.csv').open(encoding='utf-8'))}
    for gid, v in LA_IE.items():
        s = data.get(gid, {})
        s.update({'region': el[gid]['region'], 'C2': v[0], 'C3': v[1], 'C4': v[2], 'C5': v[3], 'C6': v[4],
                  'C7': v[5], 'C8': v[6]})
        if v[7]:
            s['note'], s['note_es'] = v[7], v[8]
        data[gid] = s
    for gid, e in el.items():
        s = data.setdefault(gid, {'region': e['region'], **{f'C{i}': None for i in range(2, 9)}})
        if 'C1_v1' not in s and s.get('C1') is not None:
            s['C1_v1'] = s['C1']
        s['C1'] = int(e['c1_level'])
        reason = s.get('exclusion_reason') or ''
        if s.get('eligible') is False and any(k in reason.lower() for k in SCOPE_KEYWORDS):
            s['scope_exclusion'] = reason
        n, latest = int(e['qualifying_verified']), e['latest_year']
        if s.get('independence_exclusion'):
            s['eligible'], s['exclusion_reason'] = False, s['independence_exclusion']
            s['exclusion_reason_es'] = s.get('independence_exclusion_es')
        elif s.get('scope_exclusion'):
            s['eligible'], s['exclusion_reason'] = False, s['scope_exclusion']
        elif e['meets_5_rule'] == 'True':
            s['eligible'], s['exclusion_reason'], s['exclusion_reason_es'] = True, None, None
        else:
            s['eligible'] = False
            if n < 5:
                s['exclusion_reason'] = f'Fewer than 5 verified qualifying papers (n = {n})'
                s['exclusion_reason_es'] = f'Menos de 5 artículos verificados que cumplen los criterios (n = {n})'
            else:
                s['exclusion_reason'] = f'No qualifying paper from 2024 onwards (latest {latest})'
                s['exclusion_reason_es'] = f'Ningún artículo que cumpla los criterios desde 2024 (último: {latest})'
        s['qualifying_verified'] = n
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
    print('groups', len(data), 'eligible', sum(1 for s in data.values() if s.get('eligible')),
          'by region', {r: sum(1 for s in data.values() if s['region'] == r and s.get('eligible'))
                        for r in ('latam', 'continental-europe', 'ireland', 'uk')})


if __name__ == '__main__':
    main()
