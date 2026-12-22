# Deep dossier schema (one file per selected group: `_research/deep/<group_id>.json`)

English only. Spanish is produced later by a translation pass. Every factual statement carries a source: a DOI, a PMID or a URL with its access date. Use `null` or `"Pendiente de verificación"` / `"No reportado en la publicación consultada"` / `"Información no disponible públicamente"`. Nothing is ever guessed.

```json
{
 "id": "<group_id>", "region": "latam|continental-europe|ireland|uk", "verified_on": "YYYY-MM-DD",
 "identification": {
   "official_name": "...", "name_is_official": true, "institution": "...", "faculty": "...", "department": "...",
   "research_centre": "...", "city": "...", "country": "...", "founded": {"year": null, "source": null},
   "official_url": "...", "repositories": ["..."], "github": "url|null", "publications_profile": "url|null"
 },
 "institution_profile": {
   "official_name": "...", "short_name": "...", "founded": {"year": 0, "source": "url"}, "type": "public|private|...",
   "website": "...", "faculty_school": "...", "hospitals": [{"name": "...", "relation": "...", "source": "url"}],
   "cancer_centres": [{"name": "...", "source": "url"}], "infrastructure": [{"item": "...", "source": "url"}],
   "history": "150-250 words, sourced",
   "strengths": {"ai": "...", "statistics_data_science": "...", "medical_research": "...", "oncology": "...", "sources": ["url"]},
   "rankings": [{"system": "QS|THE|ARWU", "edition": "2026", "scope": "overall|Computer Science|Medicine|Statistics & OR", "position": "e.g. 51-100", "url": "...", "accessed": "..."}],
   "innovation_transfer": "... sourced"
 },
 "researchers": [{
   "name": "...", "position": "current title", "education": "verifiable degrees with source or null", "specialty": "...",
   "lines": ["..."], "projects": ["..."], "representative_publications": ["DOI"], "profile_url": "...",
   "orcid": "0000-...|null", "scholar_url": "only if identity verified|null",
   "public_institutional_email": "only if printed on an official institutional page, else null",
   "supervision": "documented PhD supervision facts or null",
   "availability_statement": "only an explicit published statement (quote + url) or null",
   "affiliation_evidence": "url or DOI (2024+) showing current affiliation"
 }],
 "best_fit_supervisor": {"name": "...", "rationale": "fit with a statistics / data-science doctoral profile in AI + oncologic imaging"},
 "research_lines": [{
   "title": "...", "problem": "...", "motivation": "...", "clinical_need": "...", "hypothesis": "only if published, else null",
   "data_types": "...", "statistical_methods": "...", "ai_architectures": "...", "validation": "...",
   "main_results": "with DOIs and exact numbers", "clinical_applications": "...", "limitations": "...",
   "open_questions": "...", "evidence": ["DOI"]
 }],
 "evolution": [{"period": "e.g. 2016-2019", "description": "documented transition only", "evidence": ["DOI|url"]}],
 "publications": ["<see publication schema>"],
 "projects": [{
   "name": "...", "acronym": "...", "pi": "...", "coordinator": "...", "participants": ["..."], "start": "YYYY-MM|null",
   "end": "YYYY-MM|null", "status": "finished|active|proposal", "funder": "...",
   "budget": "amount + currency + whether whole consortium or this institution's share, or null", "grant_id": "...",
   "objectives": "...", "methods": "...", "data": "...", "results": "...", "derived_publications": ["DOI"],
   "software": ["url"], "scientific_impact": "...", "clinical_impact": "documented only", "continuation": "...", "url": "..."
 }],
 "datasets": [{"name": "...", "role": "created|used", "publications": ["DOI"], "url": "...", "access": "...", "licence": "..."}],
 "doctoral": {
   "programmes": [{"official_name": "...", "duration": "...", "mode": "...", "admission": "...", "academic_requirements": "...",
     "english": {"ielts": "...", "toefl": "...", "exemptions": "...", "source": "url"}, "international_fees": "amount, year, source",
     "deadlines": "...", "contact_supervisor_first": "yes|no|recommended|not stated", "proposal_required": "...",
     "documents": ["..."], "apply_url": "...", "verified_on": "..."}],
   "funded_positions_recent": [{"title": "...", "funder": "...", "closing": "...", "url": "...", "status": "open|closed"}]
 },
 "gaps": [{"gap": "...", "evidence": ["DOI"], "why_it_matters": "..."}],
 "sources": [{"url": "...", "what": "...", "accessed": "..."}]
}
```

## Publication schema (5–7 per group; unique DOIs; originals preferred, 2021+)

```json
{
 "doi": "...", "pmid": "...|null", "full_text_url": "PMC/publisher OA|null", "title": "exact",
 "authors_main": "First A, ..., Last Z", "year": 2024, "venue": "...", "peer_reviewed": true,
 "type": "original|conference|preprint|review", "access_level": "full_text|abstract_only",
 "group_link": "which group member, author position, affiliation as printed on the paper",
 "objective": "...", "clinical_problem": "...", "design": "retrospective|prospective|RCT|reader study|benchmark|...",
 "population_dataset": "cohorts, centres, countries, public datasets by name",
 "sample_size": {"patients": null, "images": null, "lesions": null, "samples": null, "wsis": null, "patches": null, "other": null},
 "modality": "...", "cancer": "...", "task": "...",
 "preprocessing": "...", "statistical_methods": "...", "ai_architectures": "...", "training_strategy": "...",
 "validation_strategy": "...", "metrics": ["AUROC", "..."],
 "quantitative_results": "exact numbers with CIs and the set they refer to (internal/external/test); verbatim where possible",
 "comparison_with_clinicians": "exact result or 'No reportado'",
 "conclusions": "authors' conclusions",
 "limitations_stated": "limitations stated by the authors",
 "limitations_appraisal": "reviewer-identified issues (bias, leakage risk, spectrum, small external sets)",
 "contribution": "...", "code_availability": "url or statement", "data_availability": "url or statement",
 "relevance_to_profile": "relevance for a statistics / data-science doctoral researcher in AI + oncologic imaging",
 "possible_extensions": "...",
 "rigor": {
   "patient_level_split": "yes|no|not reported|n/a", "leakage_assessment": "...", "nested_cv": "...",
   "external_validation": "...", "temporal_validation": "...", "geographic_validation": "...", "prospective": "...",
   "confidence_intervals": "...", "bootstrap": "...", "significance_testing": "...", "calibration": "...",
   "decision_curve": "...", "class_imbalance": "...", "interobserver_variability": "...",
   "spectrum_bias_risk": "low|moderate|high|unclear + reason", "selection_bias_risk": "...",
   "reproducibility": "...", "clinical_utility": "...", "reporting_guideline": "e.g. CLAIM/TRIPOD+AI/STARD if cited, else none cited"
 }
}
```

When only the abstract can be read, set `access_level` to `abstract_only` and fill unreadable fields with "No reportado en el resumen (texto completo no consultado)". Never claim full-text details from an abstract.
