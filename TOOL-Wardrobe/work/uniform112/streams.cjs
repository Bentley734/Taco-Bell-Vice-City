'use strict';

// Local, in-memory encoder for a single SixNG-indexed RPF zlib stream.
// No archive I/O. Every result must consume exactly the original byte count.
const { spawnSync } = require('node:child_process');
const zlib = require('node:zlib');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const seven = join(process.env.ProgramFiles || 'C:/Program Files', '7-Zip', '7z.exe');

function deflate7(raw, flags) {
  // 7-Zip requires an archive name even with -so. All input and output use pipes.
  const args = ['a', '-tgzip', '-si', '-so', '-bd', ...flags, 'stdout.gz'];
  const r = spawnSync(seven, args, {
    input: raw, windowsHide: true, maxBuffer: 2 * raw.length + 65536,
  });
  if (r.error) throw r.error;
  const gzip = r.stdout;
  if (r.status || gzip.length < 18 || gzip.readUInt32LE(0) !== 0x00088b1f) {
    throw new Error('Unexpected 7-Zip gzip output: ' + r.stderr.toString());
  }
  return gzip.subarray(10, -8);
}

// A nonfinal empty stored DEFLATE block occupies five bytes (00 00 00 FF FF).
// Add 1, 2 or 3 empty fixed blocks (10 bits each) before its alignment bits
// to make six, seven or nine bytes. All blocks end on a byte boundary.
function slackBytes(count) {
  if (count < 0 || (count > 0 && count < 5) || count === 8) return null;
  const bytes = Buffer.alloc(count);
  let ptr = 0;
  function block(n) {
    for (let i = 0; i < n; i++) bytes[ptr + (10*i >> 3)] |= 2 << (10*i & 7);
    ptr += Math.ceil((10*n + 3) / 8);
    bytes.writeUInt32LE(0xffff0000, ptr);
    ptr += 4;
  }
  switch (count % 5) {
    case 1: block(1); break;
    case 2: block(2); break;
    case 3: block(1); block(2); break;
    case 4: block(3); break;
  }
  while (ptr < count) block(0);
  if (ptr !== count) throw new Error('DEFLATE alignment error');
  return bytes;
}

// A final compressed block has up to seven unused tail bits. Shift
// it by one or more 10-bit empty fixed blocks for sub-five-byte gaps. A
// stored (BTYPE 00) block cannot be shifted because its body aligns to bytes.
function bitFit(deflated, gap, raw) {
  if (!(deflated[0]&6) || gap < 1 || gap > 8) return null;
  for (let n=1; n<=7; n++) {
    const bits=10*n, whole=bits>>3, shift=bits&7;
    if (whole>gap || whole+1<gap) continue;
    const buf=Buffer.alloc(deflated.length+whole+1);
    for(let i=0;i<n;i++) buf[10*i>>3] |= 2 << (10*i & 7);
    for(let i=0;i<deflated.length;i++) {
      buf[whole+i] |= deflated[i] << shift;
      buf[whole+i+1] |= deflated[i] >>> (8-shift);
    }
    let result;
    try {
      result=zlib.inflateRawSync(buf,{info:true,maxOutputLength:raw.length||1});
    } catch {
      // There may be a byte-aligned stored block later in the stream.
      continue;
    }
    const {buffer,engine}=result;
    if (engine.bytesWritten===deflated.length+gap && buffer.equals(raw)) {
      return buf.subarray(0,engine.bytesWritten);
    }
  }
  return null;
}

// Use ordinary uncompressed data blocks for substantial spare capacity.
// For the leading portion of the input, find a split between compressed
// and literal bytes. Z_SYNC_FLUSH ends the prefix on an octet boundary,
// so a new independent DEFLATE sequence can safely follow it.
function mixedBlocks(raw, target, shortest, encodeSuffix) {
  const savings = raw.length - shortest;
  const gap = target - shortest;
  if (gap < 512 || savings <= gap) return null;
  const n = Math.min(raw.length - 1, Math.ceil(1.6 * gap * raw.length / savings));
  const suffix = encodeSuffix(raw.subarray(n));
  const left = target - suffix.length;
  if (left <= 0) return null;
  const sync = zlib.constants.Z_SYNC_FLUSH;
  let lo=0, hi=n;
  for (let iter=0; lo<=hi && iter<24; iter++) {
    const mid = (lo+hi) >>> 1;
    const start = mid ? zlib.deflateRawSync(raw.subarray(0,mid),{level:6,finishFlush:sync}) : Buffer.alloc(0);
    const plain = mid < n ? zlib.deflateRawSync(raw.subarray(mid,n),{level:0,finishFlush:sync}) : Buffer.alloc(0);
    const remain = left - start.length - plain.length;
    if (remain === 0 || (remain >= 9 && remain <= 32)) {
      return Buffer.concat([start,plain,suffix]);
    }
    if (remain < 9) lo = mid + 1;
    else hi = mid - 1;
  }
  return null;
}

// streamInfo accepts a SixNG [archiveOffset, compressedSize, rawSize] tuple,
// an object with {csize, usize}, or just the target compressed byte count.
function compress(raw, streamInfo) {
  const [csize, usize] = Array.isArray(streamInfo) ? streamInfo.slice(1)
    : typeof streamInfo === 'number' ? [streamInfo] : [streamInfo.csize, streamInfo.usize];
  if (!Buffer.isBuffer(raw) || (usize != null && raw.length !== usize)) {
    throw new Error('Unexpected uncompressed Buffer length, expected ' + usize);
  }
  if (!Number.isSafeInteger(csize) || csize <= 6) throw new Error('Invalid target size');
  // The RFC 1950 wrapper includes the Adler-32 checksum of all decoded bytes.
  const standard = zlib.deflateSync(raw, { level: 9 });
  let shortest = standard.length;
  function fit(deflated, suffixEncoder) {
    const size = deflated.length + 6;
    shortest = Math.min(size, shortest);
    if (csize - size >= 512 && suffixEncoder) {
      const mixed = mixedBlocks(raw,csize-6,deflated.length,suffixEncoder);
      if (mixed) deflated = mixed;
    }
    const gap = csize - 6 - deflated.length;
    let slack = slackBytes(gap);
    if (!slack) {
      const shifted = bitFit(deflated,gap,raw);
      if (!shifted) return null;
      deflated=shifted;
      slack=Buffer.alloc(0);
    }
    const packed = Buffer.concat([standard.subarray(0, 2), slack, deflated, standard.subarray(-4)]);
    const check = zlib.inflateSync(packed, { info: true, maxOutputLength: raw.length || 1 });
    if (packed.length !== csize || check.engine.bytesWritten !== csize || !check.buffer.equals(raw)) {
      throw new Error('Exact-length zlib round trip failed');
    }
    return packed;
  }
  let packed = fit(standard.subarray(2, -4), b=>zlib.deflateRawSync(b,{level:9}));
  if (packed) return packed;
  if (existsSync(seven)) {
    for (const flags of [
      ['-mx9'], ['-mx9', '-mfb=258', '-mpass=15'], ['-mx7'],
      ['-mx9', '-mfb=64', '-mpass=10'], ['-mx9', '-mfb=32', '-mpass=5'],
      ['-mx9', '-mfb=128', '-mpass=3'], ['-mx9', '-mfb=200', '-mpass=10'],
    ]) {
      packed = fit(deflate7(raw, flags), b=>deflate7(b,flags));
      if (packed) return packed;
    }
  }
  for (const memLevel of [7, 9, 6, 5, 4]) {
    packed = fit(zlib.deflateRawSync(raw, { level: 9, memLevel }));
    if (packed) return packed;
  }
  for (const it of [20,35,100,300]) {
    const py = "import sys;sys.path.insert(0,sys.argv[1]);import zopfli.zlib;sys.stdout.buffer.write(zopfli.zlib.compress(sys.stdin.buffer.read(),blocksplitting=0,numiterations=int(sys.argv[2])))"
    const r=spawnSync('python',['-I','-c',py,join(__dirname,'../tb-interior/deps'),String(it)],{input:raw,windowsHide:true})
    if(r.error || r.status)throw new Error(r.stderr.toString())
    console.log('Zopfli', it, r.stdout.length, csize)
    packed=fit(r.stdout.subarray(2,-4))
    if(packed)return packed
  }
  throw new Error('No exact fit for ' + csize + ' compressed bytes. Shortest was ' + shortest);
}

module.exports = { compress };

