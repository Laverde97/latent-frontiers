# Selection and analysis protocol — Atlas of AI and diagnostic imaging in oncology

Written on 2026-12-18, before any candidate was searched for or scored. Later changes are listed at the end with their date.

## Central question
How are research groups across Latin America, Continental Europe, the Republic of Ireland and the United Kingdom advancing artificial intelligence and statistical learning for cancer detection, diagnosis, characterization and prognosis through medical imaging?

The four regions have equal weight. Ireland and the UK are not part of "Continental Europe". Northern Ireland belongs to the UK region. The selection is an editorial prioritisation by scientific affinity with the stated topic. It is not an institutional or official ranking, and it does not compare regions as a whole.

## Unit of analysis
A *group* is either a named laboratory or unit, or a stable team: the same senior investigators at the same institution across several publications. A whole university, hospital, funder, consortium or country is not a group. A consortium counts once, under the institution of its coordinating senior investigator. Two groups at the same university are allowed only if they are scientifically independent, meaning they have different principal investigators, projects and lines of work.

## Scope
- **Imaging:** radiology (CT, LDCT, MRI including mpMRI, DWI and DCE, mammography, DBT, ultrasound, elastography, X-ray); nuclear medicine and molecular imaging (PET, PET/CT, PET/MRI, SPECT); digital and computational pathology (WSI, IHC, multiplex immunofluorescence, microscopy); endoscopy (colonoscopy, gastroscopy, capsule, EUS, NBI, video); and other optical imaging (dermoscopy, OCT, hyperspectral, photoacoustic, infrared, fluorescence).
- **Cancers:** any type.
- **Tasks:** detection, CADe and CADx, localisation, segmentation, classification, grading, staging, screening, metastasis, recurrence, response, survival and prognosis, radiomics and radiogenomics, image-based biomarkers, multimodal analysis, reconstruction, registration and longitudinal imaging.

## Eligibility
**Preselection.** A candidate needs all of the following:
1. At least 2 peer-reviewed publications on AI, machine learning or statistical learning applied to cancer imaging, with group members as first, last or corresponding author. Each publication needs a DOI or PMID.
2. At least one of those publications from 2022 or later.
3. An affiliation confirmed by the publication or by an official institutional page.

**Confirmation (before a group enters the final 40).** In addition to preselection:
4. At least 5 relevant, verifiable publications on cancer imaging led by the group. Original research is preferred and the window is 2021 to the search date. Seminal earlier papers may be added.
5. Recent activity, meaning a relevant publication in 2024 or later.
6. The senior investigators still hold the affiliation, checked on an institutional page or in the most recent paper.

**Excluded:**
- groups that work on generic AI with no verifiable oncology-imaging output;
- groups known only from reviews or editorials;
- teams that only use a dataset and show no stable team;
- groups whose identity or affiliation cannot be verified.

## Evaluation window
2019-01-01 to the search date. "Recent" means 2022-01-01 onwards. The five-year analysis window for papers is 2021 to the present.

## Scoring rubric (integers 0 to 5; anchors for 1, 3 and 5; 2 and 4 fall in between)

| Criterion (weight) | 1 | 3 | 5 |
|---|---|---|---|
| C1 Oncological diagnostic imaging research (25%) | Occasional (2–4 papers) | Sustained line (5–14 papers) | Central declared programme (15+ papers) across more than one task or modality |
| C2 AI applied to cancer (20%) | Applies off-the-shelf or commercial models | Develops and trains its own models on cancer data | Develops new AI methods for cancer, published with technical evaluation, across several cancers or tasks |
| C3 Scientific output and methodological quality (15%) | Conference or low-visibility venues only | Several journal papers in established medical-imaging, oncology or AI venues | Repeated lead authorship in leading venues (e.g. Nature family, Lancet family, NEJM AI, Radiology, Medical Image Analysis, IEEE TMI, JCO, Annals of Oncology, MICCAI/NeurIPS main track) |
| C4 Innovation in medical image analysis (10%) | Standard CNN pipelines | Own architectures, radiomics pipelines or benchmarks | Foundation models, self-supervised, multimodal or generative methods, or public benchmarks adopted by others |
| C5 Statistics and scientific validation (10%) | Internal split only | External or multicentre validation with CIs, or explicit statistical modelling (Bayesian, survival, calibration) | Prospective, temporal or geographic validation, or a methodological contribution to evaluation (calibration, uncertainty, reporting guidelines) |
| C6 Clinical and translational research (10%) | No clinical co-authors or setting | Clinical–technical team with retrospective clinical studies | Prospective clinical study, trial, regulatory or clinical deployment |
| C7 Doctoral funding (5%) | No identifiable route | Funded studentships exist at the institution in the area (CDT, DTP, graduate school, national programme) | Group-level funded PhD positions or doctoral network seats documented in the last 24 months |
| C8 International collaboration (5%) | Single institution | National multicentre | International multicentre and co-authorship across countries |

- **0** means verified absence.
- **NA** means "No verificado / not verified". It is never converted to 0.

**Aggregation.** score = 100 × Σ wᵢ sᵢ / (5 × Σ wᵢ), taken over the criteria that are not NA (the weights are renormalised). A second figure, the **lower bound**, sets every NA to 0. A group with an NA in C1, C2 or C3 is not eligible for the final 40.

**Sensitivity.**
- Dirichlet random weights (α = 1 × base weights × 20), 2,000 draws.
- Independent ±1 integer perturbation with probability 1/3 on each score, 2,000 draws.
- Reported for each group: the share of draws in which it stays in its region's top 10.

**Diversity.** It is used only as a tie-breaker, when the score gap is under 3 points. It looks at:
- coverage of modalities, cancers and methods within the region;
- in the UK, representation of England, Scotland, Wales and Northern Ireland when an eligible group exists.

No group is admitted to fill a quota. If a region has fewer than 10 eligible groups, this is reported with its evidence and alternatives for the author's decision.

Venue quality is judged from venue and authorship position. Impact factors are not used. Citation counts appear only in the bibliometric section and only from a named source (OpenAlex), with the query date.

## Publication analysis (per selected group)
- 5–10 unique publications, deduplicated globally by DOI and PMID.
- Each publication is linked to the group through authorship position and affiliation on the paper.
- 30 descriptive fields plus statistical-rigour fields:
  - patient-level split and data-leakage assessment;
  - nested CV;
  - internal, external, temporal, geographic and prospective validation;
  - CIs, bootstrap and significance testing;
  - calibration and decision curves;
  - class imbalance and interobserver variability;
  - spectrum and selection bias;
  - code, data and reproducibility;
  - clinical utility.
- Each field records the level of access: `full_text` or `abstract_only`.
- Reporting guidelines (CLAIM 2024, TRIPOD+AI 2024, STARD-AI, CONSORT-AI and SPIRIT-AI 2020, DECIDE-AI 2022, PRISMA 2020) are kept separate from risk-of-bias tools (PROBAST+AI). Their versions are checked before they are cited.
- Units are never mixed: patients, images, lesions, samples, WSIs and patches are kept apart.
- Metrics across different tasks, datasets or populations are not compared directly.

## Bibliometrics
- **Source:** OpenAlex (with Crossref, PubMed and ORCID for disambiguation). Each indicator carries its query date, window and limitations.
- **Indicators:** output per year, citations, mean and median, h-index (only when author disambiguation is confirmed), co-authorship countries, main venues and open-access share.
- The papers selected for analysis are distinct from a group's total output. Citations are never used as the only quality signal.

## Verification
- Every DOI is checked against Crossref (title similarity ≥ 0.85 and first-author surname match).
- Every PMID is checked against PubMed.
- Retractions and corrections are checked through Crossref `update-to` / `relation` and PubMed publication types.
- Mismatches are excluded or corrected from the primary source.

## Amendments (dated)

**2026-12-18 — operational rules fixed before scoring, after the candidate searches.** The candidate lists were capped at about 8 papers per group, so they cannot measure volume. Volume therefore comes from a reproducible PubMed indicator (`scripts/pubmed_counts.py`). For each group it takes the union of PMIDs over its senior investigators, using the exact author form from the group's own papers plus the city as an affiliation, intersected with AI, cancer and imaging terms, for 2019–2026, with reviews excluded.

**C1 (volume) from the PubMed count:**

| PubMed count | 0–1 | 2–4 | 5–7 | 8–14 | 15–29 | ≥30 |
|---|---|---|---|---|---|---|
| Score | 0 | 1 | 2 | 3 | 4 | 5 |

- A score of 5 also requires more than one modality or task.
- Because PubMed under-indexes computer-science venues, a group may move up by one level when verified conference or computer-science journal papers (DBLP, Semantic Scholar) bring its count past the next threshold. This is recorded in the justification.

**C3 (quality)** comes from the listed lead-authored papers.
- "Leading venues" are: Nature/Lancet/Cell/JAMA/NEJM families, Nature Medicine, Nature Communications, Nature Biomedical Engineering, Lancet Digital Health, Lancet Oncology, Radiology, Radiology: AI, Medical Image Analysis, IEEE TMI, JCO, Annals of Oncology, Cancer Cell, Gut, Gastroenterology, Endoscopy, Journal of Hepatology and MICCAI/NeurIPS main track.

| Profile | Score |
|---|---|
| 3 or more leading venues | 5 |
| 2 leading venues, or 1 plus several established specialty journals | 4 |
| Several established specialty journals (e.g. European Radiology, Modern Pathology, Journal of Pathology, npj Precision Oncology, Medical Physics, Computers in Biology and Medicine, IEEE JBHI) | 3 |
| Mostly mega-journals or MDPI | 2 |
| Conference or low-visibility venues only | 1 |

**C7 and C8**
- Scored only from evidence recorded in the candidate file. Otherwise they are NA.
- An NA in C7 or C8 does not exclude a group, but it is shown, together with its lower bound.

## Amendment 2026-12-19 (applied before release v0.1)

1. **Eligibility rule, reproducible.** `scripts/eligibility.py` counts the group's qualifying papers. A paper qualifies when it is:
   - original or a peer-reviewed conference paper;
   - from 2019–2026;
   - on AI or statistical learning applied to oncological imaging;
   - first, last or corresponding authored by a group member;
   - carrying an identifier verified by `verify_ids.py`;
   - counted once per group.

   A group is eligible with ≥ 5 qualifying papers, at least one of them from 2024 or later. PubMed counts alone never establish eligibility.
2. **C1** is the level of max(PubMed 2019–2026 count, qualifying papers), using the thresholds in `eligibility.py`. This avoids penalising groups that publish in computing venues.
3. **Normalised weights.** wᵢ = weightᵢ / Σ weights. Score = 100 × Σ wᵢ·sᵢ / 5.
4. **Missing criteria (NA).**
   - The primary score redistributes the weight of NA criteria over the observed ones; this choice was pre-registered.
   - Also reported: the lower bound (NA = 0), the upper bound (NA = 5), regional-median imputation and coverage (Σ of observed weights).
   - Selections whose top-10 status changes under the lower-bound or median rule are flagged (†) as dependent on missing data.
5. **Ineligible groups** are scored for transparency but not ranked.
6. **Independence.** A group whose qualifying output is predominantly joint with another selected group is treated as part of that group's network rather than as an independent group. Case: Sheffield NEOPATH with Warwick TIA.
7. **Shortfalls.** If a region has fewer than 10 eligible groups (Republic of Ireland at v0.1), the verified list is shown without filling the quota.
8. **Bibliography** contains only identifiers verified with Crossref/PubMed, plus papers in the in-depth dossiers. `scripts/reconcile.py` documents every count.

## Amendment 2026-12-22 (v0.2): thematic scope of qualifying papers

The 5-paper rule now also requires each qualifying paper to be about cancer or a cancer precursor (for example, adenomatous polyp detection as colorectal cancer screening). Papers on non-oncological diseases are marked `in_scope: false` in the evidence, with the reason in `scope_note`, and do not count. The correction was triggered by the investigation summaries (batch B3): 4 of KU Leuven's 6 papers (eu-leuven) are about ulcerative colitis; with 2 papers in scope the group no longer meets the rule and leaves the Continental Europe selection; the next eligible group (eu-ki-rantalainen) takes its place. The threshold was not lowered to keep any group. The 2026-12-22 coverage searches (LATAM pass 3, Ireland pass 4, Markowetz) added 18 candidates, none of which meets the rule; uk-edinburgh-nailon-radiomics reaches 5 verified papers but keeps its earlier scope exclusion (radiotherapy-toxicity prediction).
