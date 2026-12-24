const fs=require('fs'),z=require('zlib')
function paeth(a,b,c){
 const da=Math.abs(b-c),db=Math.abs(a-c),dc=Math.abs(a+b-2*c)
 return da<=db&&da<=dc?a:db<=dc?b:c
}
function texture(file,w,h){
 const src=fs.readFileSync(file),ch=({2:3,6:4})[src[25]],stride=w*ch,parts=[]
 if(src.readUInt32BE(16)!==w || src.readUInt32BE(20)!==h || !ch || src[24]!==8 || src[28]!==0)
   throw Error(file+' must be a non-interlaced RGB(A) PNG '+w+'x'+h)
 for(let i=8;i<src.length;){
   let n=src.readUInt32BE(i)
   if(src.toString('ascii',i+4,i+8)==='IDAT')parts.push(src.subarray(i+8,i+8+n))
   i+=n+12
 }
 const raw=z.inflateSync(Buffer.concat(parts)),data=Buffer.alloc(w*h*4,255)
 for(let y=0,ptr=0;y<h;y++){
   const filter=raw[ptr++]
   for(let j=0;j<stride;j++,ptr++){
     let l=j<ch?0:raw[ptr-ch],t=!y?0:raw[ptr-stride-1],p=j<ch||!y?0:raw[ptr-stride-1-ch]
     raw[ptr]+=filter===1?l:filter===2?t:filter===3?((l+t)>>1):filter===4?paeth(l,t,p):0
     data[(y*w+Math.floor(j/ch))*4+j%ch]=raw[ptr]
   }
 }
 return {w,h,data}
}

module.exports=texture;
