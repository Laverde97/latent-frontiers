"""Shared helpers: paths, cached HTTP (stdlib only), text normalisation."""
import difflib
import hashlib
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

RESEARCH = Path(__file__).resolve().parent.parent
POST = RESEARCH.parent
DATA = POST / '_data'
CACHE = RESEARCH / 'cache'
EVIDENCE = RESEARCH / 'evidence'
UA = {'User-Agent': 'research-verification-script'}
REGIONS = ['latam', 'continental-europe', 'ireland', 'uk']


def get_json(url, ttl_days=30):
    """GET a JSON resource with an on-disk cache (keyed by URL hash)."""
    CACHE.mkdir(exist_ok=True)
    key = CACHE / (hashlib.sha1(url.encode()).hexdigest() + '.json')
    if key.exists() and (time.time() - key.stat().st_mtime) < ttl_days * 86400:
        payload = json.loads(key.read_text(encoding='utf-8'))
        return payload.get('body')
    body = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=40) as r:
                body = json.load(r)
            break
        except urllib.error.HTTPError as e:
            if e.code == 404:
                body = {'__not_found__': True}
                break
            time.sleep(2 * (attempt + 1))
        except Exception:
            time.sleep(2 * (attempt + 1))
    if body is None:  # transient failure (e.g. 429): do not cache
        return None
    if isinstance(body, dict) and body.get('__not_found__'):
        body = None
    key.write_text(json.dumps({'url': url, 'fetched': time.strftime('%Y-%m-%d'), 'body': body}),
                   encoding='utf-8')
    time.sleep(0.34)
    return body


def norm(t):
    return re.sub(r'[^a-z0-9]', '', re.sub(r'<[^>]+>', '', t or '').lower())


def sim(a, b):
    return round(difflib.SequenceMatcher(None, norm(a), norm(b)).ratio(), 2)


def norm_doi(d):
    if not d:
        return None
    d = d.strip().lower()
    d = re.sub(r'^https?://(dx\.)?doi\.org/', '', d)
    return d or None


def load_evidence():
    out = {}
    for r in REGIONS:
        for f in sorted(EVIDENCE.glob(f'{r}*.json')):
            d = json.loads(f.read_text(encoding='utf-8'))
            if r in out:
                out[r]['candidates'] += d.get('candidates', [])
            else:
                out[r] = d
    return out


def q(s):
    return urllib.parse.quote(s, safe='')
