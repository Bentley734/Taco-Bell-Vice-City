const read=require('./png.cjs'),assert=require('assert/strict')
for(const [p,i,w,h,ok] of [
[1,3710,1024,512,(x,y)=>x<828?y>=88&&y<508:y<504],
[2,2762,1024,1024,(x,y)=>y>=880],
[2,10623,128,128,(x,y)=>x>=52&&x<104&&y>=56&&y<76||x>=4&&x<32&&y>=16&&y<44||x>=80&&x<100&&y>=100&&y<124]]){
 const orig=read(__dirname+'/baseline/'+p+'-'+i+'.png',w,h).data,
     out=read(__dirname+'/stage/ttdb_props_'+p+'_3.ttpf-'+i+'.png',w,h).data
 let count=0,other=0
 for(let x=0;x<w;x++)for(let y=0;y<h;y++){
    const offset=(x+y*w)*4
    if(orig.readUInt32BE(offset)!==out.readUInt32BE(offset)){
        count++
        if(!ok(x,y))other++
    }
 }
 console.log(i, {changed:count,unrelated:other});assert(count>100);assert.equal(other,0)
}
