"""ES/EN parity check for the generated atlas pages. Stdlib only.

For each Spanish page and its English counterpart, compares counts of headings, table rows, details blocks,
external links and citation keys. Any difference is listed in _research/data/parity_check.md (exit code 1 if any).
"""
import re
import sys
from build_pages import POST, SLUG, TOPICS, path_of

RX = {'headings': re.compile(r'^#{2,4} ', re.M), 'table_rows': re.compile(r'^\|.*\|\s*$', re.M),
      'details': re.compile(r'<details'), 'ext_links': re.compile(r'https?://'), 'citations': re.compile(r'@[a-z][\w:-]+')}


def pairs():
    for kind, slugs in (('group', None), ('region', None), ('topic', None)):
        if kind == 'group':
            for f in sorted((POST / 'grupos').glob('*.qmd')):
                yield f.stem, POST / path_of('es', 'group', f.stem), POST / path_of('en', 'group', f.stem)
        elif kind == 'region':
            for r in SLUG['es']:
                yield r, POST / path_of('es', 'region', SLUG['es'][r]), POST / path_of('en', 'region', SLUG['en'][r])
        else:
            for k, (es, en) in TOPICS.items():
                yield k, POST / path_of('es', 'topic', es), POST / path_of('en', 'topic', en)
    yield 'portal', POST / '_portal-es.qmd', POST / 'en' / '_portal-en.qmd'


def counts(p):
    s = p.read_text(encoding='utf-8')
    return {k: len(r.findall(s)) for k, r in RX.items()}


def main():
    issues, n = [], 0
    for key, es, en in pairs():
        n += 1
        if not es.exists() or not en.exists():
            issues.append(f'- {key}: missing {"ES" if not es.exists() else "EN"} page')
            continue
        a, b = counts(es), counts(en)
        diff = {k: (a[k], b[k]) for k in a if a[k] != b[k]}
        if diff:
            issues.append(f'- {key}: ' + ', '.join(f'{k} ES {x} / EN {y}' for k, (x, y) in diff.items()))
    out = ['# ES/EN parity check', '', f'Page pairs: {n}; pairs with differences: {len(issues)}', ''] + issues
    (POST / '_research' / 'data' / 'parity_check.md').write_text('\n'.join(out) + '\n', encoding='utf-8')
    print(f'pairs {n} differences {len(issues)}')
    for i in issues[:40]:
        print(i)
    return 1 if issues else 0


if __name__ == '__main__':
    sys.exit(main())
