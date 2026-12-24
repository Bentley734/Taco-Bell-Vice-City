"""Read-only audit of Taco Bell's geometry, light and uniform update history.

Only this script's report is written. The three game archives are opened rb.
The model names in dictionary resources are labels from the exporter's first
member, not asserted independent streaming names.
"""
from collections import Counter
from pathlib import Path
import hashlib
import json
import struct
import zlib

HERE = Path(__file__).resolve().parent
GAME = HERE.parent.parent
TOOL = GAME / 'TOOL-Wardrobe'
read = lambda f: json.loads(f.read_text(encoding='utf-8-sig'))
sha = lambda data: hashlib.sha256(data).hexdigest()
ranges = {}
checks = Counter()
stage_counts = Counter()


def add(plan, stage):
    name = plan['archive']
    assert name in ['levels.rpf','data.rpf','packs.rpf']
    assert plan['size'] == (GAME/name).stat().st_size
    for e in plan['entries']:
        k = name, e['offset'], e['length']
        if k in ranges:
            assert ranges[k]['installedHash'] == e['originalHash'].lower(), (k,stage)
        r = ranges.setdefault(k, dict(archive=name, offset=e['offset'], length=e['length'],
                                      originalHash=e['originalHash'].lower(), stages=[], spans=[]))
        r['stages'].append(stage)
        r['installedHash'] = e['installedHash'].lower()
        stage_counts[stage]+=1
        for s in e.get('spans',[]):
            r['spans'].append((stage,s))


for item in read(TOOL/'TacoBellWindows/models.json'):
    assert sha((TOOL/'TacoBellWindows'/item['delta']).read_bytes()) == item['sha'].lower()
    add(item, item['delta'])
for path in [TOOL/'Taco Bell Window Type',TOOL/'Taco Bell Road Sign',TOOL/'Taco Bell Marquees',
             GAME/'TacoBell-Sign',GAME/'TacoBell-DriveThru',GAME/'TacoBell-Night',GAME/'TacoBell-Booths']:
    add(read(path/'Ranges.json'),path.name)
back = GAME/'TacoBell-BackPrint'
add(dict(archive='data.rpf', size=481544304, entries=[dict(offset=451068224, length=7169,
         originalHash=sha((back/'TacoBomb.zlib').read_bytes()), installedHash=sha((back/'Artwork.zlib').read_bytes()))]),'TacoBell-BackPrint')

archive_map = {'levels':'StoreMap115', 'data':'StoreMap115','packs':'objectindex'}
models = {}
for archive,folder in archive_map.items():
    idx = read(TOOL/f'work/{folder}/cache/index/{archive}.json')
    assert idx['size']==(GAME/idx['archive']).stat().st_size
    for model in idx['entries']:
        for i,(offset,size,decoded_size) in enumerate(model.get('streams',[])):
            k=archive+'.rpf',offset,size
            if k not in ranges:
                continue
            r = ranges[k]
            assert 'resource' not in r
            r.update(resource=model['id'], stream=i, decodedSize=decoded_size,
                     exportName=model.get('name'), kind=model.get('rtype') or model['kind'])
            models[model['id']]=model
    del idx

lights={r['id']:r for r in read(TOOL/'work/tacobuilding/night/sets.json')}
verified={r['id']:r for f in ('TacoBell-DriveThru/Verified-models.json','TacoBell-Night/Verified.json') for r in read(GAME/f)['report']}
end={}
for (archive,offset,size),r in sorted(ranges.items()):
    assert offset >= end.get(archive,0)
    end[archive]=offset+size
    with (GAME/archive).open('rb') as fp:
        fp.seek(offset)
        raw=fp.read(size)
    assert sha(raw)==r['installedHash']
    data=zlib.decompress(raw)
    assert len(data)==r['decodedSize']
    checks['ranges']+=1
    for stage,s in r.pop('spans'):
        section=data[s['at']:s['at']+s['size']]
        assert len(section)==s['size']
        assert s['after'].lower() in (section.hex(),sha(section)),(stage,r['resource'],s['at'])
        checks[stage+'.spans']+=1
    if r['resource'] in lights:
        row=lights[r['resource']]
        r['owner']=row['name']
        r['ownerResource']=row['model_id']
        original=(TOOL/'Taco Bell Lights/Original'/f'{offset}.z').read_bytes()
        assert sha(original)==r['originalHash']
        before=zlib.decompress(original)
        red={'ff0207','ff2318','ff0d00','ff0c00'}
        tint=bytes.fromhex('9829ff')
        after=before
        count=0
        for color in red:
            for item in row['lights']:
                if item['colour']!=color: continue
                coord=struct.pack('<3f',*item['position'])
                assert before.count(coord+coord)==1
                off=before.index(coord)+360
                assert before[off:off+3].hex()==color
                after=after[:off]+tint+after[off+3:]
                count+=1
        assert data==after
        r['purpleLights']=count
        checks['purpleLights']+=count
    if archive=='packs.rpf':
        r['description']='Employee outfit and cap layers, '+('female' if r['resource'].endswith('@6be3010') else 'male')
    if archive=='data.rpf':
        r['description']='Staff ink page' + (' including back print' if offset==451068224 else '')
    if r['resource'] in verified:
        r['exportName']=verified[r['resource']]['name']

for key,obj in verified.items():
    model=models[key]
    slices=[]
    with (GAME/'levels.rpf').open('rb') as fp:
        for off,size,raw_size in model['streams']:
            fp.seek(off)
            stream=zlib.decompress(fp.read(size))
            assert len(stream)==raw_size
            slices.append(stream)
    assert sha(b''.join(slices))==obj['rawHash'],key
    checks['verifiedSignModels']+=1

for obj in read(GAME/'TacoBell-Booths/Ranges.json')['models']:
    key='levels.rpf@'+obj['id']
    model=models[key]
    with (GAME/'levels.rpf').open('rb') as fp:
        slices=[]
        for off,size,raw_size in model['streams']:
            fp.seek(off)
            slices.append(zlib.decompress(fp.read(size)))
    file=GAME/f"TacoBell-Booths/audit/after/raw/levels/{obj['name']}_{obj['id']}.rsc"
    assert file.read_bytes()==b''.join(slices)
    checks['verifiedBoothModels']+=1
assert checks['ranges']==53 and checks['purpleLights']==45
combined=HERE.parent/'ModelBuild/models.json'
if combined.is_file():
    manifest=read(combined)
    assert len(manifest)==len(ranges)
    observed=set()
    for item in manifest:
        k=item['archive'],item['offset'],item['length']
        assert k not in observed
        observed.add(k)
        assert (GAME/item['archive']).stat().st_size==item['archiveSize']
        for field in ['originalHash','installedHash']:
            assert item[field].lower()==ranges[k][field],(k,field)
        checks['combinedManifestMatches']+=1
out=dict(target='1.0.2.1', counts=checks, stageCounts=stage_counts, distinctResources=len(models),
         totalBytes=sum(k[2] for k in ranges), ranges=[ranges[k] for k in sorted(ranges)])
(HERE/'archive-audit.json').write_text(json.dumps(out,indent=2)+'\n',encoding='utf-8')
print({k:v for k,v in out.items() if k!='ranges'})
