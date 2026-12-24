'use strict';
// Build from SixNG exports of the four installed seating models. Read-only on levels.rpf.
const fs=require('node:fs'), assert=require('node:assert/strict'), z=require('node:zlib');
const path=require('node:path'), sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const {compress}=require('../TacoBell-Night/streams.cjs');
const tools=process.env.WAR||require("node:path").resolve(__dirname, "../TOOL-Wardrobe");
const {model,groups,box}=require(tools+'/work/tacobuilding/read.cjs');
process.chdir(__dirname);
const configs=[
  ['fc8a7b010','01a',0,'cf1749d552de4a6b',35,4968,[0,59,76,49]],
  ['fc8ac2010','01a_batchlod',0,'5b36c9b0e6fa57b8',13,384,[384]],
  ['fc8ac5010','02a',1,'947ce7f58c216339',256,2596,[0,10,22,11]],
  ['fc8af4010','02a_batchlod',0,'5b36c9b0e6fa57b8',13,144,[144]]
];
// The photo's right backrest reads #59435a under warm lighting. Bias toward
// the cooler lobby purple (#69467a) so it stays plum under warm game lights.
const target=[96,68,108];
const from=fs.openSync('../levels.rpf','r');
const plan={archive:'levels.rpf',size:fs.fstatSync(from).size,plum:Buffer.from(target).toString('hex'),models:[],entries:[]};
const outputs=new Map();
for(const [id,suffix,si,key,width,expected,repairs] of configs){
  const far=suffix.endsWith('batchlod'), name='mint_seating_tacobomb_'+suffix;
  const stem=name+'_'+id,dir='audit/before/models/levels/'+stem;
  const {j,d,geo}=model(dir+'/model.glb');
  const src=fs.readFileSync('audit/before/raw/levels/'+stem+'.rsc'),dst=Buffer.from(src);
  const sys=fs.readFileSync(dir+'/sys.bin'),base=sys.length;
  assert(src.subarray(0,base).equals(sys));
  assert.equal(j.source.id,'levels.rpf@'+id);
  const [t]=d.embedded_textures;
  assert.equal(d.embedded_textures.length,1);
  assert.deepEqual([t.width,t.height,t.mips,t.dxgi_format,t.swizzle],[width,1,1,29,'verified']);
  assert.equal(src.readUInt32LE(t.struct_off+24),0x60000000+t.data_off);
  const ptr=src.readUInt32LE(t.struct_off+48)-0x50000000;
  assert(ptr>=0 && ptr+16<=sys.length);
  assert.equal(src.readBigUInt64LE(ptr+8).toString(16),key);
  const palette=base+t.data_off,mat=j.materials[si],primary=geo(si);
  assert(mat.tint_weight.full_palette);
  for (const [param,hash] of [['tintpalettetex',key],['diffusetex',far?'d245a912b16fd4bd':'39b03d8e1cc19c91']])
    assert(mat.textures.some(x=>x.param_name===param&&x.hash64===hash));
  const colored=c=>!far||c[2]===1;
  const cushions=new Set();
  // Confirm each selected component is a squab or backrest, including
  // the two distant meshes where tables/frames share a single shader.
  let pads=0,backs=0,dividers=0;
  for(const group of groups(primary)){
    if(!group.some(i=>colored(primary.col[i])))continue;
    assert(group.every(i=>colored(primary.col[i])));
    const [[x0,x1],[y0,y1],[z0,z1]]=box(group.map(k=>primary.verts[k]));
    assert(y1-y0>1.1 && y1-y0<1.45);
    if(z0>.3 && z1<.46 && x1-x0>.46 && x1-x0<.56)pads++;
    else if(z0>.49 && z1<.99 && x1-x0<.1 && z1-z0>.20)backs++;
    else if(id==='fc8ac2010' && group.length===20 && z0>.3 && z0<.32 && z1>.99 && x1-x0<.15){
      // The two rigid center dividers share the old beige entry in this LOD.
      dividers++; continue;
    }
    else throw new Error('Unexpected furniture component in '+id);
    for(const k of group)cushions.add(k);
  }
  assert.deepEqual([pads,backs],suffix.startsWith('01')?[6,12]:[2,4]);
  assert.equal(dividers,id==='fc8ac2010'?2:0);
  assert.equal(cushions.size,expected);
  const high=Array.from(cushions,k=>primary.col[k][2]);
  const slots=[...new Set(high)].sort((a,b)=>a-b);
  assert.equal(slots.length,far?1:width===35?24:246);
  if(far){
    assert.deepEqual(slots,[1]);
    assert(!primary.col.some(c=>c[2]===5));
    assert.equal(src.toString('hex',palette+20,palette+24),'ffbbffff');
  }
  const lum=k=>.2126*src[palette+k*4]+.7152*src[palette+k*4+1]+.0722*src[palette+k*4+2];
  const mean=high.reduce((sum,k)=>sum+lum(k),0)/high.length;
  const middle=slots.reduce((a,b)=>Math.abs(lum(a)-mean)<Math.abs(lum(b)-mean)?a:b);
  const edits=[];
  for(const k of slots){
    const slot=far?5:k,at=palette+4*slot,old=palette+4*k;
    assert(slot<width && src[old]>src[old+1] && src[old+1]>src[old+2] && src[at+3]===255);
    // Correct for the neutral diffuse's average value. Preserve local
    // lightness variation, alpha, material, texture coordinates and normals.
    const value=lum(k)/mean*(far?1:255/236);
    for(let c=0;c<3;c++)dst[at+c]=Math.round(target[c]*value);
    edits.push({start:at,size:3,slot});
  }
  const detail=[];
  for(const m of j.meshes){
    const vb=d.buffers[d.geometries[m.geometry].vertex_buffer],blob=vb.mesh_blob;
    const col=blob.sections.find(([n])=>n===1);
    assert(col && col[2]===38 && col[1]+4*m.vertex_count<=vb.bytes);
    const head=base+vb.gfx_off;
    assert.equal((src.readUInt32LE(head+4)>>>8)*2,col[1]);
    const offset=head+col[1];
    let changed=0,count=0;
    for(let n=0;n<m.vertex_count;n++){
      const at=offset+4*n+2,slot=src[at];
      if(m.shader_index!==si){
        assert(!slots.includes(slot),'Tint used outside cushion mesh');
        continue;
      }
      if(!m.lod)assert.equal(primary.col[n][2],slot);
      if(far&&!cushions.has(n))continue;
      count++;
      if(far){
        assert.equal(slot,1);
        dst[at]=5;
        edits.push({start:at,size:1,lod:m.lod,vertex:n});
        changed++;
      }else if(!slots.includes(slot)){
        // Decimation occasionally picked an adjacent material's tint. Change
        // this vertex's index only, leaving the other material untouched.
        assert(!far && m.lod>0);
        dst[at]=middle;
        edits.push({start:at,size:1,lod:m.lod,vertex:n});
        changed++;
      }
    }
    if(m.shader_index===si){
      assert(m.tint_applied && count>0);
      detail.push({lod:m.lod,count,changed});
    }
  }
  assert.deepEqual(detail.map(d=>d.changed),repairs);
  plan.models.push({id,name,pads,backs,palette,key,slots:slots.length,detail,original:sha(src),modified:sha(dst)});
  let pos=0,n=0;
  for(const [idx,stream] of j.source.streams.entries()){
    const [offset,length,u]=stream,old=Buffer.alloc(length),a=src.subarray(pos,pos+u),b=dst.subarray(pos,pos+u);
    assert.equal(fs.readSync(from,old,0,length,offset),length);
    assert(z.inflateSync(old,{maxOutputLength:u}).equals(a));
    if(!a.equals(b)){
      const spans=edits.filter(e=>e.start>=pos&&e.start<pos+u).sort((a,b)=>a.start-b.start).map(({start,size,...label})=>{
        const at=start-pos;
        assert(at+size<=u);
        return {at,size,...label,before:a.toString('hex',at,at+size),after:b.toString('hex',at,at+size)};
      });
      n+=spans.length;
      const packed=compress(b,stream),check=z.inflateSync(packed,{info:true,maxOutputLength:u});
      assert(check.buffer.equals(b)&&check.engine.bytesWritten===length&&packed.length===length);
      const file=id+'-'+idx+'.z';
      plan.entries.push({id,file,offset,length,originalHash:sha(old),installedHash:sha(packed),spans});
      outputs.set(file,packed);
    }
    pos+=u;
  }
  assert.equal(n,edits.length);
  assert.equal(pos,src.length);
  console.log(name,pads,'pads',backs,'backs',slots.length,'shades',n-slots.length,'LOD corrections');
}
fs.closeSync(from);
assert(!fs.existsSync('Original'),'Existing installation detected');
const sign='../TacoBell-Night/',json=JSON.stringify(plan,null,2);
const installer=fs.readFileSync(sign+'Sign.ps1','utf8').replace(sha(fs.readFileSync(sign+'Ranges.json')),sha(json)).replace('the Taco Bell night lighting','plum booth upholstery');
assert(installer.includes(sha(json)) && installer.includes('plum booth upholstery'));
fs.mkdirSync('Model',{recursive:true});
for(const [file,payload] of outputs)fs.writeFileSync(path.join('Model',file),payload);
fs.writeFileSync('Ranges.json',json);
fs.writeFileSync('Booths.ps1',installer);
for(const action of ['Install','Restore'])fs.writeFileSync(action+'.cmd',fs.readFileSync(sign+action+'.cmd','utf8').replace('Sign.ps1','Booths.ps1'));
