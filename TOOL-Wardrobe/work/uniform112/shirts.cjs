'use strict'
// Match the separate clothing material reference, never the global palette.
// Only index a resolved variation with one unique item/preset pair in its own RPF resource.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib'),crypto=require('node:crypto')
const [game,work,output,subset]=process.argv.slice(2)
const index=path.join(work,'Models','cache','index')
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'))
const presets=read(path.join(index,'material_presets.json')).presets
const packs=read(path.join(index,'packs.json')).entries
const check=output==='--check'?fs.readFileSync(subset,'utf8').trim().split('\t'):null
const shirt=/^(?:t?shirt|tanktop|basetops|hoodie|sweatshirt|jersey|blouse|sweater)/
const byID=new Map()
const variations=path.join(work,'lookup','variations')
for(const f of fs.readdirSync(variations).filter(f=>f.endsWith('.json')).sort()){
  for(const v of read(path.join(variations,f)).items){
    if(check&&v.resource!==check[2])continue
    if(!shirt.test(v.drawable))continue
    if(!/^[a-f\d]{8}$/.test(v.item)||!presets[v.preset]?.[0]?.[0])continue
    if(!byID.has(v.resource))byID.set(v.resource,new Map())
    byID.get(v.resource).set(v.item,v)
  }
}
const fd=fs.openSync(path.join(game,'packs.rpf'),'r')
let rows=[],skipped=0
const hex=n=>n.toString(16).padStart(8,'0')
function page([pos,n,u]){
  if(!(n>0&&n<=64e6&&u>0&&u<=64e6&&Number.isSafeInteger(pos)&&pos>0))throw Error('Invalid clothing page')
  const b=Buffer.alloc(n)
  if(fs.readSync(fd,b,0,n,pos)!==n)throw Error('Short clothing page')
  const {buffer,engine}=z.inflateSync(b,{info:true,maxOutputLength:u})
  if(buffer.length!==u||engine.bytesWritten!==n)throw Error('Clothing stream changed size')
  return buffer
}
for(const e of packs){
  const items=byID.get(e.id)
  if(!items||e.sub!=='7a'||e.id!=='packs.rpf@'+e.off.toString(16))continue
  let pages
  try{pages=e.streams.map(page)}catch(ex){if(check)throw ex;skipped+=items.size;continue}
  for(const v of items.values()){
    const id=Buffer.alloc(4);id.writeUInt32LE(parseInt(v.item,16))
    const found=[]
    for(const [i,raw] of pages.entries()){
      for(let at=raw.indexOf(id);at>=0;at=raw.indexOf(id,at+4)){
        if(at%4||at+40>raw.length)continue
        const current=hex(raw.readUInt32LE(at+36))
        if(!presets[current]?.[0]?.[0])continue
        // Bind the item header to this location while allowing later preset changes.
        const guard=crypto.createHash('sha256').update(raw.subarray(at,at+36)).digest('hex')
        const tuple=e.streams[i]
        const row=['shirt','packs',e.id,v.drawable,v.item,at,...tuple,at+36,4,1,1,1,0,1,29,0,guard,'ok',v.preset].join('\t')
        found.push({row,current})
      }
    }
    if(found.length===1&&(check||found[0].current===v.preset))rows.push(found[0].row)
    else skipped++
  }
}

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
fs.closeSync(fd)
if(check){
  if(!rows.includes(check.join('\t')))throw Error('The shirt no longer matches its resource. Recheck the clothing index.')
}else{
  const colors=Object.entries(presets).filter(([id,p])=>/^[a-f\d]{8}$/.test(id)&&/^[a-f\d]{8}$/.test(p[0]?.[0])).map(([id,p])=>[id,...p.map(s=>s?.[0]?.slice(0,6)||'-')].join('\t'))
  fs.writeFileSync(output+'.colors',colors.join('\n')+'\n')
  fs.writeFileSync(output,rows.join('\n')+'\n')
  console.log({shirts:rows.length,shopCount,skipped,presets:colors.length})
}
