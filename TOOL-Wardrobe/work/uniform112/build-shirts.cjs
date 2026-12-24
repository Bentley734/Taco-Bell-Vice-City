'use strict'
const fs=require('node:fs')
const file='../../../Threadline/tools/catalog/shirts.cjs'
let src=fs.readFileSync(file,'utf8').replace(/\r/g,'')
const regex=/if\(!\/(.+?)\.test\(v\.drawable\)\)continue/
let r=src.match(regex)
if(!r)throw Error('unknown NPC script')
src=src.replace(r[0],'if(!shirt.test(v.drawable))continue')
src=src.replace('const byID=new Map()', 'const shirt=/'+r[1]+'\nconst byID=new Map()')
const extra=String.raw`
// The player's wardrobe is a PSIN table in a separate packs.rpf entry.
// Read its typed block directory. A repeated player/NPC item hash does not
// imply a shared material record. Keep the resource ID in the edit key.
function wardrobeBlocks(first,size) {
  if(first.length<24||first.toString('ascii',0,4)!=='PSIN')return []
  const limit=first.readUInt32BE(4)
  if(limit>size||limit<24)return []
  const blocks=[]
  let pos=8
  while(pos+16<=first.length&&first.readUInt32LE(pos+8)===0xaaaaaaaa&&first.readUInt32LE(pos+12)===0xaaaaaaaa) {
    blocks.push({type:first.readUInt32LE(pos),size:first.readUInt32LE(pos+4)})
    pos+=16
  }
  const align=n=>Math.ceil(n/16)*16
  pos=align(pos)
  for(const block of blocks){block.start=pos;pos+=align(block.size)}
  if(pos!==limit)return []
  return blocks.filter(b=>b.type===0xf795e8ba&&b.size>0&&b.size%88===0)
}

const shops=path.join(index,'shops_v1.json')
let shopCount=0
if(fs.existsSync(shops)&&(!check||packs.some(e=>e.id===check[2]&&e.kind==='pso'))){
  const byHash=new Map()
  for(const v of read(shops).items){
    if(v.kind!=='clothing'||!shirt.test(v.drawable)||!presets[v.styling?.preset]?.[0]?.[0])continue
    if(!Number.isInteger(v.id_hash)||hex(v.id_hash)!==v.id)continue
    byHash.set(v.id_hash,byHash.has(v.id_hash)?null:v)
  }
  const matches=new Map()
  for(const e of packs){
    if(e.kind!=='pso'||e.id!=='packs.rpf@'+e.off.toString(16)||!e.streams?.length||e.usize>64e6||e.usize<byHash.size*88)continue
    if(check&&e.id!==check[2])continue
    let first,blocks
    try {first=page(e.streams[0]);blocks=wardrobeBlocks(first,e.usize)}catch(ex){if(check)throw ex;continue}
    if(!blocks.length)continue
    const starts=[0],pages=[first]
    for(const [, ,raw] of e.streams)starts.push(starts.at(-1)+raw)
    if(starts.at(-1)!==e.usize)continue
    let i=0
    for(const block of blocks){
      for(let pos=block.start;pos<block.start+block.size;pos+=88){
        while(pos>=starts[i+1])i++
        // The editor binds and verifies a header and its preset together.
        // Leave split headers out, even if the preset itself fits.
        if(pos+40>starts[i+1])continue
        const raw=pages[i]??=page(e.streams[i]),at=pos-starts[i]
        const v=byHash.get(raw.readUInt32LE(at))
        if(!v)continue
        const current=hex(raw.readUInt32LE(at+36))
        if(!presets[current]?.[0]?.[0])continue
        const guard=crypto.createHash('sha256').update(raw.subarray(at,at+36)).digest('hex')
        const row=['shirt','packs',e.id,v.drawable,v.id,at,...e.streams[i],at+36,4,1,1,1,0,1,29,0,guard,'ok',v.styling.preset].join('\t')
        matches.set(v.id,matches.has(v.id)?null:{row,verified:current===v.styling.preset})
      }
    }
  }
  for(const hit of matches.values()){
    if(hit&&(check||hit.verified)){rows.push(hit.row);shopCount++}
  }
  skipped+=byHash.size-shopCount
}
`
src=src.replace('fs.closeSync(fd)',extra+'fs.closeSync(fd)')
src=src.replace('shirts:rows.length,skipped,','shirts:rows.length,shopCount,skipped,')
fs.writeFileSync('shirts.cjs',src)
