const fs=require('fs'),{model,show,box,groups}=require('../tacobuilding/read.cjs');
function range(pts){return pts[0].map((_,i)=>[Math.min(...pts.map(p=>p[i])),Math.max(...pts.map(p=>p[i]))])}
function pp(b){return b.map(x=>x.map(y=>+y.toFixed(2)).join('..')).join(' ')}
for(let f of fs.globSync('work/pepsi-tex/ex/models/levels/*/model.glb')){
 let d=model(f);console.log(d.j.name);
 for(let i=0;i<d.g.meshes.length;i++){
 let u=d.geo(i),mat=d.j.meshes[i].shader_index,sz=d.j.name.includes('batch')?[128,128]:mat===0?[1024,512]:[1024,1024];
 u.uv=u.uv.map(v=>v.map((x,t)=>x*sz[t]));let gs=groups(u,false);console.log(i,mat,u.tris.length,gs.length)
 for(let p of gs){let rb=range(p.map(k=>u.uv[k]));if(sz[0]===1024&&mat===1&&rb[1][1]<878)continue;
 if(!(sz[0]===1024&&mat===0&&rb[1][1]>300||sz[0]===128&&(p.length>=5||rb[1][1]>98)))continue;console.log('piece',p.length);for(let k of p)console.log(u.verts[k].map(x=>+x.toFixed(3)).join(),'@',u.uv[k].map(x=>+x.toFixed(1)).join())}
 }
}