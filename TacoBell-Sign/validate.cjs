'use strict';

// Directly read an installed archive and assemble a compact extraction fixture.
// Original files are opened read-only. SixNG runs only in the new scratch dir.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { inflateSync } = require('node:zlib');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const wardrobe = require("node:path").resolve(__dirname, "../TOOL-Wardrobe");
const root = path.resolve(__dirname,'..');
const six = path.join(wardrobe, 'tools/sixng/sixng.exe');
const manifest = path.resolve(process.argv[2] && process.argv[2] !== '--smoke'
  ? process.argv[2] : path.join(__dirname, '../packed/manifest.json'));
const sha = b => createHash('sha256').update(b).digest('hex');
const index = JSON.parse(fs.readFileSync(path.join(wardrobe, 'work/objectindex/cache/index/levels.json')));
const fd = fs.openSync(path.join(root, 'levels.rpf'), 'r');
assert.equal(fs.fstatSync(fd).size, index.size, 'Archive size differs from index');

function read(off, size) {
  const b = Buffer.alloc(size);
  assert.equal(fs.readSync(fd, b, 0, size, off), size);
  return b;
}

function smoke() {
  const { compress } = require(require("node:path").resolve(__dirname, "../TOOL-Wardrobe/work/tacobuilding/author/streams.cjs"));
  const tests=[[0x69f4c5010,0x1e0700+40],[0x479cd3010,0x1e4b00+40],[0x5aef38010,0x1ec000+44]];
  return tests.map(([id,palette]) => {
    const s = index.entries.find(e => e.off === id).streams[2];
    const [offset, length] = s;
    const original = read(offset, length);
    const raw = inflateSync(original);
    raw.write('6d27bd', palette, 3, 'hex');
    const encoded = compress(raw, s);
    return { offset, length, originalHash: sha(original), installedHash: sha(encoded), encoded };
  });
}

function collect() {
  const smokeTest = process.argv[2] === '--smoke';
  const edits = smokeTest ? smoke() : JSON.parse(fs.readFileSync(manifest)).entries;
  assert(Array.isArray(edits) && edits.length);
  const pending = new Map(edits.map(e => [Number(e.offset), e]));
  assert.equal(pending.size, edits.length, 'Duplicate patch offset');
  const found = [];
  for (const e of index.entries) {
    if (!e.streams.some(s => pending.has(s[0]))) continue;
    const patches = new Map();
    for (const [off, c, u] of e.streams) {
      const patch = pending.get(off);
      if (!patch) continue;
      const encoded = smokeTest ? patch.encoded : fs.readFileSync(path.resolve(path.dirname(manifest),'Model',patch.file));
      assert.equal(c, Number(patch.length), e.name + ' stream size');
      assert.equal(encoded.length, c);
      assert.equal(sha(encoded), patch.installedHash.toLowerCase(), e.name + ' installed SHA256');
      const diskHash = sha(read(off,c));
      assert([patch.originalHash.toLowerCase(), sha(encoded)].includes(diskHash), e.name + ' source SHA256');
      const { buffer, engine } = inflateSync(encoded, { info:true, maxOutputLength:u });
      assert.equal(engine.bytesWritten, c);
      assert.equal(buffer.length, u);
      patches.set(off, encoded);
      pending.delete(off);
    }
    found.push({ e, patches });
  }
  assert.deepEqual([...pending.keys()], [], 'Unrecognized stream offsets');
  return found;
}

function assemble(found, dir) {
  // Keep the header and the exact byte layout of each selected drawable.
  // A fresh carving index must find each member without the source index.
  const chunks = [read(0, 0x1d000)];
  let base = chunks[0].length;
  for (const item of found) {
    const {e, patches} = item;
    const start = e.off - (e.off % 4096);
    const end = Math.max(...e.streams.map(([off,c]) => off+c));
    const bytes = read(start, Math.ceil((end-start)/4096)*4096);
    for (const [off, encoded] of patches) encoded.copy(bytes, off-start);
    item.off = base + e.off-start;
    item.rawHash = sha(Buffer.concat(e.streams.map(([off,c,u]) =>
      inflateSync(bytes.subarray(off-start, off-start+c), {maxOutputLength:u}))));
    base += bytes.length;
    chunks.push(bytes);
  }
  fs.writeFileSync(path.join(dir, 'levels.rpf'), Buffer.concat(chunks), {flag:'wx'});
  return base;
}

function sixng(dir, ...args) {
  const r = spawnSync(six, [...args, '--game', dir, '--work', path.join(dir,'cache'), '--quiet'], {
    cwd:dir,windowsHide:true,encoding:'utf8',maxBuffer:8*1024*1024,
  });
  if (r.error || r.status !== 0) throw r.error || new Error(r.stderr+' '+r.stdout);
  const result = JSON.parse(r.stdout);
  assert(result.ok, r.stdout);
  return result;
}

function checkMesh(file) {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('ascii',0,4), 'glTF');
  assert.equal(b.readUInt32LE(8),b.length);
  const len = b.readUInt32LE(12), g = JSON.parse(b.toString('utf8',20,20+len));
  assert(g.meshes?.length > 0);
  let triangles = 0, vertices = 0;
  function scan(i, expectedType, check) {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView];
    assert.equal(a.type,expectedType);
    const [size,read] = {5126:[4,'readFloatLE'],5125:[4,'readUInt32LE'],5123:[2,'readUInt16LE'],5121:[1,'readUInt8']}[a.componentType];
    const count = a.type === 'VEC3' ? 3 : 1;
    const base = 28 + len + (v.byteOffset || 0), stride = v.byteStride || size*count;
    const end = (a.byteOffset||0)+(a.count-1)*stride+size*count;
    assert(end <= v.byteLength && base+end <= b.length);
    for (let j=0; j<a.count; j++) {
      const at = base+(a.byteOffset||0)+stride*j;
      for(let k=0;k<count;k++) {
        const value=b[read](at+k*size);
        if (!check(value)) throw new Error('Invalid vertex or index in '+file+' at '+(at+k*size));
      }
    }
    return a.count;
  }
  for (const mesh of g.meshes) for (const p of mesh.primitives) {
    const n=scan(p.attributes.POSITION,'VEC3',Number.isFinite);
    const count=scan(p.indices,'SCALAR',x=>Number.isInteger(x)&&x>=0&&x<n);
    assert.equal(count%3,0);
    vertices+=n;
    triangles+=count/3;
  }
  assert(vertices>0 && triangles>0);
  return {meshes:g.meshes.length,vertices,triangles};
}

const found = collect();
const dir = fs.mkdtempSync(path.join(__dirname,'check-'));
console.log('Fixture',dir);
const fixtureSize = assemble(found,dir);
fs.closeSync(fd);
sixng(dir,'index','levels');
const actual = JSON.parse(fs.readFileSync(path.join(dir,'cache/index/levels.json'))).entries;
for (const {e,off} of found) {
  const a = actual.find(x=>x.off===off);
  assert(a, e.name+' missing from freshly carved fixture');
  assert.equal(a.name, e.name);
  assert.deepEqual(a.streams.map(([p,c,u])=>[p-off,c,u]),e.streams.map(([p,c,u])=>[p-e.off,c,u]));
}
const out = path.join(dir,'extract');
const ids = found.map(x=>x.off.toString(16));
const result = sixng(dir, 'extract','levels','--out',out,'--raw','--id',ids.join(',')).result;
assert.equal(result.error_count,0,JSON.stringify(result.errors));
assert.equal(result.exported,found.length);
const exported = fs.readFileSync(path.join(out,'manifest.jsonl'),'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line));
const report = [];
for(const {e,off,rawHash,patches} of found) {
  const row=exported.find(r=>r.id==='levels.rpf@'+off.toString(16));
  assert.equal(row?.status,'ok');
  const raw=path.join(out,row.files.find(f=>f.endsWith('.rsc')));
  assert.equal(sha(fs.readFileSync(raw)), rawHash,'SixNG raw hash mismatch for '+e.name);
  const model=path.join(out,row.files.find(f=>f.endsWith('/model.glb')));
  const summary={id:e.id,name:e.name,modifiedStreams:patches.size,rawHash,model,...checkMesh(model)};
  console.log(e.name,summary.meshes,'meshes',summary.vertices,'vertices',summary.triangles,'triangles');
  report.push(summary);
}
fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify({fixtureSize,warnings:result.warnings,report},null,2));
console.log('Verified',report.length,'models in',fixtureSize,'bytes. Warnings',result.warning_count);
