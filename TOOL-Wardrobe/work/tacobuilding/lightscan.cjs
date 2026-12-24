const fs=require("fs"),readline=require("readline"),{hash}=require("../StoreMap115/names.cjs"),{ids,files}=require("./trim/palettes.cjs")
const regex=new RegExp(ids.slice(0,4).map(i=>{let n=require(files(i).json).name;return n+"|"+hash(n).toString(16).padStart(8,'0')}).join('|')+'|nb_lel_01_ffood|tw5_11_ffood|fh_shl_05_fastfood|lo_int1_02_lo_int1_fastfood','i')
async function run(name){
let file='night/lights/levels/'+name+'.jsonl',all=[]
if(!fs.existsSync(file))return
for await(const line of readline.createInterface({input:fs.createReadStream(file)})){
if(regex.test(line))all.push(JSON.parse(line))
}
console.log(name,all.length,JSON.stringify(all[0]||{}).slice(0,630));fs.writeFileSync('night/'+name+'.json',JSON.stringify(all))}
run('sets')
