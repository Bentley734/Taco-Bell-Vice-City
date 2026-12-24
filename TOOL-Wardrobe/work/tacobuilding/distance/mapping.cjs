'use strict'
const fs=require('fs'),assert=require('assert/strict')
for(let id of process.argv.slice(2)){
 const t=JSON.parse(fs.readFileSync('../uvcheck/'+id+'.json')),w=t.width,h=t.height
 function spans(tris){
  const b=Buffer.alloc(w*h)
  function seg(i,j,x,y,u,v){const a=u-x,c=v-y,d=Math.max(0,Math.min(1,((i-x)*a+(j-y)*c)/(a*a+c*c||1)));return (i-x-d*a)**2+(j-y-d*c)**2}
  for(let [x,y,u,v,a,c] of tris){
   let l=Math.floor(Math.min(x,u,a))-2,r=Math.ceil(Math.max(x,u,a))+2,top=Math.floor(Math.min(y,v,c))-2,z=Math.ceil(Math.max(y,v,c))+2
   for(let yy=top;yy<z;yy++)for(let xx=l;xx<r;xx++){
    let i=xx+.5,j=yy+.5,k=((yy+h)%h)*w+(xx+w)%w
    if(b[k]===3)continue
    let e=(u-x)*(j-y)-(v-y)*(i-x),f=(a-u)*(j-v)-(c-v)*(i-u),g=(x-a)*(j-c)-(y-c)*(i-a)
    if((e>0&&f>0&&g>0)||(e<0&&f<0&&g<0)){b[k]=3;continue}
    const dst=Math.min(seg(i,j,x,y,u,v),seg(i,j,u,v,a,c),seg(i,j,a,c,x,y))
    if(dst<=.65)b[k]=2;else if(dst<=4.5&&!b[k])b[k]=1
   }
  }
  return b
 }
 let us=spans(t.triangles),others=spans(t.other)
 let bits=Buffer.from(us)
 let foreign=0,shared=0
 for(let k=0;k<bits.length;k++){
  let x=k%w,y=Math.floor(k/w)
  if(others[k]>=2)foreign++
  if(others[k]>=2&&us[k]>=2)shared++
  bits[k]=us[k]|(others[k]<<2)
 }
 fs.writeFileSync(id+'.mask',bits)
 console.log(id,t.triangles.length,'triangles',us.filter(n=>n>=2).length,'samples',foreign,'other',shared,'both')
}
