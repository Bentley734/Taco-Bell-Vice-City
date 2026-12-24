const fs=require('fs'),z=require('zlib'),assert=require('assert/strict')
function improve(src,raw){
 const count=raw.length
 let read=0
 const bits=(n)=>{let r=0;for(let k=0;k<n;k++,read++)r|=((src[read>>3]>>>(read&7))&1)<<k;return r}
 if(bits(3)!==5)return null
 const lit=bits(5)+257, dist=bits(5)+1,clen=bits(4)+4
 const codes=Array(19).fill(0),ord=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]
 for(let i=0;i<clen;i++)codes[ord[i]]=bits(3)
 function tree(lens){
  let asc=0
  const enc=[],dec={}
  for(let width=1;width<=15;width++){
    asc<<=1
    for(let i=0;i<lens.length;i++)if(lens[i]===width){
      dec[asc+(1<<width)]=i;enc[i]=asc++
    }
  }
  return {enc,readOne:()=>{let r=1;while(r<65536){r=2*r+bits(1);if(dec[r]!=null)return dec[r]}throw Error('bad code')}}
 }
 const tc=tree(codes),lens=[]
 while(lens.length<lit+dist){
  let c=tc.readOne();if(c<16)lens.push(c)
  else if(c===16)lens.push(...Array(3+bits(2)).fill(lens.at(-1)))
  else if(c===17)lens.push(...Array(3+bits(3)).fill(0))
  else lens.push(...Array(11+bits(7)).fill(0))
 }
 const ll=lens.slice(0,lit),dl=lens.slice(lit)
 const lt=tree(ll),dt=tree(dl)
 const lcost=Array(259).fill(1e9),lcode=[],lextra=[],lbase=[]
 let n=3
 for(let i=257;i<=285;i++){
   const x=i===285?0:Math.max(0,((i-257)>>2)-1)
   for(let k=0;k<1<<x;k++){
     const p=i===285?258:n+k
     lcode[p]=i;lextra[p]=x;lbase[p]=n
     if(ll[i])lcost[p]=ll[i]+x
   }
   n+=1<<x
 }
 const dcost=[],dcode=[],dextra=[],dbase=[]
 n=1
 for(let i=0;i<30;i++){
   const x=Math.max(0,(i>>1)-1)
   for(let k=0;k<1<<x;k++){
    let p=n+k
    dcode[p]=i;dextra[p]=x;dbase[p]=n;dcost[p]=dl[i]?dl[i]+x:1e9
   }
   n+=1<<x
 }
 const keep=new Int32Array(count),alt=new Int32Array(count),head=new Map(),byRun=new Map()
 const zeros=new Uint16Array(count+1)
 for(let i=count-1;i>=0;i--){
   if(raw[i]===0)zeros[i]=Math.min(258,zeros[i+1]+1)
 }
 for(let i=0;i<count-2;i++){
   let h=raw[i]*65536+raw[i+1]*256+raw[i+2]
   keep[i]=head.get(h)??-1;head.set(h,i)
   alt[i]=-1
   if(h===0){
     let key=zeros[i]*256+(raw[i+zeros[i]]||0)
     alt[i]=byRun.get(key)??-1;byRun.set(key,i)
   }
 }
 const cost=new Float64Array(count+1),length=new Uint16Array(count),offset=new Uint16Array(count)
 const dmind=dcost.slice();for(let i=32767;i>=1;i--)dmind[i]=Math.min(dmind[i],dmind[i+1])
 const maxChain=768
 for(let i=count-1;i>=0;i--){
  cost[i]=cost[i+1]+(ll[raw[i]]||1e9);length[i]=1
  const cap=Math.min(count-i,258)
  if(cap<3)continue
  let high=2,tries=0,prev=0
  for(let phase=0;phase<2;phase++){
  if(phase&&alt[i]<0)break
  const chain=phase?alt:keep
  tries=0;high=2;prev=0
  for(let j=chain[i];j>=0&&j>=i-32768&&tries++<maxChain;j=chain[j]){
    let d=i-j,c=dcost[d]
    if(c>=1e9)continue
    if(dmind[d]<prev)high=2
    prev=c
    if(high===cap||raw[i+high]!==raw[j+high])continue
    let m=3;while(m<cap&&raw[i+m]===raw[j+m])m++
    if(m<=high)continue
    for(let k=high+1;k<=m;k++){
      let sum=c+lcost[k]+cost[i+k]
      if(sum<cost[i]){cost[i]=sum;length[i]=k;offset[i]=d}
    }
    high=m
    if(m===cap&&dmind[d]===c)break}
  }
 }
 const size=Math.ceil((read+cost[0]+ll[256])/8)
 console.log(read,cost[0],size,src.length);if(size>=src.length)return null
 let out=Buffer.alloc(size)
 src.copy(out,0,0,read>>3);out[read>>3]=src[read>>3]&((1<<(read&7))-1)
 function emit(n,w){for(let k=w-1;k>=0;k--,read++)out[read>>3]|=((n>>>k)&1)<<(read&7)}
 function extra(n,w){for(let k=0;k<w;k++,read++)out[read>>3]|=((n>>>k)&1)<<(read&7)}
 for(let i=0;i<count;i+=length[i]){
   let m=length[i],d=offset[i]
   if(m===1){emit(lt.enc[raw[i]],ll[raw[i]]);continue}
   emit(lt.enc[lcode[m]],ll[lcode[m]]);extra(m-lbase[m],lextra[m]);
   emit(dt.enc[dcode[d]],dl[dcode[d]]);extra(d-dbase[d],dextra[d])
 }
 emit(lt.enc[256],ll[256]);
 assert.deepEqual(z.inflateRawSync(out),raw)
 return out
}
if(require.main===module){
 for(let name of ['tricky.5','tricky.20']){
  const b=fs.readFileSync(name),raw=z.inflateSync(b);console.time('fix')
  const result=improve(b.subarray(2,-4),raw)
  console.log(name,b.length,result?.length+6)
  console.timeEnd('fix')
 }
}
module.exports=improve



