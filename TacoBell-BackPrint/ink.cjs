// Local 1.0.2.1 only. No art processing. Restore the authored sRGB path on
// the back layer for female and male staff, both black and red polo presets.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const assert = require('node:assert/strict')
const digest = bytes => require('node:crypto').createHash('sha256').update(bytes).digest('hex')
const offset = 451068224, length = 7169, expanded = 65536
const oldHash = '4b7ec6e0f485d4bd6650b1ca057e9dc6246f6064320d21aa5d27ffb56d1fe935'
const texture = 0x6106a4d8d64cebben
const keys = [
  [19012, '326b9e85', 0xff210000], [19652, 'c9844cb4', 0xffbcd6fb],
  [40132, 'b0c697b5', 0xff210000], [40772, '220e7a43', 0xffbcd6fb]
]
function page(file) {
  const fd = fs.openSync(file, 'r')
  try {
    assert.equal(fs.fstatSync(fd).size, 481544304)
    const buf = Buffer.alloc(length)
    assert.equal(fs.readSync(fd, buf, 0, length, offset), length)
    return buf
  } finally { fs.closeSync(fd) }
}
function decode(bytes) {
  const result = zlib.inflateSync(bytes, {info:true, maxOutputLength:expanded})
  assert.equal(result.buffer.length, expanded)
  assert.equal(result.engine.bytesWritten, length)
  return result.buffer
}
function authored(original) {
  assert.equal(digest(original), oldHash)
  const raw = decode(original)
  const tag = Buffer.alloc(8)
  tag.writeBigUInt64LE(texture)
  const hits = []
  for (let i=raw.indexOf(tag);i>=0;i=raw.indexOf(tag,i+1)) hits.push(i+60)
  assert.deepEqual(hits, keys.map(([p])=>p))
  const result = Buffer.from(raw)
  for (const [p, , ink] of keys) {
    assert.equal(raw.readUInt32LE(p), 0xffdc0000)
    assert.equal(raw.readUInt32LE(p+4), ink)
    assert.equal(raw.readUInt32LE(p+8), 0)
    assert.equal(raw.readUInt32LE(p+140), p===40772 ? 0x600200 : 0x600000)
    assert.equal(raw.readFloatLE(p+144), 1)
    assert.equal(raw.readFloatLE(p+148), 1)
    assert.equal(raw.readUInt32LE(p+152), 1)
    // Next layer is the chest logo. Black variants use the previous white fix.
    assert.equal(raw.readBigUInt64LE(p+260), 0xa6635eb3de70453en)
    assert.equal(raw.readUInt32LE(p+320), ink===0xffbcd6fb ? 0xffff0000 : 0xff210000)
    result.fill(0, p, p+8)
  }
  return result
}
function verify(original, patched) {
  const expected = authored(original)
  const raw = decode(patched)
  assert.deepEqual(raw, expected)
  for(const [p,id] of keys) {
    assert(raw.subarray(p,p+12).every(x=>x===0))
    console.log(id, 'back RGB enabled, chest untouched')
  }
  console.log('Exact stream verified:', length, 'bytes,', expanded, 'unpacked. SHA-256', digest(patched))
}
const before = path.join(__dirname, 'TacoBomb.zlib')
const after = path.join(__dirname, 'Artwork.zlib')
const data = path.join(__dirname, '..', 'data.rpf')
switch (process.argv[2]) {
  case 'prepare': {
    const {compress} = require(require("node:path").resolve(__dirname, "../TOOL-Wardrobe/work/tb-interior/streams.cjs"))
    const original = page(data)
    const patched = compress(authored(original), [offset,length,expanded])
    verify(original,patched)
    fs.writeFileSync(before,original,{flag:'wx'})
    fs.writeFileSync(after,patched,{flag:'wx'})
    break
  }
  case 'verify': verify(fs.readFileSync(before),page(data)); break
  case 'test': {
    const original=fs.readFileSync(before),patched=fs.readFileSync(after)
    verify(original,patched)
    const damaged=Buffer.from(original)
    damaged[30]^=1
    assert.throws(()=>authored(damaged))
    assert.throws(()=>verify(original,patched.subarray(1)))
    assert.throws(()=>verify(original,original))
    console.log('Passed mismatched and truncated input checks.')
    break
  }
  default: throw Error('Use prepare, test or verify.')
}
