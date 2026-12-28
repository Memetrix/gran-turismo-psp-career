/*
 * Says what a selected file is from a few small reads: a compressed or packed image, a PSP disc image with its disc ID,
 * version, title and full size, or something else. Nothing here decides whether a file is accepted; CRC32 does.
 */
((root) => {
  'use strict';
  const SECTOR = 2048;
  // [offset, first bytes, what the player has]. Magic numbers of the usual PSP containers and of archives.
  const CONTAINERS = [
    [0, 'CISO', 'CSO (compressed ISO)', 'unpack'], [0, 'ZISO', 'ZSO (compressed ISO)', 'unpack'],
    [0, 'JISO', 'JSO (compressed ISO)', 'unpack'], [0, 'DAX\0', 'DAX (compressed ISO)', 'unpack'],
    [0, 'MComprHD', 'CHD (compressed disc image)', 'unpack'],
    [0, 'PK\x03\x04', 'ZIP archive', 'extract'], [0, 'Rar!', 'RAR archive', 'extract'],
    [0, '7z\xBC\xAF\x27\x1C', '7z archive', 'extract'], [0, '\x1F\x8B', 'GZIP archive', 'extract'],
    [0, '\0PBP', 'PBP file (PlayStation Store download)', 'store'], [0, '\x7FPKG', 'PKG file (PlayStation Store download)', 'store'],
    [0, '\xD6\xC3\xC4', 'xdelta patch', 'patch']
  ];
  const REGIONS = { UCUS: 'USA', ULUS: 'USA', NPUG: 'USA', UCES: 'Europe', ULES: 'Europe', NPEG: 'Europe', UCJS: 'Japan', ULJS: 'Japan',
    ULJM: 'Japan', NPJG: 'Japan', UCAS: 'Asia', ULAS: 'Asia', NPHG: 'Asia', UCKS: 'Korea', ULKS: 'Korea' };

  const text = bytes => String.fromCharCode(...bytes);
  const read = async (file, position, length) => new Uint8Array(await file.slice(position, position + length).arrayBuffer());
  const u32 = (bytes, at) => (bytes[at] | bytes[at + 1] << 8 | bytes[at + 2] << 16 | bytes[at + 3] << 24) >>> 0;

  // One entry of an ISO 9660 directory: { position, length }, or null.
  async function entry(file, directory, name) {
    const bytes = await read(file, directory.position, Math.min(directory.length, 64 * 1024));
    for (let at = 0; at + 33 < bytes.length;) {
      const size = bytes[at];
      if (!size) { at = (Math.floor(at / SECTOR) + 1) * SECTOR; continue; }
      const label = text(bytes.subarray(at + 33, at + 33 + bytes[at + 32])).replace(/;\d+$/, '');
      if (label.toUpperCase() === name) return { position: u32(bytes, at + 2) * SECTOR, length: u32(bytes, at + 10) };
      at += size;
    }
    return null;
  }

  // PARAM.SFO: a header, an index of 16-byte records, names, values.
  function sfo(bytes) {
    const values = {};
    if (bytes.length < 20 || u32(bytes, 0) !== 0x46535000) return values;
    const names = u32(bytes, 8);
    const data = u32(bytes, 12);
    const count = Math.min(u32(bytes, 16), 64);
    for (let i = 0; i < count; i++) {
      const at = 20 + i * 16;
      if (at + 16 > bytes.length || bytes[at + 3] !== 2) continue; // 2 = text
      const name = names + (bytes[at] | bytes[at + 1] << 8);
      const value = data + u32(bytes, at + 12);
      let end = name;
      while (end < bytes.length && bytes[end]) end++;
      const raw = bytes.subarray(value, value + u32(bytes, at + 4));
      values[text(bytes.subarray(name, end))] = new TextDecoder().decode(raw).replace(/\0.*$/s, '').replace(/\s+/g, ' ').trim();
    }
    return values;
  }

  // { size, kind: 'packed' | 'psp' | 'iso' | 'other', type, advice, id, region, version, title, discBytes }
  async function describe(file) {
    const info = { size: file.size, kind: 'other', type: 'not a disc image' };
    const head = text(await read(file, 0, 16));
    const packed = CONTAINERS.find(([at, magic]) => head.startsWith(magic, at));
    if (packed) return Object.assign(info, { kind: 'packed', type: packed[2], advice: packed[3] });
    const volume = await read(file, 16 * SECTOR, SECTOR);
    if (volume.length < SECTOR || text(volume.subarray(1, 6)) !== 'CD001') return info;
    Object.assign(info, { kind: 'iso', type: 'ISO', discBytes: u32(volume, 80) * SECTOR });
    try {
      const top = { position: u32(volume, 158) * SECTOR, length: u32(volume, 166) };
      const game = await entry(file, top, 'PSP_GAME');
      const param = game && await entry(file, game, 'PARAM.SFO');
      const values = param ? sfo(await read(file, param.position, Math.min(param.length, 64 * 1024))) : {};
      const id = (values.DISC_ID || '').toUpperCase();
      if (/^[A-Z]{4}\d{5}$/.test(id)) {
        Object.assign(info, { kind: 'psp', id, region: REGIONS[id.slice(0, 4)] || '', version: values.DISC_VERSION || '',
          title: (values.TITLE || '').slice(0, 80) });
      }
    } catch (error) {
      if (error.name === 'NotReadableError') throw error;
      // A damaged directory: it stays an ISO without an ID.
    }
    return info;
  }

  const api = { describe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IsoInfo = api;
})(typeof self !== 'undefined' ? self : this);
