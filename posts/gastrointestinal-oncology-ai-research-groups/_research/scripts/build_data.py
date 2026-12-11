"""Build the CSV datasets from ../evidence/*.json plus the scorer's judgements below.

The judgements (scores, justifications, topic coding) are one person's reading of
the evidence under ../METHODOLOGY.md. Run: build_data.py, then analyze.py.
"""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CRITERIA = ['relevance', 'publications', 'clinical', 'recent', 'innovation', 'collaboration', 'open_science']

SHORT = {
    'eu-humanitas': 'Humanitas', 'eu-oslo-ceg': 'Oslo CEG', 'eu-amsterdam-tue': 'Amsterdam–Eindhoven',
    'eu-wurzburg': 'Würzburg', 'eu-augsburg-regensburg': 'Augsburg–Regensburg',
    'eu-porto-saojoao': 'Porto São João', 'eu-ucl': 'UCL', 'eu-leuven': 'Leuven', 'eu-simulamet': 'SimulaMet',
    'eu-vigo-ourense': 'Vigo–Ourense', 'la-ieced': 'IECED', 'la-unal-cimalab': 'CIM@LAB (UNAL)',
    'la-uis-bivl2ab': 'BIVL2ab (UIS)', 'la-santacasa-bage': 'Santa Casa Bagé',
    'la-hcfmusp-colonoscopy': 'HC-FMUSP/ICESP', 'la-tec-cvinside': 'CV-inside (Tec)',
    'la-unesp-recogna': 'Recogna (UNESP)',
}

# Score and justification per criterion, in CRITERIA order. 'NA' = evidence not found or not checked.
R10 = '{} original PubMed records 2019–2026 (reviews, editorials, letters excluded; homonyms possible), several tasks.'
REC = '{} original PubMed records since 2023.'
S = {
    'eu-humanitas': [
        (5, R10.format(74)), (5, 'Lead authorship in Gastroenterology and Lancet Gastroenterol Hepatol (32371116, 35304117, 40914178).'),
        (5, 'Led multicentre randomised trials (32371116, 40914178).'), (5, REC.format(52)),
        (1, 'Mainly evaluates commercial or industry systems.'),
        (4, 'International multicentre authorship; little documented engineering co-authorship.'),
        (3, 'Registered trials (NCT04260321); no public data or code found.')],
    'eu-oslo-ceg': [
        (5, R10.format(61)), (5, 'Lead authorship in Lancet Gastroenterol Hepatol, NEJM Evidence, Endoscopy (40816301, 38319238, 39999970).'),
        (5, 'Prospective multicentre diagnostic study (38319238); randomised ACCEPT trial registered and enrolling by 2024.'),
        (5, REC.format(38)), (1, 'Evaluates existing AI systems and their consequences.'),
        (4, 'International multicentre studies; little documented engineering co-authorship.'),
        (3, 'Registered trials and public EU project record; no public data or code found.')],
    'eu-amsterdam-tue': [
        (5, R10.format(39)), (5, 'Lead authorship in Gastroenterology, Lancet Digital Health, Medical Image Analysis (31759929, 38000874, 39173410).'),
        (3, 'External validation and reader studies (38000874, 40562067); no patient-level trial results found.'),
        (5, REC.format(24)), (5, 'Foundation-model pretraining and robustness benchmarks (40749857, 38574544).'),
        (5, 'International multicentre data with documented clinical–engineering team.'),
        (4, 'Public pretrained weights and code; reuse and access terms not checked.')],
    'eu-wurzburg': [
        (5, R10.format(29)), (5, 'Repeated lead authorship in Endoscopy (37080235, 37532115, 41082920).'),
        (5, 'Led a multicentre randomised trial (41922731).'), (5, REC.format(19)),
        (5, 'Own systems, a video benchmark and an image style-transfer method (35701020, 42050035).'),
        (3, 'Documented clinical–computer-science team; national multicentre trial.'),
        (3, 'System stated as free for research; public code or data location not verified.')],
    'eu-augsburg-regensburg': [
        (5, R10.format(25)), (5, 'Repeated lead authorship in Gut and Endoscopy (31541004, 36109151, 38547927).'),
        (4, 'Led a randomised video reader trial (38547927), not a patient-level trial.'), (5, REC.format(12)),
        (4, 'Own segmentation and decision-support models (36109151).'),
        (4, 'Clinical–engineering team with international co-authors.'),
        ('NA', 'No public data or code found; search not exhaustive.')],
    'eu-porto-saojoao': [
        (5, R10.format(41)), (4, 'Lead authorship in American Journal of Gastroenterology and Clinical Gastroenterology and Hepatology; many other venues mid-visibility.'),
        (5, 'Multicentre prospective validation across 7 centres (40874973).'), (5, REC.format(23)),
        (3, 'Develops its own convolutional networks.'),
        (5, 'Multicentre, multi-country data with engineering co-authors.'),
        ('NA', 'No public data or code found; search not exhaustive.')],
    'eu-ucl': [
        (5, R10.format(46)), (5, 'Lead authorship in Gastrointestinal Endoscopy, Medical Image Analysis, Lancet Digital Health.'),
        (3, 'External and retrospective video validation (36527309, 34748665).'), (5, REC.format(30)),
        (5, 'Temporal video methods (36209637, 36874484).'),
        (5, 'International multicentre work with clinical–engineering authorship.'),
        (3, 'Public polyp video test set stated; download location not verified.')],
    'eu-leuven': [
        (5, R10.format(30)), (5, 'Repeated lead authorship in Gut and Gastroenterology (38876773, 31915237, 33058863).'),
        (5, 'Multicentre prospective second-observer trial (38876773).'), (5, REC.format(17)),
        (3, 'Develops its own detection and scoring systems.'),
        (4, 'International multicentre work with local engineering team.'),
        (3, 'Registered protocol (NCT04442607); no public data or code found.')],
    'eu-simulamet': [
        (5, R10.format(15)), (4, 'Lead authorship in Scientific Data and Medical Image Analysis; IEEE JBHI.'),
        (1, 'Dataset and benchmark work; no clinical validation led by the team was found.'),
        (4, '6 original PubMed records since 2023; conference output under-counted.'),
        (5, 'Public datasets and benchmarks (32859981, 34045470).'),
        (4, 'Computer scientists with hospital clinicians; international challenges.'),
        (5, 'HyperKvasir public, documented and widely cited.')],
    'eu-vigo-ourense': [
        (3, '9 original PubMed records 2019–2026.'), (4, 'Two last-author trials in Endoscopy (42365851, 42331035); other papers mostly in Diagnostics.'),
        (5, 'Led multicentre randomised trials (42365851, 42331035, 41226043).'), (5, REC.format(8)),
        (4, 'Own detection and characterisation system and multimodal cohort (41863886).'),
        (4, 'Clinical–engineering team; international co-author on a 2026 trial.'),
        (4, 'Public code; image cohort available on request for non-profit use.')],
    'la-ieced': [
        (2, '3 original endoscopy articles plus a case report identified; lower bound.'),
        (4, 'Lead authorship in Endoscopy and Gastrointestinal Endoscopy (36781156, 37827432).'),
        (3, 'Multicentre external validation on new videos (36781156).'), (3, '4 items since 2023.'),
        (3, 'Develops its own networks.'), (3, 'Multicentre co-authorship; engineering collaboration not documented.'),
        (3, 'Trial registration NCT05147389; no public code or data found.')],
    'la-unal-cimalab': [
        (5, '12 DOI-verified items counted manually (lower bound), several tasks; only 7 are itemised in publications.csv.'),
        (4, 'Lead authorship in IEEE Transactions on Medical Imaging and Scientific Data (41801777, 39824869).'),
        (1, 'Retrospective internal evaluation only was found.'), (4, '6 items since 2023.'),
        (5, '3D reconstruction methods and a public benchmark (38714018, 39824869).'),
        (4, 'Clinical–engineering authorship with an international co-author.'),
        (4, 'Public code, model checkpoints and dataset; reuse by others not checked.')],
    'la-uis-bivl2ab': [
        (3, '6 items counted manually (lower bound).'),
        (3, 'Computers in Biology and Medicine, a physics-engineering journal and EMBC.'),
        (2, 'Internal evaluation plus limited external-dataset testing (41380181).'), (2, '2 items since 2023.'),
        (4, 'Own translation and weakly supervised methods (38277922).'),
        (1, 'Single laboratory; no clinical co-authors verified.'),
        ('NA', 'No code release found; search not exhaustive.')],
    'la-santacasa-bage': [
        (2, '3 original articles.'), (2, 'Clinical Endoscopy, Revista de Gastroenterología del Perú, Saudi Journal of Gastroenterology.'),
        (5, 'Led two randomised trials (41943654, 41530068); neither showed a significant difference.'), (3, '3 items since 2023.'),
        (1, 'Applies commercial systems.'), (2, 'International co-authors; no engineering collaboration found.'),
        ('NA', 'No registration, data or code retrieved.')],
    'la-hcfmusp-colonoscopy': [
        (2, '3 original articles.'), (2, 'Life, ABCD and Critical Reviews in Oncogenesis.'),
        (5, 'Led a single-centre randomised trial; only a secondary analysis was located (43090610).'), (3, '3 items since 2023.'),
        (1, 'Evaluates existing systems.'), (3, 'Clinical and computational authors within one university system.'),
        (3, 'Registered trial (NCT07066046).')],
    'la-tec-cvinside': [
        (3, '5 DOI-verified items counted manually (lower bound).'), (1, 'Conference and workshop papers only were verified.'),
        (1, 'Technical evaluation only.'), (3, '5 items since 2023.'),
        (5, 'New losses and a robustness benchmark (SUPRA, EndoDepth).'),
        (3, 'International engineering co-authors; clinical co-authors not verified.'),
        ('NA', 'No code or data link located.')],
    'la-unesp-recogna': [
        (3, '8 items counted manually, some co-authored in Germany-led work.'),
        (3, 'Computers in Biology and Medicine and other methods journals; one 2019 paper in the line was retracted in 2024.'),
        (1, 'Retrospective internal evaluation only.'), (3, '3 items since 2023.'),
        (4, 'Own hybrid and generative architectures.'), (4, 'International co-authorship with German clinicians and engineers.'),
        (1, 'Code and data on request.')],
}

# What each group works on, coded only where a retrieved publication supports it.
AREAS = ['colon_detection', 'colon_characterisation', 'oesophagus', 'stomach', 'capsule', 'ibd', 'pancreatobiliary']
TOPICS = ['video_analysis', 'foundation_models', 'self_supervised', 'multimodal', 'domain_generalisation',
          'robustness', 'clinical_validation', 'public_data']
A = {
    'eu-humanitas': (['colon_detection', 'colon_characterisation'], ['video_analysis', 'clinical_validation']),
    'eu-oslo-ceg': (['colon_detection', 'colon_characterisation'], ['clinical_validation']),
    'eu-amsterdam-tue': (['oesophagus'], ['video_analysis', 'foundation_models', 'self_supervised', 'domain_generalisation', 'robustness', 'clinical_validation', 'public_data']),
    'eu-wurzburg': (['colon_detection', 'colon_characterisation', 'oesophagus'], ['video_analysis', 'domain_generalisation', 'clinical_validation']),
    'eu-augsburg-regensburg': (['oesophagus'], ['video_analysis', 'multimodal', 'clinical_validation']),
    'eu-porto-saojoao': (['oesophagus', 'stomach', 'capsule', 'pancreatobiliary'], ['video_analysis', 'clinical_validation']),
    'eu-ucl': (['colon_detection', 'colon_characterisation', 'oesophagus'], ['video_analysis', 'public_data']),
    'eu-leuven': (['colon_detection', 'ibd'], ['video_analysis', 'clinical_validation']),
    'eu-simulamet': (['colon_detection', 'oesophagus', 'stomach', 'capsule'], ['video_analysis', 'public_data']),
    'eu-vigo-ourense': (['colon_detection', 'colon_characterisation'], ['video_analysis', 'domain_generalisation', 'multimodal', 'clinical_validation', 'public_data']),
    'la-ieced': (['pancreatobiliary'], ['video_analysis', 'clinical_validation']),
    'la-unal-cimalab': (['stomach', 'colon_characterisation', 'pancreatobiliary'], ['video_analysis', 'public_data']),
    'la-uis-bivl2ab': (['colon_detection', 'colon_characterisation'], ['video_analysis', 'domain_generalisation']),
    'la-santacasa-bage': (['colon_detection', 'colon_characterisation'], ['clinical_validation']),
    'la-hcfmusp-colonoscopy': (['colon_detection'], ['clinical_validation']),
    'la-tec-cvinside': (['colon_detection', 'oesophagus'], ['foundation_models', 'domain_generalisation', 'robustness']),
    'la-unesp-recogna': (['oesophagus'], []),
}


# Opportunities checked by the main reviewer on 2026-12-11 (not tied to a scored group unless group_id is set).
CAPTURE = 'MSCA Doctoral Network CAPTURE (Horizon Europe grant 101311908), capsule endoscopy'
VERIFIED = [
    {'type': 'open_vacancy', 'title': f'{CAPTURE}: DC9 capsule and lesion localisation, ISR / University of Coimbra',
     'status_evidence': 'Listed as open on the project page.', 'deadline': '2027-01-10',
     'url': 'https://capture-dn.eu/dc9/'},
    {'type': 'open_vacancy', 'title': f'{CAPTURE}: DC10 3D reconstruction, ISR / University of Coimbra',
     'status_evidence': 'Listed as open on the project page.', 'deadline': '2027-01-10',
     'url': 'https://capture-dn.eu/dc10/'},
    {'type': 'open_vacancy', 'title': f'{CAPTURE}: DC2 diagnosis of IBD, Innlandet Hospital / NTNU (clinical project)',
     'status_evidence': 'Listed as open on the project page.', 'deadline': '2027-01-31',
     'url': 'https://capture-dn.eu/dc2/'},
    {'type': 'open_vacancy', 'title': f'{CAPTURE}: DC5 capsule optical module, University of Granada (optics project)',
     'status_evidence': 'Project page and EURAXESS advert.', 'deadline': '2027-01-31',
     'funding': '36-month full-time contract (MSCA unit costs)',
     'salary': 'About EUR 2,890 gross living allowance per month (country correction applies) plus about EUR 530 mobility allowance',
     'english': 'Excellent written and spoken English (e.g. TOEFL, IELTS, C1/C2)',
     'other_language': 'Requires a master degree in optical engineering, photonics or biomedical optics (or equivalent granting PhD access)',
     'international_eligibility': 'MSCA mobility rule; applicant must not already hold a PhD',
     'url': 'https://euraxess.ec.europa.eu/jobs/479681'},
    {'group_id': 'eu-wurzburg', 'type': 'unsolicited_applications', 'title': 'InExEn careers page invites unsolicited applications',
     'status_evidence': 'Page read; no specific doctoral vacancy listed.', 'url': 'https://www.ukw.de/en/inexen/career/'},
]


def write(name, rows):
    (ROOT / 'data').mkdir(exist_ok=True)
    with open(ROOT / 'data' / name, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        w.writeheader()
        w.writerows(rows)


def main():
    candidates, publications, evidence, scores, areas, doctoral, queries = [], [], [], [], [], [], []
    for region_file in ('europe', 'latam'):
        data = json.loads((ROOT / 'evidence' / f'{region_file}.json').read_text(encoding='utf-8'))
        for q in data['queries']:
            queries.append({'region': data['region'], 'search_date': data['search_date'],
                            'source': q.get('source'), 'query': q.get('query'), 'hits': q.get('hits')})
        for c in data['candidates']:
            gid = c['id']
            scored = gid in S
            candidates.append({
                'group_id': gid, 'short_name': SHORT.get(gid, c['group_name']), 'group_name': c['group_name'],
                'region': data['region'], 'institution': c['institution'], 'city': c['city'], 'country': c['country'],
                'lat': c.get('lat'), 'lon': c.get('lon'), 'status': 'documented' if scored else 'excluded',
                'reason': '' if scored else c.get('reason', ''),
                'missing_evidence': '; '.join(c.get('missing_evidence') or [])})
            if not scored:
                continue
            for p in c['publications']:
                publications.append({'group_id': gid, **{k: p.get(k) for k in (
                    'pmid', 'doi', 'title', 'first_author', 'year', 'journal', 'group_role', 'design',
                    'finding', 'limitation', 'url')}})
            for u in c['official_urls']:
                evidence.append({'group_id': gid, 'url': u['url'], 'confirms': u.get('what_it_confirms'),
                                 'accessed': u.get('accessed')})
            assert len(S[gid]) == len(CRITERIA), gid
            scores += [{'group_id': gid, 'criterion': k, 'score': s, 'justification': j}
                       for k, (s, j) in zip(CRITERIA, S[gid])]
            has_areas, has_topics = A[gid]
            assert set(has_areas) <= set(AREAS) and set(has_topics) <= set(TOPICS), gid
            areas.append({'group_id': gid, **{k: int(k in has_areas) for k in AREAS},
                          **{k: int(k in has_topics) for k in TOPICS}})
        for o in data['doctoral_opportunities']:
            doctoral.append({k: o.get(k) for k in (
                'group_id', 'type', 'title', 'status_evidence', 'deadline', 'funding', 'salary', 'tuition',
                'english', 'other_language', 'international_eligibility', 'url', 'accessed')})
    for o in VERIFIED:
        doctoral.append({k: o.get(k, '' if k != 'accessed' else '2026-12-11') for k in (
            'group_id', 'type', 'title', 'status_evidence', 'deadline', 'funding', 'salary', 'tuition',
            'english', 'other_language', 'international_eligibility', 'url', 'accessed')})
    write('candidates.csv', candidates)
    write('publications.csv', publications)
    write('institutional_evidence.csv', evidence)
    write('scores.csv', scores)
    write('specialisation.csv', areas)
    write('doctoral_opportunities.csv', doctoral)
    write('search_queries.csv', queries)
    print(len(candidates), 'candidates;', len(S), 'scored;', len(publications), 'publications')


if __name__ == '__main__':
    main()
