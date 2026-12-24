"""Return zero-filled sparse holes to NTFS if a runtime initialized them eagerly."""
from stock_test import TEST, ROOT, SIZES, MODELS, GUARD, check_sparse, require, ct, win, io, kernel, msvcrt
import json
import os

def allocated(path):
    high=win.DWORD()
    low=kernel.GetCompressedFileSizeW(str(path),ct.byref(high))
    return (high.value<<32)|(low&0xffffffff)

def reclaim():
    require(TEST.resolve()==TEST and TEST==(ROOT/'Clean'),'Unexpected destination')
    result={}
    page=65536
    for name,size in SIZES.items():
        path=TEST/name
        require(path.resolve()==path and path.stat().st_size==size,name)
        check_sparse(path)
        ranges=[(r['offset'],r['length']) for r in MODELS if r['archive']==name]
        if name=='levels.rpf':
            ranges.append(GUARD)
        target=[]
        offset=0
        for at,n in sorted(ranges+[(size,0)]):
            start=((offset+page-1)//page)*page
            stop=(at//page)*page
            if stop>start:
                target.append((start,stop))
            offset=at+n
        if allocated(path)>32<<20:
            with path.open('r+b',buffering=0) as f:
                for start,stop in target:
                    region=(ct.c_longlong*2)(start,stop)
                    count=win.DWORD()
                    if not io(msvcrt.get_osfhandle(f.fileno()),0x980c8,region,ct.sizeof(region),None,0,ct.byref(count),None):
                        raise ct.WinError(ct.get_last_error())
                os.fsync(f.fileno())
        result[name]=allocated(path)
        print(name,size,'bytes logical,',result[name],'bytes allocated',flush=True)
    (ROOT/'sparse-allocation.json').write_text(json.dumps(result,indent=2),encoding='utf-8')

if __name__=='__main__':
    reclaim()
