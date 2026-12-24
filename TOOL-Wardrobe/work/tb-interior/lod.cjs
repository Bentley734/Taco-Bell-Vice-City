'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
process.chdir(__dirname)
const q5=x=>(x<<3)|(x>>2),q6=x=>(x<<2)|(x>>4)
const decode=x=>[q5(x>>11),q6((x>>5)&63),q5(x&31),255]
const snap=([a,b,c])=>Math.max(0,Math.min(31,Math.round(a*31/255)))<<11|Math.max(0,Math.min(63,Math.round(b*63/255)))<<5|Math.max(0,Math.min(31,Math.round(c*31/255)))
function pal(u,v){
 let p=decode(u),q=decode(v)
 const mix=(a,b)=>p.map((n,i)=>Math.floor((a*n+b*q[i])/(a+b)))
 return u>v?[p,q,mix(2,1),mix(1,2)]:[p,q,mix(1,1),[0,0,0,0]]
}
function mask(tris,w,s){
 let bits=new Uint8Array(w*w)
 for(let t of tris){
  let [x,y,u,v,a,b]=t.map(n=>n/s)
  if(Math.abs((u-x)*(b-y)-(a-x)*(v-y))<1e-7)continue
  for(let j=Math.floor(Math.min(y,v,b));j<=Math.max(y,v,b);j++)for(let i=Math.floor(Math.min(x,u,a));i<=Math.max(x,u,a);i++){
   let A=(u-x)*(j+.5-y)-(v-y)*(i+.5-x),B=(a-u)*(j+.5-v)-(b-v)*(i+.5-u),C=(x-a)*(j+.5-b)-(y-b)*(i+.5-a)
   if(Math.max(A,B,C)<=1e-5||Math.min(A,B,C)>=-1e-5)bits[((i+w)%w)+w*((j+w)%w)]=1
  }
 }
 return bits
}
const red=([r,g,b,a])=>a&&r>g*1.45&&r>b*1.45&&b>=g*.80&&r-g>17
const purple=([r,g,b])=>[115,44,140].map((n,i)=>Math.round(n*Math.min(1.23,Math.max(.72,r/155)))).concat(255)
function solve(src,off,pix,level){
 const before=src.readUInt16LE(off),after=src.readUInt16LE(off+2),bits=src.readUInt32LE(off+4)
 let oldpal=pal(before,after),best=Infinity,out
 let candidates=new Set([before,after,snap([115,44,140])])
 for(let [k,pt] of pix.entries()){
  assert.deepEqual(oldpal[(bits>>>(2*k))&3],pt.orig)
  candidates.add(snap(pt.want))
 }
 for(let u of [...candidates])for(let v of [...candidates].slice(0,6)){
  const a=decode(u),b=decode(v)
  candidates.add(snap(a.map((n,i)=>2*n-b[i])))
  candidates.add(snap(a.map((n,i)=>1.5*n-.5*b[i])))
  candidates.add(snap(a.map((n,i)=>3*n-2*b[i])))
  if(candidates.size>36)break
 }
 function trial(u,v){
  const p=pal(u,v)
  let sum=0,b=0
  for(let k=0;k<16;k++){
   let {want:c,protect,main,col}=pix[k],ii=-1,loss=Infinity
   for(let i=0;i<4;i++){
    if(c[3]!==p[i][3])continue
    let a=c[0]-p[i][0],g=c[1]-p[i][1],d=c[2]-p[i][2]
    let err=a*a+g*g+d*d
    if(protect){
     const lim=level==0?4:level==1?5:5
     if(Math.max(Math.abs(a),Math.abs(g),Math.abs(d))>lim)continue
     err*=30
    }else if(main)err*=6
    else if(col)err*=2
    else err*=2
    if(err<loss){ii=i;loss=err}
   }
   if(ii<0)return
   b|=ii<<(k*2)
   sum+=loss;if(sum>=best)return
  }
  if(sum<best){best=sum;out={u,v,b:b>>>0}}
 }
 for(let u of candidates)for(let v of candidates)trial(u,v)
 assert(out)
 const {u,v,b}=out
 return {u,v,b,d:pal(u,v)}
}
for(let id of [5543,8944,16233,2427]){
 const j=JSON.parse(fs.readFileSync('../tb-blind-research/'+id+'-wall.json'))
 assert(j.triangles.length===55)
 const tip=id===5543||id===16233?[194.78125,42.75,198.46875,42.75,198.46875,26.75]:[177.875,190.90625,181.5625,190.90625,181.5625,174.90625]
 const loc=j.other.findIndex(t=>t.join()===tip.join())
 assert(loc>=0);j.triangles.push(...j.other.splice(loc,1))
 j.types.push(['tip',1,tip[0],tip[1]-3.7,tip[2],tip[1]])
 for(let l=0;l<=6;l++){
  const file='booth/'+id+'-'+l,s=2**l,w=256/s,old=fs.readFileSync(file+'.bc1'),next=Buffer.from(old),rgba=fs.readFileSync(file+'.rgba')
  const here=mask(j.triangles,w,s),there=mask(j.other,w,s),expected=Buffer.from(rgba)
  let max=0,n=0,mods=0,ct=0,miss={},keep=0,tot=0
  for(let y=0;y<w;y+=4)for(let x=0;x<w;x+=4){
    const pix=Array.from({length:16},(_,k)=>{
      let ix=x+(k&3),iy=y+(k>>2),i=iy*w+ix,X=(ix+.5)*s,Y=(iy+.5)*s
      const orig=Array.from(rgba.subarray(4*i,4*i+4))
      const pad=l===0?1.6:1
      const type=j.types.find(([t,n,x0,y0,x1,y1])=>X>x0-pad&&X<x1+pad&&Y>y0-pad&&Y<y1+pad)?.[0]
      const col=l<=2&&type&&red(orig)&&!there[i]
      const main=col&&here[i]
      if(main)ct++
      return {i,orig,type,col,main,protect:there[i],want:col?purple(orig):orig}
    })
    if(!pix.some(o=>o.col))continue
    let off=y*w/2+x*2
    let {u,v,b,d}=solve(old,off,pix,l)
    if(!pix.some((p,k)=>p.col&&d[(b>>>(2*k))&3][2]>d[(b>>>(2*k))&3][0]+5))continue
    next.writeUInt16LE(u,off);next.writeUInt16LE(v,off+2);next.writeUInt32LE(b,off+4)
    for(let [k,p] of pix.entries()){
     let c=d[(b>>>(2*k))&3]
     let delta=Math.max(...c.map((r,j)=>Math.abs(p.orig[j]-r)))
     if(delta>0)n++
     if(p.protect){max=Math.max(max,delta);if(delta)keep++}
     if(p.main&&red(c)){(miss[p.type]??=[]).push([x,y])}
     if(p.main&&c[2]>c[0]+5)tot++
     assert(c[3]===p.orig[3])
     expected.set(c,p.i*4)
    }
    if(!old.subarray(off,off+8).equals(next.subarray(off,off+8)))mods++
  }
  fs.writeFileSync(file+'.new',next)
  fs.writeFileSync(file+'.expected',expected)
  if(l<3)console.log(id,l,'blocks',mods,'purple',tot,'of',ct,'mapped neighbors changed',keep,'worst',max,'red',Object.entries(miss).map(([k,b])=>k+' '+b.length+' '+[...new Set(b.map(u=>u.join('/')))].join(',')).join(';'))
 }
}
