/*
 * Streaming VCDIFF (RFC 3284, xdelta3 output) decoder for the Gran Turismo PSP Career installer.
 *
 * Decodes one target window at a time: only that window's source segment and its target bytes are in memory,
 * never the whole original or finished ISO. The default code table and the near/same address cache follow the
 * VCDIFF module of RomPatcher.js by Marc Robledo (MIT, see vendor/rompatcher/LICENSE), which in turn follows
 * Victor Alexiev's MiscUtil port.
 */
(function (root) {
  'use strict';

  const HDR_DECOMPRESS = 0x01;
  const HDR_CODETABLE = 0x02;
  const HDR_APPHEADER = 0x04;
  const WIN_SOURCE = 0x01;
  const WIN_TARGET = 0x02;
  const WIN_ADLER32 = 0x04;

  const NOOP = 0;
  const ADD = 1;
  const RUN = 2;
  const COPY = 3;

  const NEAR_SIZE = 4;
  const SAME_SIZE = 3;

  function VcdiffError(message) {
    const error = new Error(message);
    error.name = 'VcdiffError';
    return error;
  }

  // RFC 3284 section 5.6 default code table as (type, size, mode) x 2 per opcode.
  const CODE_TABLE = (function () {
    const table = new Uint8Array(256 * 6);
    let index = 0;
    function put(first, second) {
      table.set(first, index * 6);
      if (second) table.set(second, index * 6 + 3);
      index++;
    }
    put([RUN, 0, 0]);
    for (let size = 0; size < 18; size++) put([ADD, size, 0]);
    for (let mode = 0; mode < 9; mode++) {
      put([COPY, 0, mode]);
      for (let size = 4; size < 19; size++) put([COPY, size, mode]);
    }
    for (let mode = 0; mode < 6; mode++) {
      for (let addSize = 1; addSize < 5; addSize++) {
        for (let copySize = 4; copySize < 7; copySize++) put([ADD, addSize, 0], [COPY, copySize, mode]);
      }
    }
    for (let mode = 6; mode < 9; mode++) {
      for (let addSize = 1; addSize < 5; addSize++) put([ADD, addSize, 0], [COPY, 4, mode]);
    }
    for (let mode = 0; mode < 9; mode++) put([COPY, 4, mode], [ADD, 1, 0]);
    if (index !== 256) throw new Error('VCDIFF code table has ' + index + ' entries');
    return table;
  })();

  // Big-endian base-128 integer. Multiplication instead of << keeps values above 2^31 exact.
  function readInt(bytes, cursor, end) {
    let value = 0;
    let byte;
    do {
      if (cursor.pos >= end) throw VcdiffError('VCDIFF integer runs past its section');
      byte = bytes[cursor.pos++];
      value = value * 128 + (byte & 0x7F);
      if (value > Number.MAX_SAFE_INTEGER) throw VcdiffError('VCDIFF integer is too large');
    } while (byte & 0x80);
    return value;
  }

  function adler32(bytes) {
    let a = 1;
    let b = 0;
    let i = 0;
    const length = bytes.length;
    while (i < length) {
      const end = Math.min(length, i + 5552);
      for (; i < end; i++) {
        a += bytes[i];
        b += a;
      }
      a %= 65521;
      b %= 65521;
    }
    return ((b << 16) | a) >>> 0;
  }

  // Reads the file header and every window header. Returns the plan without touching any source or target data.
  function scan(patch) {
    if (!(patch instanceof Uint8Array)) throw new TypeError('patch must be a Uint8Array');
    if (patch.length < 5 || patch[0] !== 0xD6 || patch[1] !== 0xC3 || patch[2] !== 0xC4) {
      throw VcdiffError('Not a VCDIFF patch');
    }
    const end = patch.length;
    const cursor = { pos: 4 };
    const headerIndicator = patch[cursor.pos++];
    if (headerIndicator & HDR_DECOMPRESS) {
      if (patch[cursor.pos++] !== 0) throw VcdiffError('VCDIFF secondary compression is not supported');
    }
    if (headerIndicator & HDR_CODETABLE) {
      if (readInt(patch, cursor, end) !== 0) throw VcdiffError('VCDIFF custom code tables are not supported');
    }
    if (headerIndicator & HDR_APPHEADER) {
      const length = readInt(patch, cursor, end);
      cursor.pos += length;
    }
    const windows = [];
    let targetSize = 0;
    let maxSource = 0;
    let maxTarget = 0;
    while (cursor.pos < end) {
      const indicator = patch[cursor.pos++];
      if ((indicator & WIN_SOURCE) && (indicator & WIN_TARGET)) throw VcdiffError('VCDIFF window has both source flags');
      let sourceLength = 0;
      let sourcePosition = 0;
      if (indicator & (WIN_SOURCE | WIN_TARGET)) {
        sourceLength = readInt(patch, cursor, end);
        sourcePosition = readInt(patch, cursor, end);
      }
      readInt(patch, cursor, end); // length of the delta encoding
      const targetLength = readInt(patch, cursor, end);
      const deltaIndicator = patch[cursor.pos++];
      if (deltaIndicator !== 0) throw VcdiffError('VCDIFF window compression ' + deltaIndicator + ' is not supported');
      const dataLength = readInt(patch, cursor, end);
      const instructionsLength = readInt(patch, cursor, end);
      const addressesLength = readInt(patch, cursor, end);
      let checksum = null;
      if (indicator & WIN_ADLER32) {
        if (cursor.pos + 4 > end) throw VcdiffError('VCDIFF window checksum is truncated');
        checksum = ((patch[cursor.pos] << 24) | (patch[cursor.pos + 1] << 16) | (patch[cursor.pos + 2] << 8) | patch[cursor.pos + 3]) >>> 0;
        cursor.pos += 4;
      }
      const dataStart = cursor.pos;
      const instructionsStart = dataStart + dataLength;
      const addressesStart = instructionsStart + instructionsLength;
      const windowEnd = addressesStart + addressesLength;
      if (windowEnd > end) throw VcdiffError('VCDIFF window runs past the end of the patch');
      windows.push({
        indicator, sourceLength, sourcePosition, targetLength, targetPosition: targetSize, checksum,
        dataStart, instructionsStart, addressesStart, end: windowEnd
      });
      targetSize += targetLength;
      if (sourceLength > maxSource) maxSource = sourceLength;
      if (targetLength > maxTarget) maxTarget = targetLength;
      cursor.pos = windowEnd;
    }
    return { windows, targetSize, maxSource, maxTarget };
  }

  // Decodes one window into target (length window.targetLength). source is the window's segment or null.
  function decodeWindow(patch, window, source, target) {
    const sourceLength = window.sourceLength;
    const targetLength = window.targetLength;
    const dataEnd = window.instructionsStart;
    const instructionsEnd = window.addressesStart;
    const addressesEnd = window.end;
    const instructions = { pos: window.instructionsStart };
    const addresses = { pos: window.addressesStart };
    const near = [0, 0, 0, 0];
    const same = new Array(SAME_SIZE * 256).fill(0);
    let nextNear = 0;
    let dataPos = window.dataStart;
    let here = 0;

    while (instructions.pos < instructionsEnd) {
      const opcode = patch[instructions.pos++] * 6;
      for (let half = 0; half < 6; half += 3) {
        const type = CODE_TABLE[opcode + half];
        if (type === NOOP) continue;
        let size = CODE_TABLE[opcode + half + 1];
        if (size === 0) size = readInt(patch, instructions, instructionsEnd);
        if (here + size > targetLength) throw VcdiffError('VCDIFF instruction runs past its target window');

        if (type === ADD) {
          if (dataPos + size > dataEnd) throw VcdiffError('VCDIFF ADD runs past its data');
          target.set(patch.subarray(dataPos, dataPos + size), here);
          dataPos += size;
        } else if (type === RUN) {
          if (dataPos >= dataEnd) throw VcdiffError('VCDIFF RUN runs past its data');
          target.fill(patch[dataPos++], here, here + size);
        } else {
          const mode = CODE_TABLE[opcode + half + 2];
          const hereAddress = sourceLength + here;
          let address;
          if (mode === 0) {
            address = readInt(patch, addresses, addressesEnd);
          } else if (mode === 1) {
            address = hereAddress - readInt(patch, addresses, addressesEnd);
          } else if (mode < 2 + NEAR_SIZE) {
            address = near[mode - 2] + readInt(patch, addresses, addressesEnd);
          } else {
            if (addresses.pos >= addressesEnd) throw VcdiffError('VCDIFF address runs past its section');
            address = same[(mode - 2 - NEAR_SIZE) * 256 + patch[addresses.pos++]];
          }
          near[nextNear] = address;
          nextNear = (nextNear + 1) % NEAR_SIZE;
          same[address % (SAME_SIZE * 256)] = address;
          if (address < 0 || address >= hereAddress) throw VcdiffError('VCDIFF COPY address is out of range');

          // Source segment and target window form one address space [source | target].
          if (address + size <= sourceLength) {
            target.set(source.subarray(address, address + size), here);
          } else if (address >= sourceLength) {
            const from = address - sourceLength;
            if (from + size <= here) {
              target.copyWithin(here, from, from + size);
            } else {
              // Overlapping copy repeats the bytes it has just written (RFC 3284 section 3).
              for (let i = 0; i < size; i++) target[here + i] = target[from + i];
            }
          } else {
            for (let i = 0; i < size; i++) {
              const at = address + i;
              target[here + i] = at < sourceLength ? source[at] : target[at - sourceLength];
            }
          }
        }
        here += size;
      }
    }
    if (here !== targetLength) throw VcdiffError('VCDIFF window decoded ' + here + ' of ' + targetLength + ' bytes');
  }

  /*
   * Applies the patch window by window.
   *   readSource(position, length) -> Promise<Uint8Array> of exactly length bytes from the original file.
   *   onWindow(bytes, targetPosition, windowIndex, windowCount) -> receives each finished window (may be async).
   * The bytes handed to onWindow are a fresh Uint8Array that the decoder never touches again.
   */
  async function apply(patch, plan, readSource, onWindow, options) {
    const validate = !options || options.validate !== false;
    const windows = plan.windows;
    for (let index = 0; index < windows.length; index++) {
      const window = windows[index];
      let source = null;
      if (window.indicator & WIN_TARGET) {
        throw VcdiffError('VCDIFF windows that copy from earlier output are not supported');
      }
      if (window.indicator & WIN_SOURCE) {
        source = await readSource(window.sourcePosition, window.sourceLength);
        if (!source || source.length !== window.sourceLength) throw VcdiffError('The original file is shorter than the patch expects');
      }
      const target = new Uint8Array(window.targetLength);
      decodeWindow(patch, window, source, target);
      source = null;
      if (validate && window.checksum !== null && adler32(target) !== window.checksum) {
        throw VcdiffError('VCDIFF window ' + index + ' failed its checksum');
      }
      await onWindow(target, window.targetPosition, index, windows.length);
    }
  }

  const api = { scan, apply, decodeWindow, adler32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VcdiffStream = api;
})(typeof self !== 'undefined' ? self : this);
