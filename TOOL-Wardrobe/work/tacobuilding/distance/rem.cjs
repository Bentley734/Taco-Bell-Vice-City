const fs=require('fs')
for(let id of process.argv.slice(2)){
 let {width:w,height:h}=JSON.parse(fs.readFileSync('../uvcheck/'+id+'.json')),m=fs.readFileSync(id+'.mask'),b=fs.readFileSync('stage-a/'+id+'.bgra')
 let t=Buffer.alloc(w*h),rawcount=0,protected=0
 let byColor={}
 for(let k=0;k<m.length;k++){
  const [bl,g,r,a]=b.subarray(4*k,4*k+4)
  if(a>100&&r>g+27&&r>bl+20&&bl>=g-10){
   rawcount++
   if(true){if(m[k]>=8){protected++}
    t[k]=1;let s=[r,g,bl].join(',');byColor[s]=(byColor[s]||0)+1
   }
  }
 }
 let sets=[]
 for(let i=0;i<t.length;i++)if(t[i]){
  let q=[i],minX=w,minY=h,maxX=0,maxY=0;t[i]=0
  for(let k of q){
   let x=k%w,y=(k/w)|0;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)
   for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
    let j=k+dy*w+dx;if(t[j]&&x+dx>=0&&x+dx<w){q.push(j);t[j]=0}
   }
  }
  sets.push({n:q.length,bb:[minX,minY,maxX,maxY]})
 }
 console.log(id,rawcount,'selected',sets.reduce((n,s)=>n+s.n,0),'both',protected,Object.entries(byColor).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,n])=>k+'x'+n).join(' '))
 console.log(sets.sort((a,b)=>b.n-a.n).filter(o=>o.n>=12).slice(0,38).map(o=>o.bb.join()+':'+o.n).join(' '))
}

