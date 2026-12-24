'use strict';
// Compare all decoded LODs from independent pre- and post-install extractions.
const fs=require('node:fs'),assert=require('node:assert/strict');
const plan=require('./Ranges.json');
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
process.chdir(__dirname);
function readMesh(file){
  const b=fs.readFileSync(file),len=b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,20+len));
  const attr=i=>{
    const a=g.accessors[i],v=g.bufferViews[a.bufferView],p=28+len+(v.byteOffset||0)+(a.byteOffset||0);
    const bytes={5126:4,5125:4,5123:2,5121:1}[a.componentType]*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]);
    assert(bytes>0 && (!v.byteStride || v.byteStride===bytes) && bytes*a.count<=v.byteLength);
    return b.subarray(p,p+bytes*a.count);
  };
  return g.meshes.map(m=>{
    const p=m.primitives[0],a={name:m.name,indices:attr(p.indices)};
    for(const [k,i] of Object.entries(p.attributes))a[k]=attr(i);
    return a;
  });
}
const summary=[];
for(const rec of plan.models){
  const stem=rec.name+'_'+rec.id,far=rec.name.endsWith('batchlod');
  const src=fs.readFileSync('audit/before/raw/levels/'+stem+'.rsc');
  const dst=fs.readFileSync('audit/after/raw/levels/'+stem+'.rsc');
  assert.equal(hash(src),rec.original);
  assert.equal(hash(dst),rec.modified);
  const dir='models/levels/'+stem+'/';
  const info=require('./audit/before/'+dir+'model.json');
  const seat=new Set(info.meshes.filter(m=>info.materials[m.shader_index].textures.some(t=>
    t.param_name==='diffusetex'&&t.hash64===(far?'d245a912b16fd4bd':'39b03d8e1cc19c91'))).map(m=>m.name));
  for(const {lod,count,changed} of rec.detail){
    const glb=dir+(lod?'model_lod'+lod:'model')+'.glb',a=readMesh('audit/before/'+glb),b=readMesh('audit/after/'+glb);
    assert.equal(a.length,b.length);
    let padded=0,reindexed=0,same=0;
    for(const [i,m] of a.entries()){
      const n=b[i];
      if(!seat.has(m.name)){assert.deepEqual(m,n);same+=m.POSITION.length/12;continue}
      const {_COLOR0:old,COLOR_0:before,...restA}=m;
      const {_COLOR0:now,COLOR_0:after,...restB}=n;
      assert.deepEqual(restA,restB);
      assert.equal(old.length,now.length);
      assert.equal(after.length,now.length);
      for(let k=0;k<old.length;k+=4){
        const z=m.POSITION.readFloatLE(k*3+4);
        if(far&&(old[k+2]!==1||z>.985||z<.312)){
          assert(old.subarray(k,k+4).equals(now.subarray(k,k+4)));
          assert(before.subarray(k,k+4).equals(after.subarray(k,k+4)));
          same++;continue;
        }
        assert(old[k]===now[k]&&old[k+1]===now[k+1]&&old[k+3]===now[k+3]);
        assert(after[k+2]>after[k]&&after[k]>after[k+1]&&after[k+3]===255,'Expected plum '+rec.name+' '+lod+' '+k);
        if(old[k+2]!==now[k+2])reindexed++;
        padded++;
      }
    }
    assert.equal(padded,count);
    assert.equal(changed,reindexed);
    summary.push({name:rec.name,lod,padded,reindexed,otherVerticesPreserved:same});
  }
}
console.table(summary);
fs.writeFileSync('Verified.json',JSON.stringify(summary,null,2));
