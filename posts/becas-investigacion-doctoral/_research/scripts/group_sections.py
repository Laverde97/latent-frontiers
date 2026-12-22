"""Compose a research-group page in the 18-section structure requested for v0.2.

Inputs per group (all optional except the atlas record `g`):
  deep  - in-depth dossier (_research/deep/<id>.json or .es.json)
  prof  - institutional profile + supervisors (_research/evidence/profiles-*.json, Spanish mirror *.es.json)
  inv   - investigations summary (_research/evidence/investigations-*.json, Spanish mirror *.es.json)
  opps  - opportunities linked to the group, its university or its country (_data/opportunities.json)
Missing information is shown as such; nothing is inferred.
"""
import json
from common import RESEARCH
from render_deep import (LAB, PAPER_FIELDS, RIGOR, UNITS, EDITORIAL, h, md, cite, cites, val)

PV = 'Pendiente de verificación'

SEC = [  # (key, es, en)
    ('university', 'Universidad', 'University overview'),
    ('group', 'El grupo de investigación', 'Research group overview'),
    ('team', 'Investigadores principales y equipo', 'Principal investigators and research team'),
    ('areas', 'Áreas de investigación', 'Main research areas'),
    ('investigations', 'Investigaciones realizadas', 'Investigations conducted'),
    ('projects', 'Proyectos de investigación', 'Research projects'),
    ('papers', 'Análisis detallado de publicaciones', 'Detailed publication analysis'),
    ('imaging', 'Tecnologías de imagen médica, datos y software', 'Medical imaging technologies, data and software'),
    ('impact', 'Aportes científicos e impacto clínico', 'Scientific contributions and clinical impact'),
    ('open', 'Preguntas de investigación abiertas', 'Open research questions'),
    ('topics', 'Posibles temas de doctorado', 'Potential PhD research topics'),
    ('programmes', 'Programas de doctorado', 'Doctoral programmes'),
    ('scholarships', 'Becas y financiación disponibles', 'Available scholarships and funding'),
    ('vacancies', 'Plazas doctorales financiadas', 'Funded PhD vacancies'),
    ('international', 'Oportunidades internacionales y movilidad', 'International research and mobility opportunities'),
    ('admission', 'Requisitos de admisión e inglés', 'Admission and English requirements'),
    ('links', 'Enlaces oficiales de postulación y contacto', 'Official application and contact links'),
    ('refs', 'Referencias científicas', 'Scientific references'),
]

STATUS = {'OPEN': ('Abierta', 'Open for applications'), 'UPCOMING_CONFIRMED': ('Próxima — confirmada', 'Upcoming — officially confirmed'),
          'RECURRING_NOT_CONFIRMED': ('Recurrente — próxima convocatoria sin confirmar', 'Recurring — next call not confirmed'),
          'CLOSED': ('Cerrada', 'Closed'), 'ELIGIBILITY_TO_CONFIRM': ('Elegibilidad por confirmar', 'Eligibility requires confirmation'),
          'NOT_ELIGIBLE_CO': ('No elegible para Colombia', 'Not eligible for Colombian applicants')}
MODEL = {'scholarship': ('Beca', 'Scholarship'), 'salaried_contract': ('Contrato laboral (salario)', 'Salaried contract'),
         'tuition_waiver': ('Exención de matrícula', 'Tuition waiver'), 'mobility_grant': ('Beca de movilidad', 'Mobility grant'),
         'loan_scholarship': ('Crédito-beca', 'Loan-scholarship'), 'mixed': ('Mixta', 'Mixed')}
Q15 = [('q1_problem', 'Problema abordado', 'Problem addressed'), ('q2_importance', 'Por qué es importante', 'Why it matters'),
       ('q3_cancer', 'Tipo de cáncer', 'Cancer type'), ('q4_modality', 'Modalidad de imagen', 'Imaging modality'),
       ('q5_datasets', 'Datos utilizados', 'Datasets'), ('q6_sample', 'Pacientes e imágenes', 'Patients and images'),
       ('q7_statistics', 'Métodos estadísticos', 'Statistical methods'), ('q8_ai_model', 'Modelo de IA', 'AI model'),
       ('q9_design', 'Diseño experimental', 'Experimental design'), ('q10_results', 'Resultados', 'Results'),
       ('q11_validation', 'Validación', 'Validation'), ('q12_limitations', 'Limitaciones', 'Limitations'),
       ('q13_contribution', 'Aporte científico', 'Scientific contribution'), ('q14_open_questions', 'Preguntas sin responder', 'Open questions'),
       ('q15_phd_extension', 'Cómo extenderlo en una tesis doctoral (sugerencia editorial)', 'How to extend it into a PhD thesis (editorial suggestion)')]


def _load_family(prefix, key):
    """Return ({id: record_en}, {id: record_es}) from evidence/<prefix>-*.json and their .es mirrors."""
    en, es = {}, {}
    for f in sorted((RESEARCH / 'evidence').glob(f'{prefix}-*.json')):
        target = es if f.stem.endswith('.es') else en
        d = json.loads(f.read_text(encoding='utf-8'))
        for r in d.get(key, []):
            if r.get('group_id'):
                target[r['group_id']] = r
    return en, es


def load_all():
    prof = _load_family('profiles', 'profiles')
    inv = _load_family('investigations', 'groups')
    return prof, inv


def pick(pair, gid, lang):
    en, es = pair
    if lang == 'es' and gid in es:
        return es[gid], True
    return en.get(gid), lang == 'en'


def _l(lang, es, en):
    return es if lang == 'es' else en


def _kv(rows, lang):
    rows = [(k, v) for k, v in rows if v not in (None, '', [], {})]
    if not rows:
        return ''
    return '::: {.table-wrap}\n| | |\n|---|---|\n' + '\n'.join(f'| {k} | {md(val(v, lang))} |' for k, v in rows) + '\n:::\n'


def _link(url, text=None):
    if not url or not str(url).startswith('http'):
        return md(url) if url else ''
    return f'[{md(text or url)}]({url})'


COUNTRY_ES = {'United Kingdom': 'Reino Unido', 'Ireland': 'Irlanda', 'Germany': 'Alemania', 'Netherlands': 'Países Bajos',
              'France': 'Francia', 'Belgium': 'Bélgica', 'Sweden': 'Suecia', 'Austria': 'Austria', 'Spain': 'España',
              'Portugal': 'Portugal', 'Italy': 'Italia', 'Switzerland': 'Suiza', 'Denmark': 'Dinamarca', 'Norway': 'Noruega',
              'Finland': 'Finlandia', 'Brazil': 'Brasil', 'Colombia': 'Colombia', 'Chile': 'Chile', 'Mexico': 'México',
              'Argentina': 'Argentina', 'Peru': 'Perú', 'Uruguay': 'Uruguay', 'European Union': 'Unión Europea',
              'Multiple': 'Varios', 'International': 'Internacional', 'Poland': 'Polonia', 'Czech Republic': 'República Checa'}


def country(c, lang):
    return COUNTRY_ES.get(c, c) if lang == 'es' else c


def ttl(x, lang):
    return x.get('title_es') if lang == 'es' and x.get('title_es') else x.get('title')


def money(x, lang):
    if not isinstance(x, dict) or x.get('amount') in (None, ''):
        return _l(lang, 'Pendiente de verificación', 'Pending verification') if x in (None, '', PV) or isinstance(x, dict) else md(x)
    amt = x['amount']
    s = f'{amt:,.0f}' if isinstance(amt, (int, float)) else str(amt)
    if lang == 'es' and isinstance(amt, (int, float)):
        s = s.replace(',', '.')
    gn = {'gross': ('bruto', 'gross'), 'net': ('neto', 'net'), 'tax_free': ('exento de impuestos', 'tax-free'),
          'tax-free': ('exento de impuestos', 'tax-free')}.get(str(x.get('gross_or_net') or '').lower())
    extra = ' · '.join(y for y in ((gn[0 if lang == 'es' else 1] if gn else None), x.get('year')) if y)
    return f'{s} {x.get("currency", "")}' + (f' ({extra})' if extra else '')


def opp_row(o, lang):
    st = STATUS.get(o.get('status'), (o.get('status'), o.get('status')))[0 if lang == 'es' else 1]
    mo = MODEL.get(o.get('funding_model'), (o.get('funding_model'), o.get('funding_model')))[0 if lang == 'es' else 1]
    title = o.get('title_es') if lang == 'es' and o.get('title_es') else o.get('title')
    return (f"| {_link(o.get('official_url'), title)} | {md(mo)} | {money(o.get('stipend_annual'), lang)} | "
            f"{md(o.get('eligible_colombian'))} | {md(o.get('deadline'))} | <span class=\"opp-status opp-status--{h(o.get('status'))}\">{h(st)}</span> |")


def opp_table(opps, lang):
    if not opps:
        return ''
    head = _l(lang, '| Oportunidad | Tipo | Estipendio o salario anual | ¿Elegible desde Colombia? | Cierre | Estado |',
              '| Opportunity | Type | Annual stipend or salary | Eligible from Colombia? | Deadline | Status |')
    return '::: {.table-wrap}\n' + head + '\n|---|---|---|---|---|---|\n' + '\n'.join(opp_row(o, lang) for o in opps) + '\n:::\n'


def compose(g, lang, page, deep, deep_native, prof, prof_native, inv, inv_native, opps, ev_pubs, rel_opp_page):
    t = LAB[lang]
    es = lang == 'es'
    o = []
    ged = EDITORIAL.get('groups', {}).get(g['id'], {}).get(lang, {})
    ged = ged if isinstance(ged, dict) else {}
    pending_tr = (deep is not None and not deep_native) or (prof is not None and not prof_native) or (inv is not None and not inv_native)
    if pending_tr:
        o.append('::: {.atlas-note}\n' + _l(lang, 'Parte del contenido de esta página aún no está traducido al español y se muestra en inglés.',
                                            'Part of this page is not yet translated.') + '\n:::\n')

    def sec(i):
        k, a, b = SEC[i]
        o.append(f'## {i + 1}. {a if es else b} {{#s-{k}}}\n')

    def missing():
        o.append('*' + _l(lang, 'Información aún no documentada en el atlas.', 'Not yet documented in the atlas.') + '*\n')

    ip = (deep or {}).get('institution_profile') or {}
    pu = (prof or {}).get('university') or {}
    # 1 University
    sec(0)
    name = pu.get('official_name') or ip.get('official_name') or g.get('institution')
    o.append(f'**{md(name)}** · {md(g.get("city"))}, {md(g.get("country_es") if es else g.get("country"))}\n')
    founded = pu.get('founded') or (ip.get('founded') or {}).get('year')
    o.append(_kv([(_l(lang, 'Fundación', 'Founded'), founded), (_l(lang, 'Naturaleza', 'Type'), pu.get('type') or ip.get('type')),
                  (_l(lang, 'Facultad / departamento', 'Faculty / department'), (prof or {}).get('faculty_department') or g.get('department')),
                  (_l(lang, 'Instituto de investigación', 'Research institute'), (prof or {}).get('research_institute')),
                  (_l(lang, 'Sitio oficial', 'Official website'), pu.get('url') or ip.get('website'))], lang))
    hist = pu.get('history') or ip.get('history')
    if hist:
        o.append(hist + '\n')
    srcs = (prof or {}).get('sources') or []
    wiki = [x.get('url') for x in srcs if isinstance(x, dict) and 'wikipedia.org' in str(x.get('url') or '')]
    if wiki or 'wikipedia' in json.dumps(pu, ensure_ascii=False).lower():
        o.append('*' + _l(lang, 'Algunos datos institucionales generales (fundación, historia) proceden de una fuente secundaria (Wikipedia) y no de una página oficial.',
                          'Some general institutional facts (founding, history) come from a secondary source (Wikipedia), not from an official page.') + '*\n')
    if ip.get('rankings'):
        o.append(f'<details><summary>{t["rankings"]}</summary>\n<div class="details-body">\n\n| {t["system"]} | {t["edition"]} | {t["scope"]} | {t["position"]} |\n|---|---|---|---|')
        for r in ip['rankings']:
            o.append(f'| {md(r.get("system"))} | {md(r.get("edition"))} | {md(r.get("scope"))} | {_link(r.get("url"), r.get("position")) or md(r.get("position"))} |')
        o.append('\n</div>\n</details>\n')
    # 2 Group
    sec(1)
    pg = (prof or {}).get('group') or {}
    idf = (deep or {}).get('identification') or {}
    o.append(_kv([(_l(lang, 'Nombre oficial', 'Official name'), pg.get('official_name') or idf.get('official_name') or g['name']),
                  (_l(lang, 'Creación', 'Established'), pg.get('established') or (idf.get('founded') or {}).get('year')),
                  (_l(lang, 'Sitio del grupo', 'Group website'), pg.get('url') or idf.get('official_url') or ', '.join((u.get('url') if isinstance(u, dict) else u) or '' for u in g.get('official_urls') or []))], lang))
    for x in (pg.get('history'), ged.get('synthesis'), (inv or {}).get('overview'), pg.get('distinctive')):
        if x:
            o.append(x + '\n')
    hosp = [x.get('name') if isinstance(x, dict) else x for x in (ip.get('hospitals') or [])] or (prof or {}).get('associated_hospitals') or []
    if hosp:
        o.append(f'**{t["hospitals"]}.** ' + '; '.join(md(x) for x in hosp if x) + '\n')
    collab = (prof or {}).get('international_collaborations') or []
    if collab:
        o.append(f'**{_l(lang, "Colaboraciones internacionales", "International collaborations")}.** ' + '; '.join(md(x) for x in collab) + '\n')
    # 3 Team
    sec(2)
    sups = (prof or {}).get('supervisors') or []
    ppl = (deep or {}).get('researchers') or []
    if not sups and not ppl:
        pis = ', '.join(i.get('name') for i in g.get('senior_investigators', []) if i.get('name'))
        o.append((pis + '\n') if pis else '')
    for p in ppl:
        o.append(f'<details><summary>{h(p.get("name"))} · {h(p.get("position"))}</summary>\n<div class="details-body">\n')
        o.append(_kv([(t['specialty'], p.get('specialty')), (_l(lang, 'Formación', 'Education'), p.get('education')),
                      (_l(lang, 'Líneas', 'Lines'), p.get('lines')), (_l(lang, 'Proyectos', 'Projects'), p.get('projects')),
                      (_l(lang, 'Publicaciones representativas', 'Representative papers'), cites(p.get('representative_publications'))),
                      (t['profile'], p.get('profile_url')), ('ORCID', p.get('orcid')), (t['supervision'], p.get('supervision')),
                      (t['availability'], p.get('availability_statement') or t['none_pub'])], lang))
        o.append('</div>\n</details>\n')
    names_deep = {(p.get('name') or '').lower() for p in ppl}
    for p in sups:
        if (p.get('name') or '').lower() in names_deep:
            continue
        o.append(f'<details><summary>{h(p.get("name"))} · {h(p.get("position"))}</summary>\n<div class="details-body">\n')
        pubs = '; '.join(cite(x.get('doi')) or md(x.get('title')) for x in p.get('recent_publications') or [])
        o.append(_kv([(_l(lang, 'Intereses de investigación', 'Research interests'), p.get('research_interests')),
                      (_l(lang, 'Publicaciones recientes', 'Recent publications'), pubs),
                      (_l(lang, 'Proyectos actuales', 'Current projects'), p.get('current_projects')),
                      (t['supervision'], p.get('phd_supervision_experience')), (t['profile'], p.get('profile_url')),
                      ('ORCID', p.get('orcid')), ('Google Scholar', p.get('google_scholar')),
                      (_l(lang, 'Plazas doctorales publicadas', 'Advertised PhD opportunities'), p.get('advertised_phd_opportunities')),
                      (_l(lang, '¿Acepta doctorandos?', 'Accepting students?'), p.get('accepting_students')),
                      (_l(lang, 'Afinidad con un perfil de estadística e IA', 'Fit with a statistics and AI profile'), p.get('fit_statistics_ai_imaging'))], lang))
        o.append('</div>\n</details>\n')
    o.append('*' + _l(lang, 'La afinidad es una valoración editorial; ninguna persona se presenta como disponible para dirigir tesis salvo que lo indique una página oficial.',
                      'Fit is an editorial judgement; nobody is presented as available to supervise unless an official page says so.') + '*\n')
    # 4 Areas
    sec(3)
    areas = (prof or {}).get('main_research_areas') or [ln.get('title') for ln in (deep or {}).get('research_lines', [])]
    if areas:
        o.extend(f'- {md(a)}' for a in areas)
        o.append('')
    pri = (prof or {}).get('current_priorities') or []
    if pri:
        o.append(f'**{_l(lang, "Prioridades actuales", "Current priorities")}.** ' + '; '.join(md(x) for x in pri) + '\n')
    if not areas and not pri:
        missing()
    # 5 Investigations
    sec(4)
    lines = (deep or {}).get('research_lines') or []
    lf = [('problem', 'Problema científico', 'Scientific problem'), ('clinical_need', 'Necesidad clínica', 'Clinical need'),
          ('data_types', 'Datos', 'Data'), ('statistical_methods', 'Métodos estadísticos', 'Statistical methods'),
          ('ai_architectures', 'Arquitecturas de IA', 'AI architectures'), ('validation', 'Validación', 'Validation'),
          ('main_results', 'Resultados principales', 'Main results'), ('clinical_applications', 'Aplicaciones clínicas', 'Clinical applications'),
          ('limitations', 'Limitaciones', 'Limitations'), ('open_questions', 'Preguntas abiertas', 'Open questions')]
    for ln in lines:
        o.append(f'### {md(ln.get("title"))}\n')
        o.extend(f'- **{a if es else b}.** {ln[k]}' for k, a, b in lf if ln.get(k))
        if ln.get('evidence'):
            o.append(f'- **{t["evidence"]}.** {cites(ln["evidence"])}')
        o.append('')
    ev = (deep or {}).get('evolution') or []
    if ev:
        o.append(f'### {t["evolution"]}\n\n::: {{.table-wrap}}\n| {t["period"]} | {t["desc"]} | {t["evidence"]} |\n|---|---|---|')
        o.extend(f'| {md(e.get("period"))} | {md(e.get("description"))} | {cites(e.get("evidence"))} |' for e in ev)
        o.append(':::\n')
    if not lines and inv and inv.get('investigations'):
        o.append(_l(lang, 'Resumen de las investigaciones del grupo; el análisis de cada artículo está en la sección 7.',
                    "Summary of the group's investigations; each paper is analysed in section 7.") + '\n')
        o.extend(f'- **{md(ttl(x, lang))}** ({h(x.get("year"))}). {md(x.get("q1_problem"))}' for x in inv['investigations'])
        o.append('')
    elif not lines:
        missing()
    # 6 Projects
    sec(5)
    pj = (deep or {}).get('projects') or []
    for p in pj:
        nm = p.get('name') + (f' ({p["acronym"]})' if p.get('acronym') and p.get('acronym') not in (p.get('name') or '') else '')
        o.append(f'<details><summary>{h(nm)} · {h(p.get("status"))}</summary>\n<div class="details-body">\n')
        o.append(_kv([('IP' if es else 'PI', p.get('pi')), (t['dates'], (f"{p.get('start') or '…'} – {p.get('end') or '…'}" if (p.get('start') or p.get('end')) else None)),
                      (t['funder'], p.get('funder')), (_l(lang, 'Identificador', 'Grant ID'), p.get('grant_id')), (t['budget'], p.get('budget')), (_l(lang, 'Liderazgo del consorcio', 'Consortium lead'), p.get('lead_note')),
                      (_l(lang, 'Objetivos', 'Objectives'), p.get('objectives')), (_l(lang, 'Resultados', 'Results'), p.get('results')),
                      (_l(lang, 'Publicaciones derivadas', 'Derived papers'), cites(p.get('derived_publications'))), (_l(lang, 'Enlace', 'Link'), p.get('url'))], lang))
        o.append('</div>\n</details>\n')
    ipj = (inv or {}).get('projects') or []
    if ipj and not pj:
        o.append('::: {.table-wrap}\n' + _l(lang, '| Proyecto | Estado | Financiador | Periodo | Resumen |', '| Project | Status | Funder | Period | Summary |') + '\n|---|---|---|---|---|')
        o.extend(f'| {_link(p.get("url"), p.get("name")) or md(p.get("name"))} | {md(p.get("status"))} | {md(p.get("funder"))} | {md(p.get("period"))} | {md(p.get("summary"))} |' for p in ipj)
        o.append(':::\n')
    if not pj and not ipj:
        missing()
    # 7 Papers
    sec(6)
    pubs = (deep or {}).get('publications') or []
    if pubs:
        o.append(_l(lang, 'Fichas basadas en la lectura de cada artículo: se distingue lo que afirman los autores de la valoración crítica del atlas, y se indica si se leyó el texto completo o solo el resumen.',
                    "Sheets based on reading each paper: authors' claims are separated from the atlas's critical appraisal, and each states whether the full text or only the abstract was read.") + '\n')
        for p in pubs:
            acc = t['access_full'] if p.get('access_level') == 'full_text' else t['access_abs']
            if p.get('access_note'):
                acc += ' — ' + p['access_note']
            o.append(f'<details class="paper-sheet"><summary>{h(p.get("title"))} ({h(p.get("year"))})</summary>\n<div class="details-body">\n')
            if es and p.get('title_es'):
                o.append(f'*{md(p["title_es"])}*\n')
            o.append(f'{cite(p.get("doi"))} · <span class="access">{acc}</span>\n')
            rows = []
            for k, a, b in PAPER_FIELDS:
                v = p.get(k)
                if k == 'sample_size' and isinstance(v, dict):
                    v = '; '.join(f'{UNITS.get(u, (u, u))[0 if es else 1]}: {x}' for u, x in v.items() if x not in (None, ''))
                rows.append((a if es else b, v))
            o.append('| | |\n|---|---|\n' + '\n'.join(f'| {k} | {md(val(v, lang))} |' for k, v in rows))
            rg = p.get('rigor') or {}
            o.append(f'\n**{t["rigor"]}**\n\n| | |\n|---|---|\n' + '\n'.join(f'| {a if es else b} | {md(val(rg.get(k), lang))} |' for k, a, b in RIGOR))
            o.append('\n</div>\n</details>\n')
    elif inv and inv.get('investigations'):
        o.append(_l(lang, 'Resúmenes estructurados en 15 preguntas. Salvo que se indique lo contrario, se basan en el **resumen** del artículo (no en el texto completo) y no incluyen una revisión crítica del atlas; las cifras se copian tal como se publicaron.',
                    'Structured summaries in 15 questions. Unless stated otherwise they are based on the paper\'s **abstract** (not the full text) and carry no atlas critical review; figures are copied as published.') + '\n')
        for x in inv['investigations']:
            basis = _l(lang, 'Basado en el resumen', 'Based on the abstract') if x.get('basis') != 'full_text_open_access' else _l(lang, 'Texto completo abierto consultado', 'Open full text consulted')
            o.append(f'<details class="paper-sheet"><summary>{h(ttl(x, lang))} ({h(x.get("year"))})</summary>\n<div class="details-body">\n')
            if ttl(x, lang) != x.get('title'):
                o.append(f'*Título original:* {md(x.get("title"))}\n')
            o.append(f'{cite(x.get("doi"))} · {md(x.get("venue"))} · <span class="access">{basis}</span>\n')
            o.append('| | |\n|---|---|\n' + '\n'.join(f'| {a if es else b} | {md(val(x.get(k), lang))} |' for k, a, b in Q15))
            o.append('\n</div>\n</details>\n')
    else:
        if ev_pubs:
            o.append(_l(lang, 'Publicaciones verificadas del cribado (análisis detallado pendiente):', 'Verified screening papers (detailed analysis pending):') + '\n')
            o.extend(f'- {cite(p.get("doi"))} {md(p.get("title"))} ({h(p.get("year"))})' for p in ev_pubs)
            o.append('')
        else:
            missing()
    # 8 Imaging, data, software
    sec(7)
    infra = [x.get('item') or x.get('name') if isinstance(x, dict) else x for x in (ip.get('infrastructure') or [])] + list((prof or {}).get('imaging_infrastructure') or [])
    if infra:
        o.append(f'**{t["infra"]}.** ' + '; '.join(md(x) for x in infra if x) + '\n')
    ds = (deep or {}).get('datasets') or (inv or {}).get('datasets') or []
    if ds:
        o.append(f'::: {{.table-wrap}}\n| {_l(lang, "Base de datos", "Dataset")} | {t["access"]} |\n|---|---|')
        o.extend(f'| {_link(x.get("url"), x.get("name")) or md(x.get("name"))} | {md(val(x.get("access"), lang))} |' for x in ds)
        o.append(':::\n')
    sw = (inv or {}).get('software') or ([{'name': x, 'url': x} for x in idf.get('repositories') or []])
    if sw:
        o.append(f'**Software.** ' + '; '.join(_link(x.get('url'), x.get('name')) or md(x.get('name')) for x in sw) + '\n')
    if not (infra or ds or sw):
        missing()
    # 9 Impact
    sec(8)
    rv = ((deep or {}).get('review') or {}).get('atlas_review')
    if rv:
        o.append(f'*{_l(lang, "Revisión crítica del atlas", "Atlas critical review")} · {md(rv.get("reviewer"))} · {md(rv.get("date"))}.*\n')
        o.extend(f'- {x}' for x in rv.get('findings', []))
        o.append('')
    contrib = [x.get('q13_contribution') for x in (inv or {}).get('investigations', []) if x.get('q13_contribution')]
    if contrib and not rv:
        o.extend(f'- {md(x)}' for x in contrib)
        o.append('')
    if ip.get('innovation_transfer'):
        o.append(f'**{t["transfer"]}.** {ip["innovation_transfer"]}\n')
    if not (rv or contrib or ip.get('innovation_transfer')):
        missing()
    # 10 Open questions
    sec(9)
    gaps = (deep or {}).get('gaps') or []
    if gaps:
        o.extend(f'- **{md(gp.get("gap"))}** {gp.get("why_it_matters", "")} {cites(gp.get("evidence"))}' for gp in gaps)
        o.append('')
    else:
        oq = [x.get('q14_open_questions') for x in (inv or {}).get('investigations', []) if x.get('q14_open_questions')]
        if oq:
            o.extend(f'- {md(x)}' for x in oq)
            o.append('')
        else:
            missing()
    # 11 PhD topics
    sec(10)
    o.append('::: {.atlas-note}\n' + _l(lang, 'Ideas editoriales derivadas de las brechas documentadas. No son proyectos acordados con el grupo ni implican contacto previo, disponibilidad de supervisión, financiación o acceso a datos.',
                                        'Editorial ideas derived from the documented gaps. They are not projects agreed with the group and imply no prior contact, supervision availability, funding or data access.') + '\n:::\n')
    if ged.get('proposal'):
        o.append(ged['proposal'] + '\n')
    else:
        ext = [x.get('q15_phd_extension') for x in (inv or {}).get('investigations', []) if x.get('q15_phd_extension')]
        if ext:
            o.extend(f'- {md(x)}' for x in ext)
            o.append('')
        else:
            missing()
    # 12 Programmes
    sec(11)
    progs = ((deep or {}).get('doctoral') or {}).get('programmes') or []
    for pr in progs:
        o.append(f'<details><summary>{h(pr.get("official_name"))}</summary>\n<div class="details-body">\n')
        o.append(_kv([(_l(lang, 'Duración', 'Duration'), pr.get('duration')), (_l(lang, 'Modalidad', 'Mode'), pr.get('mode')),
                      (_l(lang, 'Admisión', 'Admission'), pr.get('admission')), (_l(lang, 'Matrícula internacional', 'International fees'), pr.get('international_fees')),
                      (_l(lang, 'Fechas', 'Deadlines'), pr.get('deadlines')), (_l(lang, 'Contacto previo con supervisor', 'Contact a supervisor first'), pr.get('contact_supervisor_first')),
                      (_l(lang, 'Propuesta de investigación', 'Research proposal'), pr.get('proposal_required')), (_l(lang, 'Verificado', 'Verified'), pr.get('verified_on'))], lang))
        o.append('</div>\n</details>\n')
    pprogs = (prof or {}).get('doctoral_programmes') or []
    if pprogs and not progs:
        o.append('::: {.table-wrap}\n' + _l(lang, '| Programa | Idioma | Duración | Admisión |', '| Programme | Language | Duration | Admission |') + '\n|---|---|---|---|')
        o.extend(f'| {_link(p.get("url"), p.get("name")) or md(p.get("name"))} | {md(p.get("language"))} | {md(p.get("duration"))} | {md(p.get("admission_cycle"))} |' for p in pprogs)
        o.append(':::\n')
    if not progs and not pprogs:
        missing()
    # 13 Scholarships, 14 vacancies, 15 international
    linked = [x for x in opps if g['id'] in (x.get('group_ids') or [])]
    sch = [x for x in opps if x.get('kind') == 'programme' and x not in linked and 'A' in (x.get('pathway') or '')]
    vac = [x for x in linked if x.get('kind') == 'vacancy']
    mob = [x for x in opps if 'B' in (x.get('pathway') or '')]
    sec(12)
    progs_linked = [x for x in linked if x.get('kind') != 'vacancy'] + sch
    if progs_linked:
        o.append(_l(lang, 'Programas de financiación aplicables al grupo, su universidad o su país. Verifique siempre la convocatoria vigente en el enlace oficial.',
                    "Funding programmes applicable to the group, its university or its country. Always check the current call at the official link.") + '\n')
        o.append(opp_table(progs_linked[:15], lang))
    else:
        missing()
    o.append(f'[{_l(lang, "Directorio completo de oportunidades", "Full opportunity directory")}]({rel_opp_page})\n')
    sec(13)
    if vac:
        o.append(opp_table(vac, lang))
    else:
        o.append('*' + _l(lang, 'No se encontraron plazas doctorales publicadas para este grupo en la fecha de verificación. Las plazas se publican de forma irregular: revise las páginas oficiales del grupo.',
                          'No advertised PhD posts were found for this group on the verification date. Posts appear irregularly: check the group\'s official pages.') + '*\n')
    sec(14)
    if ged.get('collaboration'):
        o.append(ged['collaboration'] + '\n')
    if mob:
        o.append(_l(lang, 'Opciones de movilidad (ruta B: estancia, codirección o cotutela sin dejar el doctorado actual):',
                    'Mobility options (pathway B: research stay, co-supervision or cotutelle while keeping the current doctorate):') + '\n')
        o.append(opp_table(mob[:12], lang))
    if not ged.get('collaboration') and not mob:
        missing()
    # 16 Admission
    sec(15)
    rows = []
    for pr in progs:
        en_ = pr.get('english') or {}
        rows.append((md(pr.get('official_name')), en_.get('ielts'), en_.get('toefl'), pr.get('academic_requirements'), pr.get('documents')))
    if rows:
        o.append('::: {.table-wrap}\n' + _l(lang, '| Programa | IELTS | TOEFL | Requisitos académicos | Documentos |', '| Programme | IELTS | TOEFL | Academic requirements | Documents |') + '\n|---|---|---|---|---|')
        o.extend(f'| {r[0]} | {md(val(r[1], lang))} | {md(val(r[2], lang))} | {md(val(r[3], lang))} | {md(val(r[4], lang))} |' for r in rows)
        o.append(':::\n')
    else:
        ielts = sorted({x.get('ielts_academic') for x in linked if x.get('ielts_academic') and x.get('ielts_academic') != PV})
        o.append((f'**IELTS.** ' + '; '.join(md(x) for x in ielts) + '\n') if ielts else '')
        if not ielts:
            missing()
    # 17 Links
    sec(16)
    links = [(c.get('type'), c.get('url')) for c in (prof or {}).get('contact_channels') or []]
    links += [(_l(lang, 'Postulación', 'Apply'), pr.get('apply_url')) for pr in progs if pr.get('apply_url')]
    links += [(_l(lang, 'Sitio oficial', 'Official site'), u.get('url') if isinstance(u, dict) else u) for u in g.get('official_urls') or []]
    seen = set()
    items = []
    for k, u in links:
        if isinstance(u, str) and u.startswith('http') and u not in seen:
            seen.add(u)
            items.append(f'- {md(k)}: <{u}>')
    o.extend(items or ['*' + _l(lang, 'Enlaces pendientes de verificación.', 'Links pending verification.') + '*'])
    o.append('\n*' + _l(lang, 'El atlas no publica direcciones de correo; use los canales oficiales.', 'The atlas does not publish email addresses; use the official channels.') + '*\n')
    # 18 References
    sec(17)
    o.append('::: {#refs}\n:::\n')
    return '\n'.join(o) + '\n'
