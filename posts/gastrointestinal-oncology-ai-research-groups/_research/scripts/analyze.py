"""Weighted scores and sensitivity analysis (stdlib only).

Reads ../data/candidates.csv and ../data/scores.csv, writes ../data/results.csv
and ../data/sensitivity.csv. Protocol: ../METHODOLOGY.md.
"""
import csv
import random
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / 'data'

BASE = {'relevance': 25, 'publications': 20, 'clinical': 20, 'recent': 10,
        'innovation': 10, 'collaboration': 10, 'open_science': 5}
TOP_N = 5
DRAWS = 10_000
SEED = 20261211


def scenarios():
    keys = list(BASE)
    out = {
        'base': BASE,
        'equal': {k: 1 for k in keys},
        'clinical_heavy': {**BASE, 'clinical': 40, 'publications': 20, 'innovation': 5},
        'technology_heavy': {**BASE, 'innovation': 30, 'open_science': 15, 'clinical': 10},
    }
    for k in keys:
        out[f'without_{k}'] = {c: w for c, w in BASE.items() if c != k}
    return out


def score(values, weights, fill=None):
    """0-100 score. With fill=None, weights are renormalised over observed criteria."""
    num = den = 0.0
    for criterion, weight in weights.items():
        value = values[criterion] if values[criterion] is not None else fill
        if value is None:
            continue
        num += weight * value
        den += weight
    return 20 * num / den


def ranks(table, weights):
    """Rank within one region; ties share the best rank."""
    s = {g: score(v, weights) for g, v in table.items()}
    return {g: 1 + sum(other > s[g] + 1e-9 for other in s.values()) for g in s}


def load():
    with open(DATA / 'candidates.csv', newline='', encoding='utf-8') as f:
        groups = {r['group_id']: r for r in csv.DictReader(f) if r['status'] != 'excluded'}
    values = {g: {} for g in groups}
    with open(DATA / 'scores.csv', newline='', encoding='utf-8') as f:
        for row in csv.DictReader(f):
            raw = row['score']
            value = None if raw == 'NA' else int(raw)
            assert value is None or 0 <= value <= 5, row
            assert row['justification'].strip(), row
            values[row['group_id']][row['criterion']] = value
    for g, v in values.items():
        assert set(v) == set(BASE), f'{g}: missing criteria {set(BASE) - set(v)}'
    return groups, values


def write(name, rows):
    with open(DATA / name, 'w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


def main():
    groups, values = load()
    results, sensitivity = [], []
    rng = random.Random(SEED)
    noise_rng = random.Random(SEED + 1)
    for region in sorted({g['region'] for g in groups.values()}):
        table = {g: values[g] for g in sorted(groups) if groups[g]['region'] == region}
        by_scenario = {name: ranks(table, w) for name, w in scenarios().items()}
        top = {g: 0 for g in table}
        drawn = {g: [] for g in table}
        for _ in range(DRAWS):
            # Normalised unit exponentials are a draw from Dirichlet(1, ..., 1).
            weights = {k: rng.expovariate(1) for k in BASE}
            for g, rank in ranks(table, weights).items():
                drawn[g].append(rank)
                top[g] += rank <= TOP_N
        # Scorer error: every observed score moves by -1, 0 or +1 (clipped to 0-5).
        noisy_top = {g: 0 for g in table}
        for _ in range(DRAWS):
            noisy = {g: {k: None if x is None else min(5, max(0, x + noise_rng.choice((-1, 0, 1))))
                         for k, x in v.items()} for g, v in table.items()}
            for g, rank in ranks(noisy, BASE).items():
                noisy_top[g] += rank <= TOP_N
        for g, v in table.items():
            ordered = sorted(drawn[g])
            results.append({
                'group_id': g, 'region': region,
                'score': f'{score(v, BASE):.1f}',
                'lower': f'{score(v, BASE, fill=0):.1f}',
                'upper': f'{score(v, BASE, fill=5):.1f}',
                'missing_criteria': sum(x is None for x in v.values()),
                'rank': by_scenario['base'][g],
                'best_rank': min(r[g] for r in by_scenario.values()),
                'worst_rank': max(r[g] for r in by_scenario.values()),
                'random_rank_p05': ordered[int(0.05 * DRAWS)],
                'random_rank_p95': ordered[int(0.95 * DRAWS)],
                'share_top5': f'{top[g] / DRAWS:.3f}',
                'share_top5_scorer_error': f'{noisy_top[g] / DRAWS:.3f}',
            })
            for name, w in scenarios().items():
                sensitivity.append({'group_id': g, 'region': region, 'scenario': name,
                                    'score': f'{score(v, w):.1f}', 'rank': by_scenario[name][g]})
    results.sort(key=lambda r: (r['region'], r['rank'], r['group_id']))
    write('results.csv', results)
    write('sensitivity.csv', sensitivity)
    for r in results:
        print(r['region'], r['rank'], r['group_id'], r['score'], f"[{r['lower']}-{r['upper']}]")


if __name__ == '__main__':
    main()
