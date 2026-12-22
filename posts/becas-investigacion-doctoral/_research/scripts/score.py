"""Weighted scores, bounds, missing-data checks and sensitivity (METHODOLOGY.md). Stdlib only.

Input: _data/scores.json  {"<group_id>": {"region": "...", "C1": int|null, ..., "C8": int|null, "eligible": bool}}
Weights are normalised to sum to one (w_i = W_i / 100). With s_i in 0..5:

  score (primary, pre-registered) = 100 * sum_obs(w_i * s_i / 5) / sum_obs(w_i)   (missing weights redistributed)
  lower bound                     = 100 * sum_all(w_i * s_i / 5), missing s_i = 0
  upper bound                     = 100 * sum_all(w_i * s_i / 5), missing s_i = 5
  median-imputed                  = missing s_i replaced by the region median of that criterion
  coverage                        = sum_obs(w_i)  (share of the total weight backed by evidence)

When nothing is missing all four scores coincide and equal 100 * sum(w_i * s_i / 5).
Outputs in _research/data/: scores.csv, sensitivity.csv, missing_data_check.csv
"""
import csv
import json
import random
import statistics
from common import DATA, RESEARCH, REGIONS

W = {'C1': 25, 'C2': 20, 'C3': 15, 'C4': 10, 'C5': 10, 'C6': 10, 'C7': 5, 'C8': 5}
WN = {k: v / sum(W.values()) for k, v in W.items()}
assert abs(sum(WN.values()) - 1) < 1e-12
TOP = 10
DRAWS = 2000
SEED = 20261218


def score(s, w=WN):
    obs = [k for k in w if s.get(k) is not None]
    den = sum(w[k] for k in obs)
    return 100 * sum(w[k] * s[k] / 5 for k in obs) / den if den else 0.0


def filled(s, value, w=WN):
    return 100 * sum(w[k] * ((s[k] if s.get(k) is not None else value(k)) / 5) for k in w)


def coverage(s, w=WN):
    return sum(w[k] for k in w if s.get(k) is not None)


def gamma_weights(rng):
    g = {k: rng.gammavariate(v * 20, 1) for k, v in WN.items()}
    t = sum(g.values())
    return {k: v / t for k, v in g.items()}


def ranking(groups, key):
    return [g for g, _ in sorted(groups.items(), key=lambda kv: -key(kv[1]))]


def main():
    data = json.loads((DATA / 'scores.json').read_text(encoding='utf-8'))
    rng = random.Random(SEED)
    rows, sens, miss = [], [], []
    for region in REGIONS:
        groups = {g: s for g, s in data.items() if s['region'] == region and s.get('eligible', True)}
        if not groups:
            continue
        med = {k: statistics.median([s[k] for s in groups.values() if s.get(k) is not None] or [0]) for k in W}
        w_hits = {g: 0 for g in groups}
        p_hits = {g: 0 for g in groups}
        ranks = {g: [] for g in groups}
        for _ in range(DRAWS):
            w = gamma_weights(rng)
            for g in ranking(groups, lambda s: score(s, w))[:TOP]:
                w_hits[g] += 1
            pert = {}
            for g, s in groups.items():
                ps = dict(s)
                for k in W:
                    if ps.get(k) is not None and rng.random() < 1 / 3:
                        ps[k] = min(5, max(0, ps[k] + rng.choice((-1, 1))))
                pert[g] = ps
            order = ranking(pert, score)
            for i, g in enumerate(order, 1):
                ranks[g].append(i)
            for g in order[:TOP]:
                p_hits[g] += 1
        primary = sorted(groups.items(), key=lambda kv: (-score(kv[1]), -filled(kv[1], lambda k: 0)))
        top_primary = {g for g, _ in primary[:TOP]}
        alt = {'lower': ranking(groups, lambda s: filled(s, lambda k: 0)),
               'median': ranking(groups, lambda s: filled(s, lambda k: med[k])),
               'upper': ranking(groups, lambda s: filled(s, lambda k: 5))}
        for rank, (g, s) in enumerate(primary, 1):
            nas = [k for k in W if s.get(k) is None]
            rr = sorted(ranks[g])
            rows.append({'region': region, 'rank': rank, 'group_id': g,
                         **{k: '' if s.get(k) is None else s[k] for k in W},
                         'score': round(score(s), 1), 'lower_bound': round(filled(s, lambda k: 0), 1),
                         'upper_bound': round(filled(s, lambda k: 5), 1),
                         'median_imputed': round(filled(s, lambda k: med[k]), 1),
                         'coverage': round(coverage(s), 2), 'na': ';'.join(nas)})
            sens.append({'region': region, 'group_id': g,
                         'top10_random_weights': round(w_hits[g] / DRAWS, 3),
                         'top10_perturbed_scores': round(p_hits[g] / DRAWS, 3),
                         'rank_median': statistics.median(rr),
                         'rank_p05': rr[int(0.05 * len(rr))], 'rank_p95': rr[int(0.95 * len(rr)) - 1]})
            if nas or any((g in top_primary) != (g in a[:TOP]) for a in alt.values()):
                miss.append({'region': region, 'group_id': g, 'na': ';'.join(nas), 'coverage': round(coverage(s), 2),
                             'rank_primary': rank, **{f'rank_{n}': a.index(g) + 1 for n, a in alt.items()},
                             'top10_primary': g in top_primary,
                             **{f'top10_{n}': g in a[:TOP] for n, a in alt.items()},
                             'selection_depends_on_na_rule': any((g in top_primary) != (g in a[:TOP])
                                                                 for n, a in alt.items() if n != 'upper')})
        # Ineligible groups are scored for transparency but never ranked or selected.
        for g, s in data.items():
            if s['region'] == region and not s.get('eligible', True):
                rows.append({'region': region, 'rank': '', 'group_id': g, **{k: '' if s.get(k) is None else s[k] for k in W},
                             'score': round(score(s), 1), 'lower_bound': round(filled(s, lambda k: 0), 1),
                             'upper_bound': round(filled(s, lambda k: 5), 1),
                             'median_imputed': round(filled(s, lambda k: med[k]), 1),
                             'coverage': round(coverage(s), 2), 'na': ';'.join(k for k in W if s.get(k) is None)})
    out = RESEARCH / 'data'
    for name, rr in (('scores.csv', rows), ('sensitivity.csv', sens), ('missing_data_check.csv', miss)):
        if not rr:
            continue
        with (out / name).open('w', newline='', encoding='utf-8') as f:
            w = csv.DictWriter(f, fieldnames=list(rr[0].keys()))
            w.writeheader()
            w.writerows(rr)
    for r in rows:
        if r['rank'] and r['rank'] <= 12:
            print(r['region'][:6], r['rank'], r['group_id'], r['score'], r['lower_bound'], r['upper_bound'], r['coverage'], r['na'])
    dep = [m for m in miss if m['selection_depends_on_na_rule']]
    print('groups whose top-10 status depends on the missing-data rule:', [(m['region'], m['group_id']) for m in dep])


if __name__ == '__main__':
    main()
