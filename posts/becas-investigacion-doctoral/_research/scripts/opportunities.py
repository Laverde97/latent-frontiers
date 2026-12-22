"""Consolidate PhD funding opportunities (_research/evidence/opportunities-*.json, Spanish mirrors *.es.json)
into _data/opportunities.json, with validation, de-duplication, group linking and EUR conversion.

Rules:
- A record without an official_url, or whose amounts/deadlines lack a source, is kept but flagged.
- Status is re-checked against TODAY: an OPEN/UPCOMING record whose ISO deadline is past becomes CLOSED.
- EUR conversion uses the ECB reference rates recorded in evidence/living-costs.json (date shown on the site).
"""
import json
import re
from datetime import date
from common import DATA, RESEARCH

TODAY = date(2026, 12, 22)
PV = 'Pendiente de verificación'
STATUSES = ['OPEN', 'UPCOMING_CONFIRMED', 'RECURRING_NOT_CONFIRMED', 'CLOSED', 'ELIGIBILITY_TO_CONFIRM', 'NOT_ELIGIBLE_CO']
MODELS = ['scholarship', 'salaried_contract', 'tuition_waiver', 'mobility_grant', 'loan_scholarship', 'mixed']
TEXT_FIELDS = ['title', 'topic', 'research_costs', 'health_insurance', 'relocation', 'travel', 'other_benefits', 'academic_eligibility',
               'nationality_restrictions', 'eligible_colombian_note', 'english_requirement', 'notes', 'funding_type_detail']


def norm_title(s):
    return re.sub(r'[^a-z0-9]+', ' ', (s or '').lower()).strip()


def iso(d):
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})', str(d or ''))
    return date(int(m[1]), int(m[2]), int(m[3])) if m else None


def fx_table():
    p = RESEARCH / 'evidence' / 'living-costs.json'
    if not p.exists():
        return None, {}
    fx = json.loads(p.read_text(encoding='utf-8')).get('fx') or {}
    rates = {k: v for k, v in (fx.get('rates_to_EUR') or {}).items() if isinstance(v, (int, float)) and v > 0}
    # COP is not an ECB currency: derive COP per EUR from the official TRM (COP per USD) and the ECB USD rate.
    if 'COP' not in rates and fx.get('cop_trm_per_usd') and rates.get('USD'):
        rates['COP'] = round(fx['cop_trm_per_usd'] * rates['USD'], 2)
        fx = dict(fx, cop_per_eur_derived=rates['COP'])
    return fx, rates


def to_eur(x, rates):
    if not isinstance(x, dict) or not isinstance(x.get('amount'), (int, float)):
        return None
    cur = x.get('currency')
    if cur == 'EUR':
        return round(x['amount'])
    r = rates.get(cur)
    # rates_to_EUR is "units of currency per 1 EUR" (ECB convention)
    return round(x['amount'] / r) if r else None


# Records held back from the public directory until their source is confirmed on an institutional domain (editorial review 2026-12-22).
HOLD = {'ie-sphere-phd-2027': 'official_url is an application form (jotform), not the programme page',
        'ie-tudublin-rinn-ai-graph-pathology-meade-2026': 'source is a Google Sites page, not tudublin.ie; authenticity unconfirmed'}


def main():
    recs, es_map, issues = [], {}, []
    for f in sorted((RESEARCH / 'evidence').glob('opportunities-*.json')):
        d = json.loads(f.read_text(encoding='utf-8'))
        if f.stem.endswith('.es'):
            for o in d.get('opportunities', []):
                es_map[o['id']] = o
            continue
        for o in d.get('opportunities', []):
            o['_region'] = d.get('region')
            recs.append(o)
    fx, rates = fx_table()
    groups = {g['id']: g for g in json.loads((DATA / 'groups.json').read_text(encoding='utf-8'))}
    out, seen = [], {}
    for o in recs:
        k = (norm_title(o.get('title')), (o.get('university') or '').lower())
        if k in seen:  # duplicate across regional files: merge group links
            seen[k]['group_ids'] = sorted(set(seen[k].get('group_ids') or []) | set(o.get('group_ids') or []))
            continue
        seen[k] = o
        if o.get('id') in HOLD:
            issues.append((o.get('id'), 'held back', HOLD[o['id']]))
            continue
        if o.get('status') not in STATUSES:
            issues.append((o.get('id'), 'unknown status', o.get('status')))
        if o.get('funding_model') not in MODELS:
            issues.append((o.get('id'), 'unknown funding_model', o.get('funding_model')))
        if not str(o.get('official_url') or '').startswith('http'):
            if str(o.get('discovery_url') or '').startswith('http'):
                o['official_url'] = o['discovery_url']
                o['link_kind'] = 'discovery'
                issues.append((o.get('id'), 'link from discovery portal (official page not located)', o['discovery_url']))
            else:
                issues.append((o.get('id'), 'no official_url', ''))
        dl = iso(o.get('deadline'))
        if dl and dl < TODAY and o.get('status') in ('OPEN', 'UPCOMING_CONFIRMED'):
            issues.append((o.get('id'), 'deadline passed -> CLOSED', o.get('deadline')))
            o['status'] = 'CLOSED'
        o['group_ids'] = [x for x in (o.get('group_ids') or []) if x in groups]
        o['stipend_annual_eur'] = to_eur(o.get('stipend_annual'), rates)
        o['fully_funded'] = (o.get('tuition_international_covered') == 'yes' and isinstance(o.get('stipend_annual'), dict)
                           and isinstance(o['stipend_annual'].get('amount'), (int, float)))
        es = es_map.get(o.get('id')) or {}
        for fld in TEXT_FIELDS:
            if es.get(fld) and es.get(fld) != o.get(fld):
                o[f'{fld}_es'] = es[fld]
        o['region'] = o.pop('_region', None)
        out.append(o)
    out.sort(key=lambda o: (STATUSES.index(o['status']) if o.get('status') in STATUSES else 9, o.get('country') or '', o.get('title') or ''))
    payload = {'generated': TODAY.isoformat(), 'fx': fx, 'n': len(out), 'opportunities': out}
    (DATA / 'opportunities.json').write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding='utf-8')
    lines = ['# Opportunity validation', '', f'Records: {len(out)} (raw {len(recs)}); issues: {len(issues)}', '']
    lines += [f'- {a}: {b} {c}' for a, b, c in issues]
    (RESEARCH / 'data' / 'opportunities_check.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    from collections import Counter
    print('opportunities', len(out), 'issues', len(issues), Counter(o['status'] for o in out), Counter(o['funding_model'] for o in out))


if __name__ == '__main__':
    main()
