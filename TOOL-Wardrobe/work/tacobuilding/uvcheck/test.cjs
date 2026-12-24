const fs=require('fs'),path=require('path'),{model,groups,box,show}=require('../read.cjs'),{files}=require('../trim/palettes.cjs'),{diff,keys}=require('./far.json')
const models={}
const asset=id=>models[id]??=model(path.join(fs.globSync(path.resolve(__dirname,'extract/models/levels/*'+id))[0]||files(id).dir,'model.glb'))
const region=(ar)=>box(ar).map(([a,b])=>[a,b].map(x=>+x.toFixed(2)).join('..')).join(' ')
const uvbounds=(ar)=>region(ar.map(([x,y])=>[x,y,0])).replace(' 0..0','')
const configs={16225:['49f457010','fh_shl_05_c_slod','49c51c010',[14,15]],12626:['6be8e8010','nb_lel_01_str1_slod','6bb8cd010',[82,83]],373:['5b28f7010','tw5_11_structures_slod1','5b2305010',[37,38]]}
function binding(id,i){let {d,j}=asset(id),m=j.meshes[i],name=d.members[d.models[m.model].member],hash=diff[id][name][m.shader_index],t=keys[hash]||[]
return {name,hash,t}} 
function relevant(id,key){let {j}=asset(id);return j.meshes.map((m,i)=>i).filter(i=>binding(id,i).t[1]==key)}
let a=asset('4f56ae010').geo(27)
let xy=a.verts.map(([x,y,z])=>[-(x+69.4)*.966+(y+68.99)*.26,z-2.67])
let w=140,h=48,rows=[]
for(let y=h;y-->0;){let s='';for(let x=0;x<w;x++){let hit=false;for(let t of a.tris){let [[ax,ay],[bx,by],[cx,cy]]=t.map(i=>xy[i]),det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(det)<1e-9)continue;let x0=x/w*1.66,y0=y/h*1.15,u=((by-cy)*(x0-cx)+(cx-bx)*(y0-cy))/det,v=((cy-ay)*(x0-cx)+(ax-cx)*(y0-cy))/det;if(u>0&&v>0&&u+v<1){hit=true;break}}s+=hit?'█':' '}rows.push(s)}console.log(rows.join('\n'))
