"""Bundle the local mod's encoded textures and archived, verified model differences."""
import collections, hashlib, json, struct, zipfile, zlib
from pathlib import Path

here=Path(__file__).resolve().parent
game=here.parent
tool=game / 'TOOL-Wardrobe'
stock_file=game.with_suffix(game.suffix+'.zip')
versions=['TacoBellStandalone','TacoBellPurple','TacoBellStaff','TacoBellLayers','TacoBellBlack','TacoBellWindows']
release=tool/versions[-1]
def sha(b):return hashlib.sha256(b).hexdigest()
def check(x,why):
    if not x:raise ValueError(str(why))
def get(f,pos,n):
    f.seek(pos); b=f.read(n);check(len(b)==n,pos);return b
def open_orig(z,f,p):
    info=z.getinfo(game.name+'/'+p)
    check(info.compress_type==0 and info.compress_size==info.file_size,p)
    pos=info.header_offset
    h=get(f,pos,30);check(h[:4]==b'PK\x03\x04',p)
    n,m=struct.unpack_from('<HH',h,26)
    check(get(f,pos+30,n).decode()==info.filename,p)
    return pos+30+n+m,info.file_size
def table(f,off,size):
    magic,n,v=struct.unpack('<4sIQ',get(f,off,16))
    check(magic==b'RDS5' and 0<n<4000000,n)
    t=struct.unpack('<%dQ'%n,get(f,off+16,8*n))
    phys=[(w&0x3ffffff)*256 for w in t]
    va=[((w>>30)&0x3fffff)*4096 for w in t]
    check(phys[-1]==size and va[-1]==(v&0xffffffffffffff),size)
    pos=(16+n*8+255)//256*256
    magic,version,count,nb=struct.unpack('<4sIII',get(f,off+pos,16))
    check(magic==b'ETPF' and version==634 and pos==phys[0],magic)
    return t,phys,va,get(f,off+pos+16,count*16),get(f,off+pos+16+count*16,count*8)
def read_chunk(f,base,t,k):
    rows,phys,va,_,_=t
    check((rows[k]>>26)&15==8,k)
    pad=rows[k]>>52
    data=get(f,base+phys[k],phys[k+1]-phys[k])
    d=zlib.decompressobj();raw=d.decompress(data[:len(data)-pad])
    check(d.eof and not d.unused_data and len(raw)==va[k+1]-va[k],k)
    return data,pad,raw
def delta(a,b):
    n=max(len(a),len(b))
    return (int.from_bytes(a,'little')^int.from_bytes(b,'little')).to_bytes(n,'little')
def main():
    selected=collections.defaultdict(list)
    known=collections.defaultdict(dict)
    for v in versions:
        for r in json.loads((tool/v/'slots.json').read_bytes()):
            p=tool/v/r['file'];b=p.read_bytes()
            check(sha(b)==r['sha'].lower(),p)
            known[r['file']][sha(b)]=p
            if v==versions[-1]:selected[r['path']].append(r)
    check(len(selected)==19,'pool count')
    result=[];count=0;spans=0;extra=0
    with zipfile.ZipFile(stock_file) as z,stock_file.open('rb') as original,zipfile.ZipFile(here/'payload.zip','w',zipfile.ZIP_DEFLATED,compresslevel=5) as pkg:
        for rel,slots in sorted(selected.items()):
            start,size=open_orig(z,original,rel)
            orig=table(original,start,size)
            p=game/rel
            with p.open('rb') as f:
                now=table(f,0,p.stat().st_size)
                check(now[2]==orig[2] and now[4]==orig[4],p)
                pool=dict(path=rel,rows=len(orig[0]),count=len(orig[4])//8,keys=sha(orig[4]),textures=[])
                result.append(pool)
                occupied=set()
                for r in slots:
                    name=r['file'];ix=int(r['id'])
                    sheet=(release/name).read_bytes()
                    if name=='decorations_2_3.ttpf-631.slot':
                        sheet=(game/'TacoBell-BackPrint'/'Original.slot').read_bytes()
                        check(sha(sheet)=='aaf6e5a160ef55d0a2c276ebceee5d671321f42a85fefe73f0956a65cbec8eb8',name)
                    sig,ix2,key,va,n=struct.unpack('<8sQQQQ',sheet[:40])
                    check(sig==b'VLSHEET1' and ix==ix2 and len(orig[3])==n and key==struct.unpack_from('<Q',orig[4],8*ix)[0],name)
                    a,b=[t[3][16*ix:16*ix+16] for t in (orig,now)]
                    check(a==b or (a[4]^b[4]==8 and a[:4]+a[5:]==b[:4]+b[5:] and 'decorations' in name),name)
                    check((struct.unpack_from('<I',a,8)[0]&0x1fffff)*4096==va,name)
                    candidates=[p.read_bytes()[40:] for p in known[name].values()]
                    parts=[];pool['textures'].append(dict(slot=ix,before=a.hex(),after=b.hex(),chunks=parts))
                    k=orig[2].index(va); cursor=0
                    while cursor<len(sheet)-40:
                        check(k not in occupied,k);occupied.add(k)
                        src,pad,raw=read_chunk(original,start,orig,k)
                        dst,newpad,newraw=read_chunk(f,0,now,k)
                        check(len(src)%4096==len(dst)%4096 and newraw==sheet[40+cursor:40+cursor+len(raw)],name)
                        old=sorted({sha(art[cursor:cursor+len(raw)]) for art in candidates} | {sha(newraw),sha(raw)})
                        key='t/%03d'%spans
                        diff=delta(src,dst)
                        check(delta(diff,src)[:len(dst)]==dst and delta(diff,dst)[:len(src)]==src,k)
                        pkg.writestr(key,diff)
                        # Alternative compression and known older artwork may need
                        # the release's exact packed stream to normalize the slot.
                        pkg.writestr(key+'.new',dst)
                        parts.append(dict(id=k,pos=orig[2][k],rawLen=len(raw),srcLen=len(src),dstLen=len(dst),
                            srcPad=pad,dstPad=newpad,originalHash=sha(src),installedHash=sha(dst),
                            delta=key,rawHashes=old))
                        k+=1;spans+=1;cursor+=len(raw)
                    check(cursor==len(sheet)-40,name);count+=1
                    if a!=b:extra+=1
        check((count,spans,extra)==(47,167,3),(count,spans,extra))
        models=json.loads((here/'ModelBuild/models.json').read_text())
        check(len(models)==53,len(models))
        for region in models:
            for item in [region,*region['legacy']]:
                blob=(here/'ModelBuild/patches'/item['delta']).read_bytes()
                check(sha(blob)==item['deltaSha256'] and len(blob)==region['length'],item)
                pkg.writestr('m/'+item['delta'],blob)
        meta=json.dumps(dict(pools=result,models=models),separators=(',',':'))
        pkg.writestr('catalog.json',meta)
        (here/'catalog.json').write_text(meta)
    bundle=(here/'payload.zip').read_bytes()
    (here/'Digest.cs').write_text('static class Release { public const string Digest = "'+sha(bundle)+'"; }\n')
    print(f'Verified {count} textures, {spans} independent chunks, {extra} sRGB changes, {len(models)} archive regions, {len(bundle):,} bytes')
if __name__=='__main__':main()
