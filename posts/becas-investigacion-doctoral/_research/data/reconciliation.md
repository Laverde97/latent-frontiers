# Conciliación de conteos de publicaciones

Generado por `_research/scripts/reconcile.py`; reproducible a partir de `evidence/`, `deep/`, `data/identifier_checks.csv` y `references.bib`.

| Concepto | n | Definición |
|---|---|---|
| Registros brutos de cribado | 748 | Una fila por (grupo, publicación) en los archivos de evidencia |
| Registros sin DOI ni PMID | 0 | No verificables por identificador |
| Duplicados dentro de un mismo grupo | 0 | Misma publicación listada más de una vez para el grupo (varias pasadas) |
| Publicaciones únicas del cribado | 745 | Identificadores distintos (DOI o PMID) |
| Publicaciones compartidas entre grupos | 3 | Mismo identificador en dos o más grupos; se cuenta una vez |
| Registros de los dossieres en profundidad | 25 | Fichas de artículos analizados |
| Publicaciones únicas analizadas en profundidad | 25 | |
| Publicaciones únicas en total (cribado ∪ dossieres) | 749 | |
| Filas de verificación de identificadores | 773 | Una por (grupo, publicación) con identificador, incluidas las de los dossieres |
| … verificadas / no coinciden / sin resolver | 760 / 3 / 10 | Crossref y PubMed (título, primer autor, año) |
| Identificadores únicos verificados | 736 | |
| Publicaciones únicas con identificador verificado | 736 | |
| Entradas BibTeX | 766 | Identificadores verificados del cribado, publicaciones de los dossieres y DOIs citados en sus líneas de investigación, resueltos en Crossref |
| Publicaciones únicas sin entrada BibTeX | 15 | Sin verificación, sin DOI (solo PMID) o no resueltas en Crossref |

## Publicaciones compartidas

| Identificador | Grupos |
|---|---|
| 10.1002/mp.16812 | la-cinvestav-gomezflores, la-ufrj-peb |
| 10.1007/s11517-023-02928-6 | la-cinvestav-gomezflores, la-ufrj-peb |
| 10.1111/jop.13477 | la-fop-unicamp, la-usp-hn-kowalski |

## Identificadores no verificados

| Grupo | DOI | PMID | Estado |
|---|---|---|---|
| ie-dcu-oconnor-mazo-insight | 10.48550/arxiv.2202.08680 |  | unresolved |
| ie-ucd-cs-saadeldin-melanoma | 10.1109/eiecc64539.2024.10929611 |  | mismatch |
| ie-nci-muntean-breast-histo | 10.1145/3529399.3529426 |  | mismatch |
| ie-ucd-cs-campbell-rcc | 10.48550/arxiv.2609.26463 |  | unresolved |
| ie-ucd-cs-campbell-rcc | 10.48550/arxiv.2609.26492 |  | unresolved |
| ie-ucd-cs-campbell-rcc | 10.48550/arxiv.2609.26578 |  | unresolved |
| ie-ucd-cs-campbell-rcc | 10.48550/arxiv.2611.09583 |  | unresolved |
| ie-ucd-cs-campbell-rcc | 10.48550/arxiv.2612.05576 |  | unresolved |
| ie-ucd-cs-campbell-rcc | 10.48550/arxiv.2612.05585 |  | unresolved |
| ie-ucd-cs-campbell-rcc | 10.48550/arxiv.2610.14151 |  | unresolved |
| ie-mtu-cork-oreilly-ye-multimodal | 10.48550/arxiv.2603.29977 |  | unresolved |
| ie-atu-sligo-unnikrishnan-supp4 | 10.48550/arxiv.2607.07553 |  | unresolved |
| uk-ucl-endoscopy-lovat-stoyanov-supp2 | 10.1364/boe.473446 | 36874484 | mismatch |
