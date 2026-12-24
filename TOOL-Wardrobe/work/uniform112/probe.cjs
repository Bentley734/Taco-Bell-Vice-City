const fs=require('node:fs'),z=require('node:zlib'),{compress}=require('./streams.cjs'),assert=require('node:assert/strict'),path=require('node:path');
const scratch=path.join(__dirname,'input','packs.rpf');
const idx=require('./cache/index/packs.json');
assert.equal(scratch,idx.path);
const [,,,drawable,item,at,off,c,u,preset]=fs.readFileSync(path.join(__dirname,'test-shop.tsv'),'utf8').trim().split('\t');
const fd=fs.openSync(scratch,'r+');
const data=Buffer.alloc(+c)
assert.equal(fs.readSync(fd,data,0,+c,+off),+c)
const b=z.inflateSync(data)
assert.equal(b.length,+u);assert.equal(b.readUInt32LE(+at),parseInt(item,16));
let dest;
if(process.argv[2]==='apply'){
assert.equal(b.readUInt32LE(+preset),0x68df00e5);
fs.writeFileSync('page-bak.zlib',data);
b.writeUInt32LE(0xf878ec80,+preset);
dest=compress(b,[+off,+c,+u]);
}else if(process.argv[2]==='restore'){
assert.equal(b.readUInt32LE(+preset),0xf878ec80);
dest=fs.readFileSync('page-bak.zlib');
}else throw Error('mode')
assert.equal(fs.writeSync(fd,dest,0,+c,+off),+c)
fs.closeSync(fd);fs.utimesSync(scratch,new Date(),idx.mtime)

