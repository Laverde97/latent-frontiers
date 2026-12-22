"""Reproducible reconciliation of publication counts (raw records, unique publications, verified identifiers,
duplicates, shared DOIs, in-depth analyses, bibliography). Writes _research/data/reconciliation.md."""
import csv
import json
import re
from collections import Counter
from common import RESEARCH, POST, load_evidence, norm_doi


def key(p):
    return norm_doi(p.get('doi')) or (f"pmid:{p['pmid']}" if p.get('pmid') else None)


def main():
    raw, per_group = [], {}
    for region, ev in load_evidence().items():
        for c in ev.get('candidates', []):
            for p in c.get('publications', []):
                raw.append((region, c['id'], key(p)))
    no_id = sum(1 for r in raw if r[2] is None)
    within = Counter((g, k) for _, g, k in raw if k)
    dup_within = sum(n - 1 for n in within.values() if n > 1)
    groups_per_pub = {}
    for (g, k) in within:
        groups_per_pub.setdefault(k, set()).add(g)
    unique_screen = set(groups_per_pub)
    shared = {k: v for k, v in groups_per_pub.items() if len(v) > 1}
    deep_raw, deep_unique = [], set()
    for f in sorted((RESEARCH / 'deep').glob('*.json')):
        if f.stem.endswith('.es'):
            continue
        for p in json.loads(f.read_text(encoding='utf-8')).get('publications', []):
            deep_raw.append(key(p)); deep_unique.add(key(p))
    checks = list(csv.DictReader((RESEARCH / 'data' / 'identifier_checks.csv').open(encoding='utf-8')))
    st = Counter(r['status'] for r in checks)
    ver_ids = {norm_doi(r['doi']) or f"pmid:{r['pmid']}" for r in checks if r['status'] == 'verified'}
    all_unique = unique_screen | deep_unique
    bib = (POST / 'references.bib').read_text(encoding='utf-8')
    bib_n = len(re.findall(r'^@', bib, flags=re.M))
    bib_dois = {norm_doi(d) for d in re.findall(r'doi = \{([^}]*)\}', bib)}
    L = ['# Conciliación de conteos de publicaciones', '', 'Generado por `_research/scripts/reconcile.py`; reproducible a partir de `evidence/`, `deep/`, `data/identifier_checks.csv` y `references.bib`.', '',
         '| Concepto | n | Definición |', '|---|---|---|',
         f'| Registros brutos de cribado | {len(raw)} | Una fila por (grupo, publicación) en los archivos de evidencia |',
         f'| Registros sin DOI ni PMID | {no_id} | No verificables por identificador |',
         f'| Duplicados dentro de un mismo grupo | {dup_within} | Misma publicación listada más de una vez para el grupo (varias pasadas) |',
         f'| Publicaciones únicas del cribado | {len(unique_screen)} | Identificadores distintos (DOI o PMID) |',
         f'| Publicaciones compartidas entre grupos | {len(shared)} | Mismo identificador en dos o más grupos; se cuenta una vez |',
         f'| Registros de los dossieres en profundidad | {len(deep_raw)} | Fichas de artículos analizados |',
         f'| Publicaciones únicas analizadas en profundidad | {len(deep_unique)} | |',
         f'| Publicaciones únicas en total (cribado ∪ dossieres) | {len(all_unique)} | |',
         f'| Filas de verificación de identificadores | {len(checks)} | Una por (grupo, publicación) con identificador, incluidas las de los dossieres |',
         f'| … verificadas / no coinciden / sin resolver | {st["verified"]} / {st["mismatch"]} / {st["unresolved"]} | Crossref y PubMed (título, primer autor, año) |',
         f'| Identificadores únicos verificados | {len(ver_ids)} | |',
         f'| Publicaciones únicas con identificador verificado | {len(all_unique & ver_ids)} | |',
         f'| Entradas BibTeX | {bib_n} | Identificadores verificados del cribado, publicaciones de los dossieres y DOIs citados en sus líneas de investigación, resueltos en Crossref |',
         f'| Publicaciones únicas sin entrada BibTeX | {len(all_unique - bib_dois)} | Sin verificación, sin DOI (solo PMID) o no resueltas en Crossref |', '',
         '## Publicaciones compartidas', '', '| Identificador | Grupos |', '|---|---|']
    L += [f'| {k} | {", ".join(sorted(v))} |' for k, v in sorted(shared.items())]
    L += ['', '## Identificadores no verificados', '', '| Grupo | DOI | PMID | Estado |', '|---|---|---|---|']
    L += [f"| {r['group_id']} | {r['doi']} | {r['pmid']} | {r['status']} |" for r in checks if r['status'] != 'verified']
    (RESEARCH / 'data' / 'reconciliation.json').write_text(json.dumps({'raw': len(raw), 'unique_screening': len(unique_screen),
        'shared': len(shared), 'deep_unique': len(deep_unique), 'unique_total': len(all_unique),
        'verified_unique': len(all_unique & ver_ids), 'bib': bib_n}, indent=1), encoding='utf-8')
    out = RESEARCH / 'data' / 'reconciliation.md'
    out.write_text('\n'.join(L) + '\n', encoding='utf-8')
    print('\n'.join(L[4:20]))


if __name__ == '__main__':
    main()
