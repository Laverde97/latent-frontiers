"""Render an in-depth dossier (_research/deep/<id>.json, Spanish in <id>.es.json) as Quarto markdown."""
import json
from html import escape
from common import DATA, RESEARCH

KEYS = {}
_ck = RESEARCH / 'data' / 'citekeys.json'
if _ck.exists():
    KEYS = json.loads(_ck.read_text(encoding='utf-8'))
EDITORIAL = json.loads((DATA / 'editorial.json').read_text(encoding='utf-8')) if (DATA / 'editorial.json').exists() else {}

LAB = {
 'es': {'ident': 'Identificación', 'inst': 'Universidad e institución', 'history': 'Historia y trayectoria', 'strengths': 'Fortalezas',
        'ai': 'Inteligencia artificial', 'stat': 'Estadística y ciencia de datos', 'med': 'Investigación médica', 'onc': 'Oncología',
        'rankings': 'Posicionamiento (rankings)', 'hospitals': 'Hospitales vinculados', 'infra': 'Infraestructura', 'transfer': 'Innovación y transferencia',
        'people': 'Investigadores principales', 'fit': 'Posible supervisor con mayor afinidad para un perfil estadístico',
        'lines': 'Líneas de investigación', 'evolution': 'Evolución científica', 'papers': 'Investigaciones analizadas',
        'projects': 'Proyectos de investigación', 'datasets': 'Bases de datos', 'doctoral': 'Programas doctorales y vinculación',
        'gaps': 'Brechas identificadas', 'synthesis': 'Síntesis crítica', 'sources': 'Fuentes consultadas',
        'system': 'Sistema', 'edition': 'Edición', 'scope': 'Ámbito', 'position': 'Posición',
        'position_h': 'Cargo', 'specialty': 'Especialidad', 'profile': 'Perfil', 'supervision': 'Supervisión doctoral',
        'availability': 'Disponibilidad publicada', 'none_pub': 'No publicada', 'email': 'Correo institucional público',
        'period': 'Periodo', 'desc': 'Descripción', 'evidence': 'Evidencia', 'status': 'Estado', 'funder': 'Financiador',
        'budget': 'Presupuesto documentado', 'dates': 'Fechas', 'role': 'Papel', 'access': 'Acceso', 'licence': 'Licencia',
        'rigor': 'Rigor estadístico y metodológico', 'access_full': 'Texto completo consultado', 'access_abs': 'Análisis limitado al resumen',
        'positions': 'Plazas financiadas recientes'},
 'en': {'ident': 'Identification', 'inst': 'University and institution', 'history': 'History and trajectory', 'strengths': 'Strengths',
        'ai': 'Artificial intelligence', 'stat': 'Statistics and data science', 'med': 'Medical research', 'onc': 'Oncology',
        'rankings': 'Rankings', 'hospitals': 'Affiliated hospitals', 'infra': 'Infrastructure', 'transfer': 'Innovation and transfer',
        'people': 'Principal investigators', 'fit': 'Potential supervisor with the closest fit for a statistics profile',
        'lines': 'Research lines', 'evolution': 'Scientific evolution', 'papers': 'Research analysed',
        'projects': 'Research projects', 'datasets': 'Datasets', 'doctoral': 'Doctoral programmes and entry routes',
        'gaps': 'Gaps identified', 'synthesis': 'Critical synthesis', 'sources': 'Sources consulted',
        'system': 'System', 'edition': 'Edition', 'scope': 'Scope', 'position': 'Position',
        'position_h': 'Position', 'specialty': 'Specialty', 'profile': 'Profile', 'supervision': 'Doctoral supervision',
        'availability': 'Published availability', 'none_pub': 'Not published', 'email': 'Public institutional email',
        'period': 'Period', 'desc': 'Description', 'evidence': 'Evidence', 'status': 'Status', 'funder': 'Funder',
        'budget': 'Documented budget', 'dates': 'Dates', 'role': 'Role', 'access': 'Access', 'licence': 'Licence',
        'rigor': 'Statistical and methodological rigour', 'access_full': 'Full text consulted', 'access_abs': 'Analysis limited to the abstract',
        'positions': 'Recent funded positions'}}

PAPER_FIELDS = [
 ('authors_main', 'Autores principales', 'Main authors'), ('venue', 'Revista o congreso', 'Journal or conference'),
 ('year', 'Año', 'Year'), ('type', 'Tipo de estudio', 'Study type'), ('group_link', 'Vinculación con el grupo', 'Link to the group'),
 ('objective', 'Objetivo', 'Objective'), ('clinical_problem', 'Problema clínico', 'Clinical problem'),
 ('design', 'Diseño', 'Design'), ('population_dataset', 'Población y datos', 'Population and data'),
 ('sample_size', 'Tamaño de muestra (por unidad)', 'Sample size (by unit)'), ('modality', 'Modalidad', 'Modality'),
 ('cancer', 'Cáncer', 'Cancer'), ('task', 'Tarea', 'Task'), ('preprocessing', 'Preprocesamiento', 'Preprocessing'),
 ('statistical_methods', 'Métodos estadísticos', 'Statistical methods'), ('ai_architectures', 'Arquitecturas de IA', 'AI architectures'),
 ('training_strategy', 'Entrenamiento', 'Training'), ('validation_strategy', 'Validación', 'Validation'),
 ('metrics', 'Métricas', 'Metrics'), ('quantitative_results', 'Resultados cuantitativos', 'Quantitative results'),
 ('comparison_with_clinicians', 'Comparación con especialistas', 'Comparison with clinicians'),
 ('conclusions', 'Conclusiones de los autores', "Authors' conclusions"),
 ('limitations_stated', 'Limitaciones declaradas', 'Stated limitations'),
 ('limitations_appraisal', 'Valoración crítica (atlas)', 'Critical appraisal (atlas)'),
 ('contribution', 'Aporte al estado del arte', 'Contribution'), ('code_availability', 'Código', 'Code'),
 ('data_availability', 'Datos', 'Data'), ('relevance_to_profile', 'Relevancia para un perfil estadístico', 'Relevance for a statistics profile'),
 ('possible_extensions', 'Posibles extensiones', 'Possible extensions')]
RIGOR = [('patient_level_split', 'Partición por paciente', 'Patient-level split'), ('leakage_assessment', 'Evaluación de fuga de datos', 'Leakage assessment'),
         ('nested_cv', 'Validación cruzada anidada', 'Nested CV'), ('external_validation', 'Validación externa', 'External validation'),
         ('temporal_validation', 'Validación temporal', 'Temporal validation'), ('geographic_validation', 'Validación geográfica', 'Geographic validation'),
         ('prospective', 'Prospectivo', 'Prospective'), ('confidence_intervals', 'Intervalos de confianza', 'Confidence intervals'),
         ('bootstrap', 'Bootstrap', 'Bootstrap'), ('significance_testing', 'Pruebas de significancia', 'Significance testing'),
         ('calibration', 'Calibración', 'Calibration'), ('decision_curve', 'Curvas de decisión', 'Decision curves'),
         ('class_imbalance', 'Desbalance de clases', 'Class imbalance'), ('interobserver_variability', 'Variabilidad interobservador', 'Interobserver variability'),
         ('spectrum_bias_risk', 'Riesgo de sesgo de espectro', 'Spectrum-bias risk'), ('selection_bias_risk', 'Riesgo de sesgo de selección', 'Selection-bias risk'),
         ('reproducibility', 'Reproducibilidad', 'Reproducibility'), ('clinical_utility', 'Utilidad clínica', 'Clinical utility'),
         ('reporting_guideline', 'Guía de reporte citada', 'Reporting guideline cited')]
UNITS = {'patients': ('pacientes', 'patients'), 'images': ('imágenes', 'images'), 'lesions': ('lesiones', 'lesions'),
         'samples': ('muestras / exámenes', 'samples / examinations'), 'wsis': ('WSI', 'WSIs'), 'patches': ('parches', 'patches'),
         'other': ('otros', 'other')}


def h(s):
    return escape(str(s if s is not None else ''))


def md(s):
    return str(s if s is not None else '').replace('|', '\\|').replace('\n', ' ').strip()


def cite(doi):
    k = KEYS.get((doi or '').lower())
    return f'[@{k}]' if k else (f'[doi:{doi}](https://doi.org/{doi})' if doi else '')


def cites(lst):
    out = []
    for x in lst or []:
        if isinstance(x, str) and x.startswith('10.'):
            out.append(cite(x))
        elif isinstance(x, str) and x.startswith('http'):
            out.append(f'<{x}>')
        elif x:
            out.append(md(x))
    return '; '.join(out)


def val(v, lang):
    if v is None or v == '' or v == []:
        return 'No reportado' if lang == 'es' else 'Not reported'
    if isinstance(v, list):
        return ', '.join(str(x) for x in v)
    if isinstance(v, dict):
        return '; '.join(f'{k}: {x}' for k, x in v.items() if x)
    return str(v)


def load(gid, lang):
    en = json.loads((RESEARCH / 'deep' / f'{gid}.json').read_text(encoding='utf-8'))
    es_p = RESEARCH / 'deep' / f'{gid}.es.json'
    if lang == 'es' and es_p.exists():
        return json.loads(es_p.read_text(encoding='utf-8')), True
    return en, lang == 'en'


def render(g, lang, page):
    d, native = load(g['id'], lang)
    t = LAB[lang]
    o = []
    if not native:
        o.append('::: {.atlas-note}\nTraducción al español pendiente: el contenido de esta sección se muestra en inglés.\n:::\n')
    syn = EDITORIAL.get('groups', {}).get(g['id'], {}).get(lang)
    syn = syn.get('synthesis') if isinstance(syn, dict) else syn
    if syn:
        o.append(f'## {t["synthesis"]}\n\n{syn}\n')
    idf = d.get('identification', {})
    o.append(f'## {t["ident"]}\n')
    rows = [('Nombre oficial' if lang == 'es' else 'Official name', idf.get('official_name')),
            ('Facultad' if lang == 'es' else 'Faculty', idf.get('faculty')), ('Departamento' if lang == 'es' else 'Department', idf.get('department')),
            ('Centro de investigación' if lang == 'es' else 'Research centre', idf.get('research_centre')),
            ('Creación' if lang == 'es' else 'Founded', (idf.get('founded') or {}).get('year')),
            ('Página oficial' if lang == 'es' else 'Official page', idf.get('official_url')),
            ('Repositorios' if lang == 'es' else 'Repositories', ', '.join(idf.get('repositories') or [])), ('GitHub', idf.get('github'))]
    o.append('| | |\n|---|---|\n' + '\n'.join(f'| {k} | {md(val(v, lang))} |' for k, v in rows) + '\n')
    ip = d.get('institution_profile', {})
    if ip:
        o.append(f'## {t["inst"]}: {md(ip.get("official_name"))}\n')
        fy = (ip.get('founded') or {}).get('year')
        o.append(f'{("Fundación" if lang == "es" else "Founded")}: {fy or ("No verificado" if lang == "es" else "Not verified")} · '
                 f'{("Naturaleza" if lang == "es" else "Type")}: {md(ip.get("type"))} · <{ip.get("website")}>\n')
        if ip.get('history'):
            o.append(f'### {t["history"]}\n\n{ip["history"]}\n')
        st = ip.get('strengths') or {}
        if st:
            o.append(f'### {t["strengths"]}\n')
            for k, lab in (('ai', t['ai']), ('statistics_data_science', t['stat']), ('medical_research', t['med']), ('oncology', t['onc'])):
                if st.get(k):
                    o.append(f'- **{lab}.** {st[k]}')
            o.append('')
        if ip.get('rankings'):
            o.append(f'### {t["rankings"]}\n')
            o.append(f'| {t["system"]} | {t["edition"]} | {t["scope"]} | {t["position"]} |\n|---|---|---|---|')
            for r in ip['rankings']:
                link = f'[{md(r.get("position"))}]({r["url"]})' if r.get('url') else md(r.get('position'))
                o.append(f'| {md(r.get("system"))} | {md(r.get("edition"))} | {md(r.get("scope"))} | {link} |')
            o.append('\n' + ('*Las posiciones institucionales no miden la calidad de un grupo concreto; se indican con su edición y fuente.*'
                             if lang == 'es' else '*Institutional positions do not measure the quality of a specific group; edition and source are given.*') + '\n')
        for key, lab in (('hospitals', t['hospitals']), ('infrastructure', t['infra'])):
            items = ip.get(key) or []
            if items:
                o.append(f'**{lab}.** ' + '; '.join(md(x.get('name') or x.get('item')) + (f' ({md(x.get("relation"))})' if x.get('relation') else '') for x in items) + '\n')
        if ip.get('innovation_transfer'):
            o.append(f'**{t["transfer"]}.** {ip["innovation_transfer"]}\n')
    ppl = d.get('researchers') or []
    if ppl:
        o.append(f'## {t["people"]}\n')
        for p in ppl:
            o.append(f'<details><summary>{h(p.get("name"))} · {h(p.get("position"))}</summary>\n<div class="details-body">\n')
            rows = [(t['specialty'], p.get('specialty')), ('Formación' if lang == 'es' else 'Education', p.get('education')),
                    ('Líneas' if lang == 'es' else 'Lines', p.get('lines')), ('Proyectos' if lang == 'es' else 'Projects', p.get('projects')),
                    ('Publicaciones representativas' if lang == 'es' else 'Representative papers', cites(p.get('representative_publications'))),
                    (t['profile'], p.get('profile_url')), ('ORCID', p.get('orcid')),
                    (t['email'], p.get('public_institutional_email')), (t['supervision'], p.get('supervision')),
                    (t['availability'], p.get('availability_statement') or t['none_pub']),
                    ('Evidencia de afiliación actual' if lang == 'es' else 'Current affiliation evidence', p.get('affiliation_evidence'))]
            o.append('| | |\n|---|---|\n' + '\n'.join(f'| {k} | {md(val(v, lang))} |' for k, v in rows))
            o.append('\n</div>\n</details>\n')
        bf = d.get('best_fit_supervisor') or {}
        if bf.get('name'):
            o.append(f'**{t["fit"]}:** {md(bf.get("name"))}. {bf.get("rationale", "")}\n')
            o.append('*' + ('Es una valoración editorial de afinidad temática; no implica disponibilidad ni contacto previo.' if lang == 'es'
                            else 'This is an editorial judgement of topical fit; it implies neither availability nor prior contact.') + '*\n')
    lines = d.get('research_lines') or []
    if lines:
        o.append(f'## {t["lines"]}\n')
        lf = [('problem', 'Problema científico', 'Scientific problem'), ('motivation', 'Motivación', 'Motivation'),
              ('clinical_need', 'Necesidad clínica', 'Clinical need'), ('hypothesis', 'Hipótesis publicada', 'Published hypothesis'),
              ('data_types', 'Datos', 'Data'), ('statistical_methods', 'Métodos estadísticos', 'Statistical methods'),
              ('ai_architectures', 'Arquitecturas de IA', 'AI architectures'), ('validation', 'Validación', 'Validation'),
              ('main_results', 'Resultados principales', 'Main results'), ('clinical_applications', 'Aplicaciones clínicas', 'Clinical applications'),
              ('limitations', 'Limitaciones', 'Limitations'), ('open_questions', 'Preguntas abiertas', 'Open questions')]
        for ln in lines:
            o.append(f'### {md(ln.get("title"))}\n')
            for k, es_l, en_l in lf:
                if ln.get(k):
                    o.append(f'- **{es_l if lang == "es" else en_l}.** {ln[k]}')
            if ln.get('evidence'):
                o.append(f'- **{t["evidence"]}.** {cites(ln["evidence"])}')
            o.append('')
    ev = d.get('evolution') or []
    if ev:
        o.append(f'## {t["evolution"]}\n\n| {t["period"]} | {t["desc"]} | {t["evidence"]} |\n|---|---|---|')
        for e in ev:
            o.append(f'| {md(e.get("period"))} | {md(e.get("description"))} | {cites(e.get("evidence"))} |')
        o.append('')
    pubs = d.get('publications') or []
    if pubs:
        o.append(f'## {t["papers"]} ({len(pubs)})\n')
        o.append(('Cada ficha distingue lo que afirman los autores de la valoración crítica del atlas. Las cifras se copian de la publicación con su unidad de análisis.'
                  if lang == 'es' else
                  "Each sheet separates the authors' claims from the atlas's critical appraisal. Figures are copied from the paper with their unit of analysis.") + '\n')
        for p in pubs:
            acc = t['access_full'] if p.get('access_level') == 'full_text' else t['access_abs']
            title_es = p.get('title_es') if lang == 'es' else None
            o.append(f'<details class="paper-sheet"><summary>{h(p.get("title"))} ({h(p.get("year"))})</summary>\n<div class="details-body">\n')
            if title_es:
                o.append(f'*{md(title_es)}*\n')
            if p.get('access_note'):
                acc += ' — ' + p['access_note']
            o.append(f'{cite(p.get("doi"))} · <span class="access">{acc}</span>' +
                     (f' · [PubMed](https://pubmed.ncbi.nlm.nih.gov/{p["pmid"]}/)' if p.get('pmid') else '') +
                     (f' · [{"Texto completo" if lang == "es" else "Full text"}]({p["full_text_url"]})' if p.get('full_text_url') else '') + '\n')
            o.append('| | |\n|---|---|')
            for k, es_l, en_l in PAPER_FIELDS:
                v = p.get(k)
                if k == 'sample_size' and isinstance(v, dict):
                    v = '; '.join(f'{UNITS.get(u, (u, u))[0 if lang == "es" else 1]}: {x}' for u, x in v.items() if x not in (None, ''))
                o.append(f'| {es_l if lang == "es" else en_l} | {md(val(v, lang))} |')
            o.append(f'\n**{t["rigor"]}**\n\n| | |\n|---|---|')
            rg = p.get('rigor') or {}
            for k, es_l, en_l in RIGOR:
                o.append(f'| {es_l if lang == "es" else en_l} | {md(val(rg.get(k), lang))} |')
            o.append('\n</div>\n</details>\n')
    pj = d.get('projects') or []
    if pj:
        o.append(f'## {t["projects"]}\n')
        for p in pj:
            name = f'{p.get("name")}' + (f' ({p["acronym"]})' if p.get('acronym') and p.get('acronym') not in (p.get('name') or '') else '')
            o.append(f'<details><summary>{h(name)} · {h(p.get("status"))}</summary>\n<div class="details-body">\n')
            rows = [('IP' if lang == 'es' else 'PI', p.get('pi')), ('Coordinación' if lang == 'es' else 'Coordinator', p.get('coordinator')),
                    ('Participantes' if lang == 'es' else 'Participants', p.get('participants')),
                    (t['dates'], f"{p.get('start') or '?'} – {p.get('end') or '?'}"), (t['funder'], p.get('funder')),
                    ('Identificador' if lang == 'es' else 'Grant ID', p.get('grant_id')), (t['budget'], p.get('budget')),
                    ('Objetivos' if lang == 'es' else 'Objectives', p.get('objectives')), ('Metodología' if lang == 'es' else 'Methods', p.get('methods')),
                    ('Datos' if lang == 'es' else 'Data', p.get('data')), ('Resultados' if lang == 'es' else 'Results', p.get('results')),
                    ('Publicaciones derivadas' if lang == 'es' else 'Derived papers', cites(p.get('derived_publications'))),
                    ('Software', p.get('software')), ('Impacto científico' if lang == 'es' else 'Scientific impact', p.get('scientific_impact')),
                    ('Impacto clínico documentado' if lang == 'es' else 'Documented clinical impact', p.get('clinical_impact')),
                    ('Enlace' if lang == 'es' else 'Link', p.get('url'))]
            o.append('| | |\n|---|---|\n' + '\n'.join(f'| {k} | {md(val(v, lang))} |' for k, v in rows))
            o.append('\n</div>\n</details>\n')
    ds = d.get('datasets') or []
    if ds:
        o.append(f'## {t["datasets"]}\n\n| {"Nombre" if lang == "es" else "Name"} | {t["role"]} | {t["access"]} | {t["licence"]} | {t["evidence"]} |\n|---|---|---|---|---|')
        for x in ds:
            nm = f'[{md(x.get("name"))}]({x["url"]})' if x.get('url') else md(x.get('name'))
            o.append(f'| {nm} | {md(x.get("role"))} | {md(val(x.get("access"), lang))} | {md(val(x.get("licence"), lang))} | {cites(x.get("publications"))} |')
        o.append('')
    doc = d.get('doctoral') or {}
    if doc:
        o.append(f'## {t["doctoral"]}\n')
        for pr in doc.get('programmes') or []:
            o.append(f'<details><summary>{h(pr.get("official_name"))}</summary>\n<div class="details-body">\n')
            en_ = pr.get('english') or {}
            rows = [('Duración' if lang == 'es' else 'Duration', pr.get('duration')), ('Modalidad' if lang == 'es' else 'Mode', pr.get('mode')),
                    ('Admisión' if lang == 'es' else 'Admission', pr.get('admission')), ('Requisitos académicos' if lang == 'es' else 'Academic requirements', pr.get('academic_requirements')),
                    ('IELTS', en_.get('ielts')), ('TOEFL iBT', en_.get('toefl')), ('Exenciones' if lang == 'es' else 'Exemptions', en_.get('exemptions')),
                    ('Matrícula internacional' if lang == 'es' else 'International fees', pr.get('international_fees')),
                    ('Fechas' if lang == 'es' else 'Deadlines', pr.get('deadlines')), ('Contacto previo con supervisor' if lang == 'es' else 'Contact a supervisor first', pr.get('contact_supervisor_first')),
                    ('Propuesta de investigación' if lang == 'es' else 'Research proposal', pr.get('proposal_required')),
                    ('Documentos' if lang == 'es' else 'Documents', pr.get('documents')), ('Aplicación' if lang == 'es' else 'Apply', pr.get('apply_url')),
                    ('Verificado' if lang == 'es' else 'Verified', pr.get('verified_on'))]
            o.append('| | |\n|---|---|\n' + '\n'.join(f'| {k} | {md(val(v, lang))} |' for k, v in rows))
            o.append('\n</div>\n</details>\n')
        pos = doc.get('funded_positions_recent') or []
        if pos:
            o.append(f'**{t["positions"]}**\n\n| | | | |\n|---|---|---|---|')
            for x in pos:
                o.append(f'| [{md(x.get("title"))}]({x.get("url")}) | {md(x.get("funder"))} | {md(x.get("closing"))} | {md(x.get("status"))} |')
            o.append('')
    rv = (d.get('review') or {}).get('atlas_review')
    if rv:
        o.append(f'## {"Revisión crítica del atlas" if lang == "es" else "Atlas critical review"}\n')
        o.append(f'*{md(rv.get("reviewer"))} · {md(rv.get("date"))}.* {rv.get("checks", "")}\n')
        o.extend(f'- {x}' for x in rv.get('findings', []))
        o.append('')
    ged = EDITORIAL.get('groups', {}).get(g['id'], {}).get(lang, {})
    gaps = d.get('gaps') or []
    if gaps:
        o.append(f'## {t["gaps"]}\n')
        for gp in gaps:
            o.append(f'- **{md(gp.get("gap"))}** {gp.get("why_it_matters", "")} {cites(gp.get("evidence"))}')
        o.append('')
    if isinstance(ged, dict) and ged.get('proposal'):
        o.append(f'## {"Propuesta doctoral original" if lang == "es" else "Original doctoral research proposal"}\n')
        o.append(('::: {.atlas-note}\nIdea editorial derivada de las brechas documentadas. No es un proyecto acordado con el grupo ni implica contacto previo, disponibilidad de supervisión, financiación o acceso a datos.\n:::\n'
                  if lang == 'es' else
                  '::: {.atlas-note}\nAn editorial idea derived from the documented gaps. It is not a project agreed with the group and implies no prior contact, supervision availability, funding or data access.\n:::\n'))
        o.append(ged['proposal'] + '\n')
    if isinstance(ged, dict) and ged.get('collaboration'):
        o.append(f'## {"Oportunidades de colaboración internacional" if lang == "es" else "International collaboration opportunities"}\n')
        o.append(ged['collaboration'] + '\n')
    src = d.get('sources') or []
    if src:
        o.append(f'## {t["sources"]}\n\n<details><summary>{t["sources"]} ({len(src)})</summary>\n<div class="details-body">\n')
        for s in src:
            o.append(f'- <{s.get("url")}> — {md(s.get("what"))} ({md(s.get("accessed"))})')
        o.append('\n</div>\n</details>\n')
    o.append(f'## {"Referencias" if lang == "es" else "References"}\n\n::: {{#refs}}\n:::\n')
    return '\n'.join(o) + '\n'
