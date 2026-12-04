"""Allowlisted public search data from a private Shoptet marketing export. No imports."""
import argparse
import datetime as dt
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import unicodedata
from html.parser import HTMLParser
import urllib.request
import urllib.error
import time
import xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo

ORIGINS = {'ee': 'https://www.elektroenergy.sk', 'lightee': 'https://www.lightee.sk'}
ALLOWED = {'code','ean','name','url','image','brand','category','price','stock','availability','visibility','params','shortDescription','description','unit','minOrder','orderStep','packageAmount','measureAmount','measureUnit'}

class PlainText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = []
        self.parts = []
    def handle_starttag(self, tag, attrs):
        if tag in {'script','style','template','noscript','svg','form','button','label','fieldset'}:
            self.skip.append(tag)
        if not self.skip and tag in {'br','p','div','li','h2','h3','h4','tr','td','th','section','summary'}:
            self.parts.append(' ')
    def handle_endtag(self, tag):
        if self.skip and tag == self.skip[-1]:
            self.skip.pop()
        elif not self.skip:
            self.parts.append(' ')
    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)

def plain(value):
    p = PlainText()
    p.feed(value or '')
    return re.sub(r'\s+', ' ', ''.join(p.parts)).strip()[:40000]

def num(value):
    try:
        return float(str(value).replace(',', '.')) if value is not None and str(value).strip() else None
    except ValueError:
        return None

def folded(value):
    return ''.join(c for c in unicodedata.normalize('NFKD',value.casefold()) if not unicodedata.combining(c))

def parameter(key,value):
    aliases={'krytie':'Krytie','krytie (ip)':'Krytie','stupen krytia':'Krytie',
        'farba':'Farba','farba svetla':'Farba svetla','farba led diod':'Farba svetla',
        'menovity prud':'Menovitý prúd','pocet polov':'Počet pólov','poly':'Počet pólov',
        'patica':'Pätica','vykon':'Výkon','prikon':'Príkon','napajanie':'Napájanie','material':'Materiál'}
    key=aliases.get(folded(key),key[:1].upper()+key[1:])
    if key in {'Farba','Farba svetla'}:
        colors={'biela':'Biela','biely':'Biela','cierna':'Čierna','cierny':'Čierna','siva':'Sivá','sivy':'Sivá',
            'modra':'Modrá','modry':'Modrá','cervena':'Červená','cerveny':'Červená','drevo':'Drevo',
            'antracit':'Antracit','transparentna':'Transparentná','transparentny':'Transparentná'}
        value=colors.get(folded(value),value[:1].upper()+value[1:])
    elif key=='Krytie': value=value.upper().replace(' ','')
    elif key=='Materiál': value=value[:1].upper()+value[1:].lower()
    unit=re.fullmatch(r'(\d+(?:[.,]\d+)?)\s*(mA|mAh|Ah|A|kW|W|kV|V|mm|cm|m|K|lm|Hz|ks)',value,re.I)
    if unit:
        names={'ma':'mA','mah':'mAh','ah':'Ah','a':'A','kw':'kW','w':'W','kv':'kV','v':'V','mm':'mm','cm':'cm','m':'m','k':'K','lm':'lm','hz':'Hz','ks':'ks'}
        value=unit[1].replace('.',',')+' '+names[unit[2].lower()]
    return key,value

def safe_url(value, origin, image=False):
    from urllib.parse import urljoin, urlsplit
    if not value:
        return ''
    u = urlsplit(urljoin(origin, value))
    if u.scheme != 'https' or u.username or u.password or (not image and u.scheme + '://' + u.netloc != origin):
        return ''
    return u.geturl()

def effective_price(p, now):
    regular, action = num(p.findtext('PRICE_VAT')), num(p.findtext('ACTION_PRICE'))
    if action is None or action <= 0 or regular is None or action >= regular:
        return regular
    def date(tag):
        s = p.findtext(tag)
        if not s or s.startswith('0000-'):
            return None
        try:
            value = dt.datetime.fromisoformat(s)
            return value if value.tzinfo else value.replace(tzinfo=ZoneInfo('Europe/Bratislava'))
        except ValueError:
            raise ValueError('Invalid sale date for code ' + (p.findtext('CODE') or '?'))
    start, end = date('ACTION_PRICE_FROM'), date('ACTION_PRICE_UNTIL')
    return action if (start is None or now >= start) and (end is None or now <= end) else regular

def build(shop, body, now=None):
    now = now or dt.datetime.now(dt.timezone.utc)
    if re.search(br'<!DOCTYPE|<!ENTITY', body, re.I):
        raise ValueError('DTD/entities are not allowed')
    root = ET.fromstring(body)
    if root.tag != 'SHOP':
        raise ValueError('Expected Shoptet marketing SHOP')
    origin, products, seen = ORIGINS[shop], [], set()
    omitted, note_count, foreign = {}, 0, 0
    for p in root.findall('SHOPITEM'):
        get = lambda key: (p.findtext(key) or '').strip()
        note_count += bool(get('INTERNAL_NOTE'))
        visibility, code = get('VISIBILITY'), get('CODE')
        reason = None
        if visibility not in {'visible','blocked'} or get('VISIBLE') == '0': reason = 'not_public'
        elif not code or not get('NAME'): reason = 'missing_identity'
        elif re.search(r'\beesync\b|\bplaceholder\b', get('NAME'), re.I): reason = 'internal_name'
        elif get('CURRENCY') not in {'','EUR'}: reason = 'other_currency'
        url = safe_url(get('ORIG_URL') or get('URL'), origin)
        if not url: reason = reason or 'invalid_shop_url'
        if reason:
            omitted[reason] = omitted.get(reason, 0) + 1
            continue
        if code in seen:
            raise ValueError('Duplicate code in ' + shop + ': ' + code)
        seen.add(code)
        params = {}
        for node in list(p.findall('./INFORMATION_PARAMETERS/INFORMATION_PARAMETER')) + list(p.findall('./TEXT_PROPERTIES/TEXT_PROPERTY')):
            k, v = plain(node.findtext('NAME')), plain(node.findtext('VALUE'))
            if not k or not v or re.search(r'intern|purchase|nákupn', k, re.I): continue
            k,v=parameter(k,v)
            values = params.setdefault(k, [])
            if v not in values: values.append(v[:400])
        params = {k: v[0] if len(v) == 1 else v for k,v in params.items()}
        stock = num(p.findtext('./STOCK/AMOUNT'))
        row = dict(code=code,ean=get('EAN'),name=plain(get('NAME')),url=url,
            image=safe_url(p.findtext('./IMAGES/IMAGE') or get('IMAGE_REF'),origin,True),
            brand=get('MANUFACTURER'),category=p.findtext('./CATEGORIES/DEFAULT_CATEGORY') or '',
            price=effective_price(p,now),stock=stock,unit=get('UNIT'),visibility=visibility,
            availability=get('AVAILABILITY_IN_STOCK' if stock is not None and stock > 0 else 'AVAILABILITY_OUT_OF_STOCK'),
            minOrder=num(p.findtext('./STOCK/MINIMAL_AMOUNT')),
            orderStep=num(p.findtext('./STOCK/MULTIPLE_AMOUNT')),
            packageAmount=num(p.findtext('./UNIT_OF_MEASURE/PACKAGE_AMOUNT')),
            measureAmount=num(p.findtext('./UNIT_OF_MEASURE/MEASURE_AMOUNT')),
            measureUnit=plain(p.findtext('./UNIT_OF_MEASURE/MEASURE_AMOUNT_UNIT')),
            shortDescription=plain(get('SHORT_DESCRIPTION')),description=plain(get('DESCRIPTION')),params=params)
        assert set(row) == ALLOWED
        products.append(row)
    if not products: raise ValueError('No valid public products for ' + shop)
    feed = dict(format='eshop-search-v3',shop=shop,origin=origin,generatedAt=now.isoformat(),products=products)
    audit = dict(shop=shop,inputProducts=len(root.findall('SHOPITEM')),publicProducts=len(products),omitted=omitted,
        internalNotesRemoved=note_count,sourceSha256=hashlib.sha256(body).hexdigest(),
        withShortDescription=sum(bool(p['shortDescription']) for p in products),withDescription=sum(bool(p['description']) for p in products),
        withParameters=sum(bool(p['params']) for p in products),publicFields=sorted(ALLOWED),
        missingShortDescription=sum(not p['shortDescription'] for p in products),
        missingDescription=sum(not p['description'] for p in products),
        missingParameters=sum(not p['params'] for p in products),
        withMinimumOrder=sum(p['minOrder'] is not None and p['minOrder'] > 1 for p in products))
    return feed,audit

def last_good(shop, body, now=None):
    """Only a previously published, still-fresh public index may be reused."""
    now = now or dt.datetime.now(dt.timezone.utc)
    data=json.loads(body)
    if data.get('shop')!=shop or data.get('origin')!=ORIGINS[shop] or data.get('format')!='eshop-search-v3':
        raise ValueError('Last-good index identity mismatch')
    generated=dt.datetime.fromisoformat(data['generatedAt'])
    if generated.tzinfo is None or not dt.timedelta(minutes=-5)<=now-generated<=dt.timedelta(hours=24):
        raise ValueError('Last-good index is outside the freshness window')
    rows=data.get('products',[])
    if not rows or len(rows)>50000 or any(set(p)!=ALLOWED or not safe_url(p.get('url'),ORIGINS[shop]) for p in rows):
        raise ValueError('Last-good index is not allowlisted public data')
    audit=dict(shop=shop,inputProducts=None,publicProducts=len(rows),omitted={},internalNotesRemoved=0,
        withShortDescription=sum(bool(p['shortDescription']) for p in rows),withDescription=sum(bool(p['description']) for p in rows),
        withParameters=sum(bool(p['params']) for p in rows),publicFields=sorted(ALLOWED),
        missingShortDescription=sum(not p['shortDescription'] for p in rows),missingDescription=sum(not p['description'] for p in rows),
        missingParameters=sum(not p['params'] for p in rows),withMinimumOrder=sum(p['minOrder'] is not None and p['minOrder']>1 for p in rows),
        reusedLastGood=True,sourceGeneratedAt=data['generatedAt'])
    return data,audit

def download(request):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request,timeout=60) as response:
                if response.url.split('?')[0]!=request.full_url.split('?')[0]:
                    raise ValueError('Source redirected unexpectedly')
                body=response.read(100000001)
            if len(body)>100000000: raise ValueError('Source too large')
            return body
        except urllib.error.HTTPError as error:
            if error.code not in {429,500,502,503,504} or attempt==2: raise
        except (urllib.error.URLError,TimeoutError):
            if attempt==2: raise
        time.sleep([3,10][attempt])

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-dir',type=Path)
    parser.add_argument('--output-dir',type=Path,required=True)
    args = parser.parse_args()
    args.output_dir.mkdir(parents=True,exist_ok=True)
    audits=[]
    for shop in ORIGINS:
        previous=None
        if args.source_dir:
            body=(args.source_dir/(shop+'-marketing.xml')).read_bytes()
        else:
            url=os.environ[('EE' if shop=='ee' else 'LIGHTEE')+'_SEARCH_MARKETING_URL']
            from urllib.parse import urlsplit
            u=urlsplit(url)
            if u.scheme+'://'+u.netloc!=ORIGINS[shop] or u.path!='/export/productsMarketing.xml' or 'visibilityId=1' not in u.query.split('&'):
                raise ValueError('Only the approved visible-only shop marketing source is allowed')
            request=urllib.request.Request(url,headers={'User-Agent':'PublicSearchIndex/2.0'})
            try:
                body=download(request)
            except (urllib.error.URLError,TimeoutError) as error:
                # This is public data already deployed by this workflow, never the private export.
                label=type(error).__name__+(' '+str(error.code) if isinstance(error,urllib.error.HTTPError) else '')
                backup=urllib.request.Request('https://dyingindesigner.github.io/eshop-search/search-data/'+shop+'.json',headers={'User-Agent':'PublicSearchIndex/3.0.2','Cache-Control':'no-cache'})
                previous=last_good(shop,download(backup))
                previous[1]['refreshFailure']=label
                print('::warning::'+shop+' feed refresh failed ('+label+'); retained the last verified public index with its original timestamp.')
        feed,audit=previous if previous else build(shop,body)
        target=args.output_dir/(shop+'.json')
        encoded=json.dumps(feed,ensure_ascii=False,separators=(',',':')).encode('utf-8')
        temp=target.with_suffix('.json.tmp');temp.write_bytes(encoded);temp.replace(target)
        target.with_suffix('.json.gz').write_bytes(gzip.compress(encoded,mtime=0))
        audit.update(jsonBytes=len(encoded),gzipBytes=len(gzip.compress(encoded)),generatedAt=feed['generatedAt'])
        audits.append(audit)
    (args.output_dir/'index-manifest.json').write_text(json.dumps({'version':'3.0.2','shops':audits},ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(audits,ensure_ascii=True))

if __name__=='__main__':
    try: main()
    except Exception as error:
        # Feed URLs contain access tokens and must never appear in public build logs.
        print('Search index build failed: '+type(error).__name__)
        raise SystemExit(1)
