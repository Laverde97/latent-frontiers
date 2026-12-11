"""Build ../../references.bib from PubMed (PMIDs) and Crossref (DOIs) records (stdlib only)."""
import json, re, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent.parent / 'references.bib'
UA = {'User-Agent': 'research-script'}

# citation key -> PMID, or DOI when the record is not in PubMed
CITED = {
    'hassan2023': '37639719', 'patel2024': '38056803',
    'maas2026': '41922731', 'troya2024': '37532115', 'sudarevic2023': '37080235',
    'sinonquel2024': '38876773', 'bossuyt2020': '31915237',
    'meinikheim2024': '38547927', 'scheppach2022': '36109151',
    'mascarenhas2026': '40874973', 'mascarenhascrohn2026': '41076040',
    'degroof2020': '31759929', 'fockens2023': '38000874', 'jong2025': '40562067',
    'jong2026': '40749857', 'jaspers2024': '38574544',
    'ahmad2022': '34748665', 'kader2023': '36527309',
    'repici2020': '32371116', 'wallace2022': '35304117', 'rondonotti2025': '40914178',
    'barua2022': '38319238', 'budzyn2025': '40816301',
    'surveillance2026': '42365851', 'fit2026': '42331035', 'polydeep2025': '41226043',
    'borgli2020': '32859981',
    'bravo2025': '39824869', 'cimalab2026': '41801777', 'ruano2024': '38714018',
    'robles2023': '36781156', 'robles2024': '37827432',
    'souza2020': '33059236', 'transconv2025': '10.1007/s00521-025-11299-y',
    'retraction2024': '10.1007/s00521-024-10343-7',
    'santos2026': '41943654', 'santos2025': '41530068',
    'ruiz2024': '38277922', 'uis2026': '41380181', 'safatle2026': '43090610',
    'martinez2023': '10.1109/cvprw59228.2023.00034',
}


# Published corrections found through Crossref/PubMed; their content was not reviewed.
CORRECTED = {'40816301': '10.1016/S2468-1253(25)00294-8', '38277922': '10.1016/j.compbiomed.2026.112097'}


def fetch(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()


def clean(s):
    s = re.sub(r'<[^>]+>', '', s or '').strip().rstrip('.')
    return s.replace('&amp;', '&').replace('&', r'\&').replace('%', r'\%')


def entry(key, fields):
    body = ',\n'.join(f'  {k} = {{{v}}}' for k, v in fields.items() if v)
    return f'@article{{{key},\n{body}\n}}\n'


def main():
    pm = {k: v for k, v in CITED.items() if v.isdigit()}
    root = ET.fromstring(fetch('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&retmode=xml&id='
                               + ','.join(pm.values())))
    records = {a.findtext('.//MedlineCitation/PMID'): a for a in root.findall('PubmedArticle')}
    out = []
    for key, ident in CITED.items():
        if ident.isdigit():
            a = records[ident]
            art = a.find('.//Article')
            names = [f"{x.findtext('LastName')}, {x.findtext('ForeName') or x.findtext('Initials') or ''}"
                     if x.findtext('LastName') else '{' + (x.findtext('CollectiveName') or '') + '}'
                     for x in art.findall('AuthorList/Author')]
            if len(names) > 8:
                names = names[:6] + ['others']
            date = art.find('Journal/JournalIssue/PubDate')
            year = date.findtext('Year') or (date.findtext('MedlineDate') or '')[:4]
            doi = next((i.text for i in a.findall('.//PubmedData/ArticleIdList/ArticleId') if i.get('IdType') == 'doi'), '')
            fields = {'author': ' and '.join(names), 'title': '{' + clean(''.join(art.find('ArticleTitle').itertext())) + '}',
                      'journal': clean(art.findtext('Journal/Title')), 'year': year,
                      'volume': art.findtext('Journal/JournalIssue/Volume'), 'doi': doi,
                      'note': f'PMID: {ident}' + (f'. Correction: doi:{CORRECTED[ident]}' if ident in CORRECTED else '')}
        else:
            m = json.loads(fetch('https://api.crossref.org/works/' + urllib.parse.quote(ident)))['message']
            names = [f"{x.get('family', '')}, {x.get('given', '')}" for x in m.get('author', [])]
            fields = {'author': ' and '.join(names) or '{Springer Nature}', 'title': '{' + clean(m['title'][0]) + '}',
                      'journal': clean(m['container-title'][0]), 'year': str(m['issued']['date-parts'][0][0]),
                      'volume': m.get('volume'), 'doi': ident}
        out.append(entry(key, fields))
    OUT.write_text('\n'.join(out), encoding='utf-8')
    print(len(out), 'entries')


if __name__ == '__main__':
    main()
