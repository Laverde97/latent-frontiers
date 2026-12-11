# Research material for the article

Underscore folders are not rendered or copied by Quarto.

| Path | Content |
|---|---|
| `METHODOLOGY.md` | Protocol and rubric, with dated changes |
| `evidence/` | Raw evidence collected per region (queries, candidates, publications) |
| `data/` | CSV datasets and the trimmed Natural Earth basemap |
| `scripts/` | Python, standard library only |

## Reproduce

Offline (from the stored evidence), in order:

    python3 scripts/build_data.py
    python3 scripts/analyze.py
    python3 scripts/make_figures.py

Needs network; results can change as PubMed and Crossref are updated:

    python3 scripts/verify_ids.py
    python3 scripts/count_originals.py
    python3 scripts/make_bib.py

Publication-level fields come from `evidence/*.json`; scores, justifications and topic coding are written in `build_data.py`. Evidence and scores were produced by an AI assistant (Claude) and have not been checked by a second rater.
