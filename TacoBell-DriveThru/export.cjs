'use strict'
// Standalone glTF of the right-arrow drive-thru sign from the packed vertices.
// Model units are metres. Local Y is up. The material names separate the face and returns.
const fs=require('fs'),assert=require('node:assert/strict')
const {vertices,faces}=require('./after-479cd3010.json')
const gltf={asset:{version:'2.0',generator:'Taco Bell drive-thru mesh export'},scene:0,
 scenes:[{nodes:[0]}],nodes:[{name:'Taco Bell drive-thru',mesh:0}],
 meshes:[{name:'Raised lettering and bell',primitives:[]}],
 materials:[],buffers:[],bufferViews:[],accessors:[]}
const chunks=[]
let size=0
function accessor(data,n,index=false){
 const bytes=index?2:4,b=Buffer.alloc(Math.ceil(data.length*bytes/4)*4)
 const min=Array(n).fill(Infinity),max=Array(n).fill(-Infinity)
 for(let j=0;j<data.length;j++){
   const v=index?data[j]:Math.fround(data[j])
   assert(Number.isFinite(v))
   if(index)b.writeUInt16LE(v,j*2);else b.writeFloatLE(v,j*4)
   min[j%n]=Math.min(min[j%n],v);max[j%n]=Math.max(max[j%n],v)
 }
 const bufferView=gltf.bufferViews.push({buffer:0,byteOffset:size,byteLength:data.length*bytes,target:index?34963:34962})-1
 chunks.push(b);size+=b.length
 return gltf.accessors.push({bufferView,componentType:index?5123:5126,count:data.length/n,type:index?'SCALAR':'VEC3',min,max})-1
}
const diff=(a,b)=>a.map((s,i)=>s-b[i])
const unit=a=>a.map(x=>x/Math.hypot(...a))
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
for(const [name,rgb] of [['purple',[137,63,204]],['white',[253,250,242]],['trim',[79,37,119]],['black',[43,42,49]],['metal',[157,158,164]]]){
 const lookup=new Map(),ix=[],normals=[],v=[]
 for(const [a,b,c,role] of faces)if(name===role){
   const normal=unit(cross(diff(vertices[b],vertices[a]),diff(vertices[c],vertices[a])))
   for(let i of [a,b,c]){
     if(!lookup.has(i)){lookup.set(i,v.length);v.push(vertices[i]);normals.push([0,0,0])}
     const j=lookup.get(i)
     ix.push(j);normals[j]=normals[j].map((e,k)=>e+normal[k])
   }
 }
 const material=gltf.materials.push({name,doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[...rgb.map(c=>((c/255+.055)/1.055)**2.4),1],metallicFactor:name==='metal'?.32:0,roughnessFactor:.45}})-1
 assert(Math.max(...ix)<v.length)
 const attributes={POSITION:accessor(v.flat(),3),NORMAL:accessor(normals.map(unit).flat(),3)}
 gltf.meshes[0].primitives.push({material,attributes,indices:accessor(ix,1,true)})
}
gltf.buffers.push({byteLength:size})
const json=JSON.stringify(gltf),j=Buffer.from(json.padEnd(Math.ceil(json.length/4)*4,' '))
const n=v=>{const a=Buffer.alloc(4);a.writeUInt32LE(v);return a}
const blob=Buffer.concat([Buffer.from('glTF'),n(2),n(28+j.length+size),n(j.length),Buffer.from('JSON'),j,n(size),Buffer.from('BIN\0'),...chunks])
assert.equal(blob.length,blob.readUInt32LE(8))
const file='Drive-Thru.glb'
fs.writeFileSync(file,blob)
const copy=fs.readFileSync(file)
assert(copy.equals(blob))
const parsed=JSON.parse(copy.subarray(20,20+copy.readUInt32LE(12)))
assert.equal(parsed.meshes[0].primitives.reduce((s,p)=>s+parsed.accessors[p.indices].count/3,0),faces.length)
console.log(file,copy.length,'bytes;',faces.length,'faces verified')


