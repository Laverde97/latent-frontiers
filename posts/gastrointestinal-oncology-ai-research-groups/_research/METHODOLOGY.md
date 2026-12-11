# Selection and scoring protocol

Written on 2026-12-11, before any group was searched for or scored. Later changes are listed at the end.

## Question
Which research groups in Europe and in Latin America show direct, verifiable scientific work on artificial intelligence for gastrointestinal endoscopy or colonoscopy, and how strong is the public evidence for each? This is a regional editorial selection, not a global ranking.

## Unit of analysis
A *group*: a named laboratory or unit, or a stable team (same senior investigators and institution across publications). Not a whole university or country. A multinational consortium counts once, under the institution of its coordinating senior investigator.

## Eligibility
Included only if all hold:
1. At least 2 peer-reviewed publications on AI applied to GI endoscopy or colonoscopy (video, images or procedure data) where group members are first, last or corresponding author, each with a DOI or PMID.
2. At least one of them published in 2022 or later.
3. Affiliation confirmed by the publication or an official institutional page.

Excluded: only radiology, histopathology, molecular oncology or generic medical AI; only reviews, editorials or dataset use without a stable team; identity or affiliation cannot be verified.

## Evaluation window
Publications from 2019-01-01 to the search date. "Recent" means 2023-01-01 onwards.

## Scoring rubric (0 to 5, integers)

| Criterion (weight) | 1 | 3 | 5 |
|---|---|---|---|
| Direct relevance (25%) | AI-endoscopy is an occasional side line (2 papers) | A sustained line of work (5–9 papers) | A central, declared programme (10+ papers) covering more than one task or organ |
| Publication quality and impact (20%) | Conference or low-visibility venues only | Several peer-reviewed journal articles, some in established gastroenterology or medical imaging venues | Repeated lead authorship in leading venues (e.g. Gut, Gastroenterology, Lancet family, Endoscopy, GIE, Medical Image Analysis, IEEE TMI) |
| Clinical validation (20%) | Retrospective, internal test only | External or multicentre retrospective validation, or a prospective observational study | Led a randomised trial or a prospective multicentre clinical evaluation |
| Recent activity (10%) | One relevant paper since 2023 | 3–5 since 2023 | 8+ since 2023 |
| Technological innovation (10%) | Applies existing or commercial systems | Develops its own models | Introduces new methods or benchmarks (e.g. self-supervision, temporal or foundation models) published with technical evaluation |
| Collaboration (10%) | Single institution, single discipline | National multicentre or documented clinical–engineering team | International multicentre and clinical–engineering authorship |
| Open science (5%) | Code or data only on request | One public dataset, code repository or registered protocol | Public data and code with documentation, reused by others |

- 0 means **verified absence**: the evidence was looked for and shows the item does not exist.
- 2 and 4 are used when evidence falls between anchors.
- `NA` means **evidence not found or not checked**. It is never converted to 0.

Publication quality is judged from venue and authorship position. No journal impact factors or citation counts are used unless retrieved from a named source with a date.

## Aggregation
`score = 20 × Σ(w_i · s_i)` on a 0–100 scale. With `NA`, the central score renormalises the weights over observed criteria, and lower and upper bounds set the missing values to 0 and 5.

## Sensitivity analysis
Equal weights; clinical-heavy; technology-heavy; each criterion left out in turn; 10,000 random weight vectors (Dirichlet(1,…,1), fixed seed). Report each group's rank range and the share of draws in the regional top 5.

## Selection
Up to 5 groups per region, by central score under the base weights, with rank stability reported. If fewer than 5 are eligible, fewer are published. Funding and vacancies never enter the score.

## Limitations known in advance
One scorer (an AI assistant) with no inter-rater reliability; public evidence favours English-language and well-documented groups; authorship position is an imperfect proxy for leadership.

## Changes after the first version
- 2026-12-11, **after** seeing the base results: added a scorer-error analysis (each observed score shifted by -1, 0 or +1 at random, 10,000 draws), because European scores were too close to be separated. Rubric, weights, selection rule and scores were not changed.
- 2026-12-11, after independent review: HC-FMUSP's clinical-validation score corrected from 4 to 5 (the anchor says "led a randomised trial"). This changes the Latin American top five (HC-FMUSP in, BIVL2ab out). Topic coding of areas and public data corrected for Würzburg, Porto, SimulaMet and CIM@LAB; scores unaffected.
- Observed limitation: Latin American publication counts were taken manually and are not itemised, so they cannot be audited from the CSVs.
- Observed limitation: the anchors for relevance and recent activity saturate for most European groups, so 35% of the weight does not discriminate among them.
