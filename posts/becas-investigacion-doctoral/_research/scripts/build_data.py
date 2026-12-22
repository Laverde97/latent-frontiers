"""Merge evidence, counts, scores and checks into _data/groups.json (stdlib only).

Taxonomy: free-text modalities/cancers/methods are mapped to fixed bilingual categories by
keyword rules (below) applied to the candidate's own fields and its listed paper titles.
Selection: the 10 highest-ranked eligible groups per region (score, then lower bound), unless
_data/selection_overrides.json says otherwise (each override carries a written reason).
"""
import csv
import json
import re
from collections import Counter
from common import DATA, RESEARCH, REGIONS, load_evidence

MODALITY = [
    ('ct', 'TC / TCBD', 'CT / LDCT', r'\bct\b|computed tomograph|ldct|cbct|ct urogram|tomography'),
    ('mri', 'Resonancia magnética', 'MRI', r'\bmri\b|\bmr\b|magnetic resonance|mpmri|\bdwi\b|\bdce\b|diffusion-weighted|diffusion mri|\bmrs\b|spectroscopic imaging|verdict|mr-linac'),
    ('pet', 'PET / SPECT', 'PET / SPECT', r'\bpet\b|pet/ct|pet/mri|\bspect\b|nuclear medicine|psma|fdg|positron'),
    ('mammo', 'Mamografía / DBT', 'Mammography / DBT', r'mammogra|tomosynthesis|\bdbt\b|\bcem\b|breast screening'),
    ('us', 'Ecografía', 'Ultrasound', r'ultrasound|ultrasonograph|\bbus\b|elastograph'),
    ('xray', 'Rayos X', 'X-ray', r'x-ray|radiograph'),
    ('path', 'Patología digital', 'Digital pathology', r'patholog|histolog|whole.slide|\bwsi\b|h&e|tissue|cytolog|ihc|immunohisto|multiplex|tma|microscop'),
    ('endo', 'Endoscopia', 'Endoscopy', r'endoscop|colonoscop|capsule|gastroscop|\beus\b|cholangioscop|barrett|polyp|nbi|ipcl'),
    ('skin', 'Dermatoscopia / piel', 'Dermoscopy / skin', r'dermoscop|dermatolog|skin|melanoma|clinical photograph|smartphone'),
    ('optical', 'Óptica y espectroscópica', 'Optical / spectroscopic', r'\boct\b|optical coherence|raman|infrared|ftir|hyperspectral|fluorescen|thermograph|microwave|spectroscop'),
]
CANCER = [
    ('breast', 'Mama', 'Breast', r'breast|mammo'),
    ('lung', 'Pulmón', 'Lung', r'lung|nsclc|pulmonary|thoracic|mesothelioma'),
    ('crc', 'Colorrectal', 'Colorectal', r'colorectal|colon|rectal|\bcrc\b|polyp|adenoma'),
    ('upper_gi', 'Gástrico / esofágico', 'Gastric / oesophageal', r'gastric|stomach|oesophag|esophag|barrett'),
    ('hpb', 'Hígado, vías biliares y páncreas', 'Liver, biliary and pancreas', r'liver|hepat|hcc|biliary|cholangio|pancrea'),
    ('prostate', 'Próstata', 'Prostate', r'prostat'),
    ('uro', 'Riñón y vejiga', 'Kidney and bladder', r'renal|kidney|bladder|urothel'),
    ('gyn', 'Ginecológico', 'Gynaecological', r'ovar|cervi|endometr|gynae|gyne'),
    ('brain', 'Cerebro / SNC', 'Brain / CNS', r'brain|glioma|glioblastoma|neuro-onc|medulloblastoma|cns'),
    ('skin', 'Piel / melanoma', 'Skin / melanoma', r'skin|melanoma|basal cell|dermat'),
    ('hn', 'Cabeza y cuello / oral', 'Head and neck / oral', r'head and neck|oral|oropharyn|salivary|parotid|thyroid|odontogenic'),
    ('haem', 'Hematológico', 'Haematological', r'lymphoma|myeloma|leukaemia|leukemia'),
    ('sarcoma', 'Sarcoma / hueso', 'Sarcoma / bone', r'sarcoma|bone tumou?r|\bgist\b|skeletal metast|bone metast'),
    ('paeds', 'Pediátrico', 'Paediatric', r'paediatric|pediatric|neuroblastoma|medulloblastoma'),
    ('pan', 'Pan-cáncer / múltiple', 'Pan-cancer / multiple', r'pan-cancer|multi-cancer|multiple cancer|multi-organ|several cancer|various cancer|13 solid|solid tumou?rs|cancer types'),
]
METHOD = [
    ('cnn', 'Aprendizaje profundo / CNN', 'Deep learning / CNNs', r'cnn|convolution|resnet|efficientnet|deep learning|deep cnn'),
    ('unet', 'U-Net / nnU-Net', 'U-Net / nnU-Net', r'u-net|unet|nnu-net|encoder-decoder|segmentation'),
    ('vit', 'Transformers / ViT', 'Transformers / ViT', r'transformer|\bvit\b|swin|attention'),
    ('mil', 'MIL / supervisión débil', 'MIL / weak supervision', r'multiple.instance|\bmil\b|weak'),
    ('ssl', 'Autosupervisado / fundacional', 'Self-supervised / foundation', r'self-supervis|foundation|contrastive|\buni\b|representation learning'),
    ('gen', 'IA generativa', 'Generative AI', r'gan\b|gans|generative|diffusion model|diffusion-based|cyclegan|synthes'),
    ('gnn', 'Redes de grafos', 'Graph neural networks', r'graph neural|\bgnn|graph-based|graph convolution|graph attention'),
    ('radiomics', 'Radiómica / ML clásico', 'Radiomics / classical ML', r'radiomic|svm|random forest|xgboost|classical ml|logistic|lasso|elastic|pls|nomogram|discriminant'),
    ('federated', 'Aprendizaje federado', 'Federated learning', r'federat|swarm'),
    ('xai', 'IA explicable', 'Explainable AI', r'explainab|interpretab|xai|counterfactual'),
    ('uq', 'Incertidumbre / bayesiano', 'Uncertainty / Bayesian', r'uncertaint|bayes|calibrat|confidence estimation'),
    ('surv', 'Análisis de supervivencia', 'Survival analysis', r'surviv|cox|prognos|c-index'),
    ('mm', 'Multimodal', 'Multimodal', r'multimodal|multi-modal|radiogenomic|metadata|fusion|morpho-molecular|spatial transcript'),
]
REGION_LABEL = {
    'latam': ('Latinoamérica', 'Latin America'),
    'continental-europe': ('Europa continental', 'Continental Europe'),
    'ireland': ('Irlanda', 'Ireland'),
    'uk': ('Reino Unido', 'United Kingdom'),
}
COUNTRY_ES = {'Germany': 'Alemania', 'Netherlands': 'Países Bajos', 'France': 'Francia', 'Spain': 'España',
              'Italy': 'Italia', 'Switzerland': 'Suiza', 'Sweden': 'Suecia', 'Denmark': 'Dinamarca',
              'Norway': 'Noruega', 'Austria': 'Austria', 'Portugal': 'Portugal', 'Belgium': 'Bélgica',
              'Finland': 'Finlandia', 'Poland': 'Polonia', 'Ireland': 'Irlanda', 'United Kingdom': 'Reino Unido',
              'Brazil': 'Brasil', 'Mexico': 'México', 'Colombia': 'Colombia', 'Chile': 'Chile', 'Argentina': 'Argentina',
              'Peru': 'Perú', 'Ecuador': 'Ecuador', 'Uruguay': 'Uruguay', 'Costa Rica': 'Costa Rica'}
ISO = {'Germany': 'DE', 'Netherlands': 'NL', 'France': 'FR', 'Spain': 'ES', 'Italy': 'IT', 'Switzerland': 'CH',
       'Sweden': 'SE', 'Denmark': 'DK', 'Norway': 'NO', 'Austria': 'AT', 'Portugal': 'PT', 'Belgium': 'BE',
       'Finland': 'FI', 'Poland': 'PL', 'Ireland': 'IE', 'United Kingdom': 'GB', 'Brazil': 'BR', 'Mexico': 'MX',
       'Colombia': 'CO', 'Chile': 'CL', 'Argentina': 'AR', 'Peru': 'PE', 'Ecuador': 'EC', 'Uruguay': 'UY',
       'Costa Rica': 'CR'}


def classify(text, table):
    t = text.lower()
    return [k for k, _, _, rx in table if re.search(rx, t)]


def read_csv(name):
    p = RESEARCH / 'data' / name
    return list(csv.DictReader(p.open(encoding='utf-8'))) if p.exists() else []


def main():
    ev = load_evidence()
    counts = {r['group_id']: r for r in read_csv('pubmed_counts.csv')}
    scores = {r['group_id']: r for r in read_csv('scores.csv')}
    sens = {r['group_id']: r for r in read_csv('sensitivity.csv')}
    checks = Counter((r['group_id'], r['status']) for r in read_csv('identifier_checks.csv'))
    raw_scores = json.loads((DATA / 'scores.json').read_text(encoding='utf-8'))
    overrides = {}
    mpath = RESEARCH / 'data' / 'missing_data_check.csv'
    miss = {r['group_id']: r for r in csv.DictReader(mpath.open(encoding='utf-8'))} if mpath.exists() else {}
    ov = DATA / 'selection_overrides.json'
    if ov.exists():
        overrides = json.loads(ov.read_text(encoding='utf-8'))
    groups = []
    for region in REGIONS:
        cands = ev.get(region, {}).get('candidates', [])
        base = {c['id']: c for c in cands if not c.get('supplements')}
        for c in cands:  # merge supplements (pass-2 additions) into their base entry
            if c.get('supplements') and c['supplements'] in base:
                b = base[c['supplements']]
                seen = {(p.get('doi') or '').lower() for p in b.get('publications', [])}
                b['publications'] += [p for p in c.get('publications', []) if (p.get('doi') or '').lower() not in seen]
        for c in base.values():
            pubs = c.get('publications', [])
            text_m = ' '.join(c.get('modalities', []) + [p.get('modality') or '' for p in pubs] + [p.get('title', '') for p in pubs])
            text_c = ' '.join(c.get('cancers', []) + [p.get('cancer') or '' for p in pubs] + [p.get('title', '') for p in pubs])
            text_x = ' '.join(c.get('methods', []) + c.get('tasks', []) + [p.get('title', '') for p in pubs])
            s = scores.get(c['id'], {})
            rs = raw_scores.get(c['id'], {})
            groups.append({
                'id': c['id'], 'region': region, 'region_es': REGION_LABEL[region][0], 'region_en': REGION_LABEL[region][1],
                'name': c.get('group_name'), 'name_is_official': c.get('group_name_is_official'),
                'institution': c.get('institution'), 'department': c.get('faculty_department'),
                'city': (c.get('city') or '').split('(')[0].strip(), 'country': c.get('country'),
                'country_es': COUNTRY_ES.get(c.get('country'), c.get('country')), 'country_code': ISO.get(c.get('country')),
                'nation': c.get('nation'), 'lat': c.get('lat'), 'lon': c.get('lon'),
                'official_urls': c.get('official_urls', []),
                'senior_investigators': c.get('senior_investigators', []),
                'modalities': classify(text_m, MODALITY), 'cancers': classify(text_c, CANCER),
                'methods': classify(text_x, METHOD),
                'n_listed_publications': len(pubs),
                'n_ids_verified': checks.get((c['id'], 'verified'), 0),
                'pubmed_2019_2026': counts.get(c['id'], {}).get('n_2019_2026'),
                'pubmed_2022_2026': counts.get(c['id'], {}).get('n_2022_2026'),
                'pubmed_query': counts.get(c['id'], {}).get('queries'),
                'scores': {k: rs.get(k) for k in ('C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8')},
                'score': float(s['score']) if s else None, 'lower_bound': float(s['lower_bound']) if s else None,
                'upper_bound': float(s['upper_bound']) if s and s.get('upper_bound') else None,
                'median_imputed': float(s['median_imputed']) if s and s.get('median_imputed') else None,
                'coverage': float(s['coverage']) if s and s.get('coverage') else None,
                'rank': int(s['rank']) if s and s.get('rank') else None, 'na': s.get('na') if s else None,
                'rank_p05': int(sens[c['id']]['rank_p05']) if c['id'] in sens and sens[c['id']].get('rank_p05') else None,
                'rank_p95': int(sens[c['id']]['rank_p95']) if c['id'] in sens and sens[c['id']].get('rank_p95') else None,
                'selection_depends_on_na': miss.get(c['id'], {}).get('selection_depends_on_na_rule') == 'True',
                'qualifying_verified': rs.get('qualifying_verified'),
                'exclusion_reason_es': rs.get('exclusion_reason_es'),
                'top10_random_weights': float(sens[c['id']]['top10_random_weights']) if c['id'] in sens else None,
                'top10_perturbed_scores': float(sens[c['id']]['top10_perturbed_scores']) if c['id'] in sens else None,
                'note': rs.get('note'), 'note_es': rs.get('note_es'),
                'eligible': rs.get('eligible', None) if rs else None,
                'exclusion_reason': rs.get('exclusion_reason') or c.get('exclusion_reason'),
                'flags': c.get('flags', []),
                'deep': (RESEARCH / 'deep' / f"{c['id']}.json").exists(),
            })
    for region in REGIONS:
        ranked = sorted([g for g in groups if g['region'] == region and g['eligible'] and g['rank'] is not None],
                        key=lambda g: g['rank'])
        chosen = [g['id'] for g in ranked[:10]]
        for o in overrides.get(region, []):
            if o['out'] in chosen and o['in'] not in chosen:
                chosen[chosen.index(o['out'])] = o['in']
        for g in groups:
            if g['region'] == region:
                g['selected'] = g['id'] in chosen
                g['override'] = next((o['reason'] for o in overrides.get(region, []) if o['in'] == g['id']), None)
    (DATA / 'groups.json').write_text(json.dumps(groups, ensure_ascii=False, indent=1), encoding='utf-8')
    tax = {'modality': [(k, es, en) for k, es, en, _ in MODALITY], 'cancer': [(k, es, en) for k, es, en, _ in CANCER],
           'method': [(k, es, en) for k, es, en, _ in METHOD], 'region': REGION_LABEL}
    (DATA / 'taxonomy.json').write_text(json.dumps(tax, ensure_ascii=False, indent=1), encoding='utf-8')
    print(Counter((g['region'], g['selected']) for g in groups))


if __name__ == '__main__':
    main()
