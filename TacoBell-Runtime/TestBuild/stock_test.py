"""Local offline test folder for the Taco Bell package. Never writes to the real installation."""
import argparse
import ctypes as ct
import ctypes.wintypes as win
import hashlib
import json
import msvcrt
import os
from pathlib import Path
import shutil
import struct
import time
import zipfile
import zlib

ROOT=Path(__file__).resolve().parent
TEST=ROOT/'Clean'
BUILD=ROOT.parent/'ModelBuild'
SOURCE=ROOT.parent.parent
BACKUP=SOURCE.parent/(SOURCE.name+'.zip')
PROOF=ROOT/'stock-proofs.json'
SLOTS=SOURCE / 'TOOL-Wardrobe/TacoBellWindows/slots.json'
MODELS=json.loads((BUILD/'models.json').read_bytes())
SIZES={'levels.rpf':76155065056,'packs.rpf':4798213264,'data.rpf':481544304}
GUARD=(67793276944,1016)
BLOCK=8<<20
kernel=ct.WinDLL("kernel32",use_last_error=True)
io=kernel.DeviceIoControl
io.argtypes=[win.HANDLE,win.DWORD,win.LPVOID,win.DWORD,win.LPVOID,win.DWORD,ct.POINTER(win.DWORD),win.LPVOID]
io.restype=win.BOOL
end_file=kernel.SetEndOfFile
end_file.argtypes=[win.HANDLE]
end_file.restype=win.BOOL

def require(b,msg):
    if not b:
        raise ValueError(msg)

def read_at(f,off,n):
    f.seek(off)
    data=f.read(n)
    require(len(data)==n,f'Short read {off} + {n}')
    return data

def logical_member(f,info):
    require(info.compress_type==zipfile.ZIP_STORED and info.file_size==info.compress_size,info.filename)
    header=read_at(f,info.header_offset,30)
    require(header[:4]==b'PK\x03\x04',info.filename)
    a,b=struct.unpack_from('<HH',header,26)
    require(read_at(f,info.header_offset+30,a)==info.filename.encode(),info.filename)
    return info.header_offset+30+a+b

def sha(data):
    return hashlib.sha256(data).hexdigest()

def file_fingerprint(f,size,output=None):
    digest=hashlib.sha256()
    remain=size
    crc=0
    while remain:
        chunk=f.read(min(BLOCK,remain))
        require(len(chunk)>0,'Unexpected end of pool')
        if output:
            require(output.write(chunk)==len(chunk),'Short write')
        digest.update(chunk)
        crc=zlib.crc32(chunk,crc)
        remain-=len(chunk)
    return dict(size=size,sha256=digest.hexdigest(),crc32=f'{crc:08x}')

def check_sparse(p):
    flags=p.stat().st_file_attributes
    require(flags & 0x200 and not flags & 0x400,f'Not a plain NTFS sparse file: {p}')

def installed_pools(proof,fast):
    """Check the changed TTDB bytes directly, then hash a virtual unpatched stream.
    The copy in Clean is only opened for reading. The original table and compressed
    slot bytes come from the ZIP, unrelated ranges all come from the test folder.
    """
    specs=json.loads((ROOT.parent/'catalog.json').read_bytes())['pools']
    require(len(specs)==19 and set(proof['pools'])=={p['path'] for p in specs},'Unexpected catalog')
    report={}
    texture_count=chunk_count=0
    with zipfile.ZipFile(BACKUP) as z,BACKUP.open('rb',buffering=0) as original:
        for pool in specs:
            rel=pool['path']
            out=(TEST/rel).resolve()
            require(out.is_relative_to(TEST),rel)
            base=logical_member(original,z.getinfo(SOURCE.name+'/'+rel))
            proof_row=proof['pools'][rel]
            count=pool['rows']
            original_table=read_at(original,base,16+8*count)
            words=struct.unpack_from('<%dQ'%count,original_table,16)
            pos=[(w&0x3ffffff)*256 for w in words]
            require(pos[-1]==proof_row['size'] and pos[0]>=len(original_table),rel)
            record=pos[0]+16
            chunks={piece['id']:piece for texture in pool['textures'] for piece in texture['chunks']}
            shift=0
            offsets=[]
            corrections=[(0,0,len(original_table),original_table)]
            with out.open('rb',buffering=0) as fp:
                table=read_at(fp,0,len(original_table))
                require(table[:16]==original_table[:16],rel)
                for i,row in enumerate(struct.unpack_from('<%dQ'%count,table,16)):
                    at=(row&0x3ffffff)*256
                    offsets.append(at)
                    require(at==pos[i]+shift and ((row^words[i])>>26)&0x3ffffff==0,f'Chunk offset/codec {rel} {i}')
                    if i in chunks:
                        c=chunks[i]
                        require(pos[i+1]-pos[i]==c['srcLen'] and (row>>52)==c['dstPad'] and words[i]>>52==c['srcPad'],rel)
                        shift+=c['dstLen']-c['srcLen']
                    else:
                        require(row>>52==words[i]>>52,rel)
                require(out.stat().st_size==offsets[-1],rel)
                for tex in pool['textures']:
                    rec=record+tex['slot']*16
                    before,after=bytes.fromhex(tex['before']),bytes.fromhex(tex['after'])
                    require(read_at(original,base+rec,16)==before and read_at(fp,rec,16)==after,rel)
                    corrections.append((rec,rec,16,before))
                    texname=Path(rel).name+'-'+str(tex['slot'])+'.slot'
                    sheet=SLOTS.parent/texname
                    if texname=='decorations_2_3.ttpf-631.slot':
                        sheet=SOURCE/'TacoBell-BackPrint/Original.slot'
                    decoded=bytearray()
                    for c in tex['chunks']:
                        i=c['id']
                        body=read_at(fp,offsets[i],c['dstLen'])
                        stock=read_at(original,base+pos[i],c['srcLen'])
                        require(sha(body)==c['installedHash'] and sha(stock)==c['originalHash'],f'{rel} {i}')
                        raw=zlib.decompress(body[:len(body)-c['dstPad']])
                        require(len(raw)==c['rawLen'],rel)
                        decoded.extend(raw)
                        corrections.append((pos[i],offsets[i],len(body),stock))
                        chunk_count+=1
                    require(decoded==sheet.read_bytes()[40:],texname)
                    texture_count+=1
                row_report={'installedSize':offsets[-1],'textures':len(pool['textures']),'chunks':len(chunks)}
                if not fast:
                    orig_cursor=output_cursor=0
                    digest=hashlib.sha256()
                    crc=0
                    for old,new,size,replacement in sorted(corrections)+[(pos[-1],offsets[-1],0,b'')]:
                        require(old-orig_cursor==new-output_cursor>=0,rel)
                        while output_cursor<new:
                            slab=read_at(fp,output_cursor,min(new-output_cursor,BLOCK))
                            digest.update(slab)
                            crc=zlib.crc32(slab,crc)
                            output_cursor+=len(slab)
                        digest.update(replacement)
                        crc=zlib.crc32(replacement,crc)
                        orig_cursor=old+len(replacement)
                        output_cursor=new+size
                    require(digest.hexdigest()==proof_row['sha256'] and f'{crc:08x}'==proof_row['crc32'],f'Unrelated bytes in {rel}')
                    row_report.update(virtualStockSha256=digest.hexdigest(),virtualStockCRC32=f'{crc:08x}')
                report[rel]=row_report
    require((texture_count,chunk_count)==(47,167),'Coverage error')
    print('PASS: 47 decoded Taco Bell sheets and 167 installed chunks across 19 TTDB files',flush=True)
    if not fast:print('PASS: virtual stock SHA256 and CRC32 verified all unrelated TTDB bytes',flush=True)
    return report

def prepare():
    require(TEST.resolve()==TEST and not TEST.exists(),'Test folder is not new')
    require(not PROOF.exists(),'Retain previous verification data')
    require(len(MODELS)==53,'Unexpected model manifest')
    rels=sorted({row['path'] for row in json.loads(SLOTS.read_bytes())})
    require(len(rels)==19 and all(rel.startswith('data/ttdb/') and rel.endswith('.ttpf') and (TEST/rel).resolve().is_relative_to(TEST) for rel in rels),'Bad texture set')
    results=dict(pools={},archives=SIZES,models=53,guard=dict(offset=GUARD[0],length=GUARD[1]))
    with zipfile.ZipFile(BACKUP,'r') as z, BACKUP.open('rb',buffering=0) as src:
        entries={rel:z.getinfo(SOURCE.name+'/'+rel) for rel in rels}
        total=sum(entry.file_size for entry in entries.values())
        require(total==24055301120 and shutil.disk_usage(ROOT).free>total+2**31,'Unexpected source size or insufficient space')
        TEST.mkdir()
        for name,size in SIZES.items():
            info=z.getinfo(SOURCE.name+'/'+name)
            require(info.file_size==size,name)
            base=logical_member(src,info)
            dest=TEST/name
            with dest.open('xb',buffering=0) as out:
                count=win.DWORD()
                if not io(msvcrt.get_osfhandle(out.fileno()),0x900c4,None,0,None,0,ct.byref(count),None):
                    raise ct.WinError(ct.get_last_error())
                check_sparse(dest)
                out.seek(size)
                if not end_file(msvcrt.get_osfhandle(out.fileno())):
                    raise ct.WinError(ct.get_last_error())
                rows=[r for r in MODELS if r['archive']==name]
                for r in rows:
                    off,n=r['offset'],r['length']
                    require(0<off<off+n<=size,name)
                    data=(BUILD/'fixtures'/f'{name}.{off}.bin').read_bytes()
                    require(len(data)==n and sha(data)==r['originalHash'] and data==read_at(src,base+off,n),f'Fixture mismatch {name} {off}')
                    out.seek(off)
                    require(out.write(data)==n,name)
                if name=='levels.rpf':
                    off,n=GUARD
                    guard=read_at(src,base+off,n)
                    require(len(zlib.decompress(guard))==2832,'Wrong fountain system stream')
                    out.seek(off)
                    require(out.write(guard)==n,'Guard')
                    results['guard']['sha256']=sha(guard)
                os.fsync(out.fileno())
            check_sparse(dest)
            print('Sparse',name,size,'with',len(rows),'verified ranges',flush=True)
        for i,(rel,entry) in enumerate(entries.items(),1):
            src.seek(logical_member(src,entry))
            outpath=TEST/rel
            outpath.parent.mkdir(parents=True,exist_ok=True)
            with outpath.open('xb',buffering=0) as out:
                stamp=file_fingerprint(src,entry.file_size,out)
                os.fsync(out.fileno())
            require(stamp['crc32']==f'{entry.CRC:08x}' and outpath.stat().st_size==entry.file_size,rel)
            results['pools'][rel]=stamp
            print(f"{i}/19 {rel} CRC {stamp['crc32']} SHA256 {stamp['sha256']}",flush=True)
    with PROOF.open('x',encoding='utf-8') as fp:
        json.dump(results,fp,indent=2)
    print('Source CRC32 and SHA-256 values recorded.',flush=True)

def verify(installed,models_only,fast):
    require(TEST.resolve()==TEST and TEST.is_dir(),'Missing fixture')
    proof=json.loads(PROOF.read_bytes())
    require(len(proof['pools'])==19 and len(MODELS)==53 and proof['archives']==SIZES,'Invalid inventory')
    want='installedHash' if installed else 'originalHash'
    evidence={'mode':want,'ranges':0,'pools':{},'guardOK':False}
    for name,size in SIZES.items():
        fpath=TEST/name
        check_sparse(fpath)
        require(fpath.stat().st_size==size,name)
        with fpath.open('rb') as fp:
            for r in MODELS:
                if r['archive']!=name: continue
                data=read_at(fp,r['offset'],r['length'])
                require(sha(data)==r[want],f"{want} mismatch {name} {r['offset']}")
                evidence['ranges']+=1
            if name=='levels.rpf':
                require(sha(read_at(fp,*GUARD))==proof['guard']['sha256'],'Fountain guard changed')
                evidence['guardOK']=True
    require(evidence['guardOK'] and evidence['ranges']==53,'Missing model data')
    print(f"PASS: {want} on 53 regions and the unchanged fountain guard",flush=True)
    if installed and not models_only:
        evidence['pools']=installed_pools(proof,fast)
    elif not models_only:
        for rel,expected in proof['pools'].items():
            p=(TEST/rel).resolve()
            require(p.is_relative_to(TEST) and p.stat().st_size==expected['size'],rel)
            with p.open('rb',buffering=0) as fp:
                stamp=file_fingerprint(fp,expected['size'])
            require(stamp==expected,'Pool hash mismatch '+rel)
            evidence['pools'][rel]=stamp
        print('PASS: 19 TTDB files, full ZIP CRC32 and SHA-256 matches',flush=True)
    report=ROOT/f"check-{want}-{time.time_ns()}.json"
    report.write_text(json.dumps(evidence,indent=2)+'\n',encoding='utf-8')
    print(report,flush=True)

if __name__=='__main__':
    args=argparse.ArgumentParser()
    mode=args.add_mutually_exclusive_group()
    mode.add_argument('--prepare',action='store_true')
    mode.add_argument('--installed',action='store_true',help='Check final model hashes in place of the originals')
    args.add_argument('--models-only',action='store_true',help='Skip the 19 full texture fingerprints')
    args.add_argument('--fast',action='store_true',help='With --installed, validate all edited entries but skip the virtual stock hash')
    opt=args.parse_args()
    if opt.prepare: prepare()
    verify(opt.installed,opt.models_only,opt.fast)
