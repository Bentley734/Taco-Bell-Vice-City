"""Restore only the four embedded mod resources from the verified GitHub release."""
import argparse
from hashlib import sha256
import io
import json
from pathlib import Path
import struct
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
RELEASE = 'bbfa0687601b878e740dc2cd4d57075c8ec99e8eba89b5a6d4f1624b54b3b5c8'
DATA = {
    'Artwork/TacoBell-Crew.jpeg': (19100, 2519360, '4b72086c4ac5fa72eceaaabd6c019da0617427d0cbd5abfc3c91254ac84cfe19'),
    'Artwork/Bell.png': (2538468, 19205, '8f9d8e430d6960f0c01ffa91088d9c2c447bcace2209c53a9495ae8a89f2d987'),
    'payload.zip': (2557684, 67926230, 'e9cf92bf28d7e5ee8ad22b0240a4677a2d895a763b69c2919b7132657e8c8e03'),
}
ICO = '700598b956d1fd9784c3a949472b3f779c099ce2b05ba1f2b0220368d9fea17d'
ICONS = [(16,70514136,822), (24,70514960,1331), (32,70516296,1826), (48,70518128,3166),
         (64,70521296,4654), (128,70525952,12986), (0,70538944,34667)]

def resources(exe):
    if exe.stat().st_size != 70574592:
        raise ValueError('Expected the original v2.0.0 EXE, not a ZIP or rebuilt EXE')
    blob = exe.read_bytes()
    if sha256(blob).hexdigest() != RELEASE:
        raise ValueError('Release SHA-256 mismatch')
    output = {}
    for name, (offset, size, digest) in DATA.items():
        data = blob[offset:offset+size]
        if sha256(data).hexdigest() != digest:
            raise ValueError(name)
        output[name] = data
    # The compiler stores ICO frames as separate native resources.
    header = bytearray(struct.pack('<HHH', 0, 1, len(ICONS)))
    frames = bytearray()
    for side, offset, size in ICONS:
        header.extend(struct.pack('<BBBBHHII', side, side, 0, 0, 1, 32, size, 6+16*len(ICONS)+len(frames)))
        frames.extend(blob[offset:offset+size])
    output['Artwork/Bell.ico'] = header + frames
    if sha256(output['Artwork/Bell.ico']).hexdigest() != ICO:
        raise ValueError('Icon verification failed')
    with ZipFile(io.BytesIO(output['payload.zip'])) as package:
        record = json.loads(package.read('catalog.json'))
        if len(record['models']) != 53 or sum(len(p['textures']) for p in record['pools']) != 47:
            raise ValueError('Unexpected release catalog')
        if record['models'] != json.loads((ROOT/'ModelBuild/models.json').read_bytes()):
            raise ValueError('Model source and release catalog differ')
        for model in record['models']:
            for part in [model, *model['legacy']]:
                if sha256(package.read('m/'+part['delta'])).hexdigest() != part['deltaSha256']:
                    raise ValueError('Model patch mismatch')
    return output

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('installer', type=Path)
    parser.add_argument('--check', action='store_true', help='Verify the release without writing files')
    args = parser.parse_args()
    data = resources(args.installer)
    print('Verified installer, artwork, 47 textures and 53 model regions.')
    if args.check:
        return
    for name, content in data.items():
        dest = ROOT/name
        if dest.exists() and dest.read_bytes() != content:
            raise FileExistsError('Keep or move your local work before restoring: '+str(dest))
    for name, content in data.items():
        dest = ROOT/name
        if not dest.exists():
            dest.parent.mkdir(parents=True, exist_ok=True)
            with dest.open('xb') as stream:
                stream.write(content)
    print('Resources ready. Run build.cmd from this directory.')

if __name__ == '__main__':
    main()
