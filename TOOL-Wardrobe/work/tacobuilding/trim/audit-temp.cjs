const fs=require('fs'),pt=require('path')
function model(id){const file=fs.globSync('work/tacobuilding/{trim/extract,sign/main}/models/levels/*'+id+'/model.json')[0];const dir=pt.dirname(file);let j=JSON.parse(fs.readFileSync(file)), m=JSON.parse(fs.readFileSync(pt.join(dir,'materials.json'))).materials;return {file,dir,j,m}}
let {file,dir,j,m}=model('69f4c5010')
function readGlb(dir){let b=fs.readFileSync(pt.join(dir,'model.glb')),l=b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,20+l));let bin=b.subarray(28+l);function data(i){let a=g.accessors[i],v=g.bufferViews[a.bufferView],off=(v.byteOffset||0)+(a.byteOffset||0),n=a.type==='SCALAR'?1:+a.type[3],size={5126:4,5121:1,5123:2,5125:4}[a.componentType],read={5126:'readFloatLE',5121:'readUInt8',5123:'readUInt16LE',5125:'readUInt32LE'}[a.componentType];return Array.from({length:a.count},(_,i)=>Array.from({length:n},(_,j)=>bin[read](off+i*(v.byteStride||n*size)+j*size)))}return {g,data}}
let {g,data}=readGlb(dir)
let ids=['4ef7bf010','49c51c010','4f4d80010','5b2305010','4f56ae010','6bb8cd010','47ab4b010','47ab52010','4ef197010','4ef19f010','5af00f010','69f599010','5af003010','69f4c5010','5aef38010','479cd3010']
const links=require('./links.json'), findings={}
for(let id of ids){
let {j,dir,m}=model(id),{g,data}=readGlb(dir),sys=fs.statSync(pt.join(dir,'sys.bin')).size,rsc=fs.readFileSync(pt.join(dir,'../../../raw/levels',pt.basename(dir)+'.rsc'))
let lines=[id+' sys=0x'+sys.toString(16)+' '+j.drawable.members.filter(x=>/ffood|fastfood|coffee|sloda$|taco/.test(x)).join(',')]
for(let e of j.drawable.embedded_textures){if(e.height!=1||e.dxgi_format!=29)continue;let ho=(rsc.readUInt32LE(e.struct_off+48)&0xfffffff)+8,h=rsc.readBigUInt64LE(ho).toString(16).padStart(16,'0')
let b=rsc.subarray(sys+e.data_off,sys+e.data_off+4*e.width),reds={}
for(let i=0;i<Math.min(256,e.width);i++){let [r,g,b0]=b.subarray(i*4);if(r>128&&r>g*1.7&&r>b0*1.7)reds[i]=b.toString('hex',i*4,i*4+4)}
if(!Object.keys(reds).length)continue;
let names=Object.entries(links[id]).filter(([k,q])=>q.includes(h)).map(x=>x[0])
lines.push('pal 0x'+e.data_off.toString(16)+' W'+e.width+' '+h+' '+JSON.stringify(reds)+' '+names.join(','))
let records={}
for(let x of g.meshes){let p=x.primitives[0],mesh=j.meshes.find(z=>z.name===x.name);let member=j.drawable.members[j.drawable.models[mesh.model].member]||j.name;if(links[id][member]?.[mesh.shader_index]!==h)continue
let a=p.attributes._COLOR0;if(a==null){lines.push('No raw '+member+' '+x.name);continue}
let raw=data(a),pos=data(p.attributes.POSITION);let counts={};raw.forEach((v,i)=>{if(v[2] in reds)counts[v[2]]=1+(counts[v[2]]||0)});if(Object.keys(counts).length){records[x.name]={member,shader:mesh.shader_index,counts};lines.push([mesh.shader_index,member,x.name,JSON.stringify(counts),raw.length].join(' '))}}
if(!findings[id])findings[id]=[];findings[id].push({sys,off:e.data_off,hash:h,reds,names,records})
}
fs.writeFileSync(__dirname+'/'+id+'.txt',lines.join('\n'));console.log(lines.join('\n'))
}
fs.writeFileSync(__dirname+'/audits.json',JSON.stringify(findings,null,2))
