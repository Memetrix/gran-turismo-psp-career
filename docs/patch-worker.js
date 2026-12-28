importScripts('patch-config.js?v=20261228-1', 'vcdiff-stream.js?v=20261223-1', 'iso-info.js?v=20261228-1');

const CHUNK_BYTES = 4 * 1024 * 1024;
// Finished ISOs live in this origin-private folder until the next run; the page never sees the folder itself.
const OUTPUT_FOLDER = 'gtpsp-career-installer';
const STORAGE_FULL = 'Free up space on your device and try again.';
const gigabytes = bytes => (Math.max(0, bytes) / 1e9).toFixed(1);
// The finished ISO is stored by the browser first and then saved by the player: two copies for a while.
const freeSpaceNeeded = size => 'about ' + gigabytes(2 * size) + ' GB free';
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let value = i;
  for (let j = 0; j < 8; j++) value = value & 1 ? (value >>> 1) ^ 0xEDB88320 : value >>> 1;
  CRC_TABLE[i] = value >>> 0;
}

function update(message, percent) {
  self.postMessage({ type: 'progress', message, percent });
}

function crcBytes(bytes, previous) {
  let crc = previous;
  for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 255];
  return crc;
}

function crcHex(crc) {
  return ((crc ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

// The CRC32 of the first n bytes for every n of `sizes`, in one pass. A size past the end counts zeros there: a copy may
// have lost the empty end of the disc or got something after it, and the sum of the exact size still decides.
async function crcAt(file, sizes) {
  const sums = new Map();
  const zeros = new Uint8Array(CHUNK_BYTES);
  let crc = 0xFFFFFFFF;
  let position = 0;
  let last = -1;
  const end = Math.max(...sizes);
  for (const size of [...sizes].sort((a, b) => a - b)) {
    while (position < size) {
      const length = Math.min(CHUNK_BYTES, size - position, position < file.size ? file.size - position : CHUNK_BYTES);
      const bytes = position < file.size ? new Uint8Array(await file.slice(position, position + length).arrayBuffer()) : zeros.subarray(0, length);
      if (bytes.length !== length) throw Object.assign(new Error('Short read'), { name: 'NotReadableError' });
      crc = crcBytes(bytes, crc);
      position += length;
      const percent = Math.floor(position * 100 / end);
      if (percent !== last) update('Checking your ISO… ' + percent + '%', percent);
      last = percent;
    }
    sums.set(size, crcHex(crc));
  }
  return sums;
}

// The file as the patch expects it: exactly `size` bytes, cut or filled with zeros at the end.
function resized(file, size) {
  if (file.size === size) return file;
  return {
    size,
    slice(from, to) {
      return {
        async arrayBuffer() {
          const bytes = new Uint8Array(Math.max(0, Math.min(to, size) - from));
          if (from < file.size) bytes.set(new Uint8Array(await file.slice(from, Math.min(to, size, file.size)).arrayBuffer()));
          return bytes.buffer;
        }
      };
    }
  };
}

const count = bytes => String(bytes).replace(/\B(?=(\d{3})+$)/g, ',') + ' bytes';
const ADJECTIVES = { Europe: 'European', Japan: 'Japanese', Asia: 'Asian', Korea: 'Korean' };
const MISSING_END = 64 * 1024 * 1024; // a copy that lost more than this is a broken one, not a trimmed one

// An error for the player: what happened, one sentence on what to do, and facts for a bug report.
function failure(heading, message, details) {
  return Object.assign(new Error(message), { heading, details });
}

// A refusal that says why, and what is known about the file for a bug report.
function refusal(heading, message, info, sum) {
  const error = failure(heading, message, [['File', info.type], ['Size', count(info.size)]]);
  if (info.id) error.details.push(['Disc', info.id + (info.region ? ', ' + info.region : '') + (info.version ? ', version ' + info.version : '')]);
  if (info.title) error.details.push(['Title', info.title]);
  if (info.discBytes && info.discBytes !== info.size) error.details.push(['Full disc size', count(info.discBytes)]);
  if (sum) error.details.push(['CRC32', sum]);
  const region = CAREER_DISCS[info.id];
  const originals = CAREER_PATCHES.filter(patch => patch.from === 'original' && (!region || patch.region === region));
  for (const patch of originals) {
    error.details.push(['Needed, ' + patch.region, count(patch.inputBytes) + ', CRC32 ' + Object.keys(patch.inputs).join(', ')]);
  }
  return error;
}

// What can be refused without reading the whole file.
function refuseByKind(info) {
  if (info.kind === 'packed') {
    const messages = {
      unpack: 'Turn it back into an ISO' + (/^(CSO|ZSO|DAX)/.test(info.type) ? ' with maxcso' : /^CHD/.test(info.type) ? ' with chdman' : '') + ', then choose that ISO.',
      extract: 'Extract it and choose the ISO inside.',
      store: 'Choose an ISO made from the USA or European disc.',
      patch: 'Choose your game ISO here: the patch downloads by itself.'
    };
    return refusal('This is ' + (/^x/.test(info.type) ? 'an ' : 'a ') + info.type.replace(/ \(.*/, '') + ', not an ISO', messages[info.advice], info);
  }
  if (info.kind === 'other') {
    return refusal('This is not an ISO', 'Choose the ISO of Gran Turismo PSP, USA or Europe.', info);
  }
  if (info.kind === 'iso') {
    return refusal('This is not a PSP game', 'Choose the ISO of Gran Turismo PSP, USA or Europe.', info);
  }
  if (CAREER_DISCS[info.id]) return null;
  if (/gran\s*turismo|グランツーリスモ/i.test(info.title)) {
    return refusal('The ' + (ADJECTIVES[info.region] || info.region || 'chosen') + ' version is not supported', 'Choose the USA (UCUS98632) or European (UCES01245) ISO.', info);
  }
  return refusal('This is another game', 'Choose the ISO of Gran Turismo PSP, USA or Europe.', info);
}

const originalInstead = region => 'Choose your original ' + (ADJECTIVES[region] || region) + ' ISO: your career save carries over.';

function refuseBySum(info, sum) {
  if (info.discBytes > info.size) {
    return refusal('This ISO is incomplete', 'Copy it again or make a new ISO from your disc.', info, sum);
  }
  if (/career/i.test(info.title)) {
    return refusal('This career ISO cannot be updated', originalInstead(CAREER_DISCS[info.id]), info, sum);
  }
  return refusal('The game is right, but the file was changed', 'Choose an unmodified ISO, or send us the details in Discord.', info, sum);
}

// The download has no time limit, only a limit on silence: a slow connection can take as long as it needs. Seconds are
// counted by a timer, so time a phone or laptop spends asleep is not held against the connection.
const SILENCE_LIMIT = 60; // seconds without a single byte, over all attempts
const ATTEMPT_LIMIT = 20; // seconds without a byte before the request is made again
const RETRY_PAUSE = 3000;

function finalError(details) {
  return Object.assign(failure('The patch did not download', 'Reload this page and try again.', details), { final: true });
}

// Fills one buffer of the pinned size. A broken download goes on from the last byte where the server allows it, and
// from the start where it does not. Nothing is decoded before size and SHA-256 match.
async function loadPatch(CAREER_PATCH) {
  const bytes = new Uint8Array(CAREER_PATCH.patchBytes);
  const megabytes = count => (count / 1e6).toFixed(1);
  let offset = 0;
  let shown = '';
  let silent = 0;
  let quiet = 0;
  let resume = true;
  let checkFailed = false;
  let controller = null;

  function show(lost) {
    const percent = Math.floor(offset * 100 / bytes.length);
    const amount = percent + '% (' + megabytes(offset) + ' of ' + megabytes(bytes.length) + ' MB)';
    const text = lost ? 'Connection lost at ' + amount + '. Trying again…' : 'Downloading the patch… ' + amount;
    if (text !== shown) update(text, percent);
    shown = text;
  }

  async function attempt() {
    controller = new AbortController();
    quiet = 0;
    const ranged = resume && offset > 0;
    const response = await fetch(CAREER_PATCH.patchPath, ranged
      ? { signal: controller.signal, cache: 'no-store', headers: { Range: 'bytes=' + offset + '-' } }
      : { signal: controller.signal });
    if (response.status >= 400 && response.status < 500 && ![408, 416, 429].includes(response.status)) {
      throw finalError([['Error', 'HTTP ' + response.status]]);
    }
    if (ranged && response.status === 206) {
      // Only the part that was asked for, of the file that is expected.
      const range = 'bytes ' + offset + '-' + (bytes.length - 1) + '/' + bytes.length;
      if (response.headers.get('Content-Range') !== range) {
        resume = false;
        throw new Error('Unexpected range');
      }
    } else if (response.status === 200) {
      offset = 0;
    } else {
      if (response.status === 416) resume = false;
      throw new Error('HTTP ' + response.status);
    }
    const add = value => {
      if (offset + value.length > bytes.length) throw finalError([['Error', 'the patch is longer than expected']]);
      bytes.set(value, offset);
      offset += value.length;
      silent = quiet = 0;
      show(false);
    };
    if (!response.body) return add(new Uint8Array(await response.arrayBuffer()));
    const reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.length) add(value);
    }
  }

  const timer = setInterval(() => {
    silent++;
    quiet++;
    if (controller && (quiet >= ATTEMPT_LIMIT || silent >= SILENCE_LIMIT)) controller.abort();
  }, 1000);
  try {
    show(false);
    while (true) {
      try {
        await attempt();
      } catch (error) {
        if (error.final) throw error;
      }
      if (controller) controller.abort();
      controller = null;
      if (offset === bytes.length) {
        update('Checking the patch download…');
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        const hex = Array.from(hash, value => value.toString(16).padStart(2, '0')).join('');
        if (hex === CAREER_PATCH.patchSha256) return bytes;
        // Once more from the start: two parts can come from different releases of the page.
        if (checkFailed) throw failure('The patch download failed its check', 'Reload this page and try again.');
        checkFailed = true;
        resume = false;
        offset = 0;
        continue;
      }
      if (silent >= SILENCE_LIMIT) {
        throw failure('The patch download stopped', 'Check your connection and choose your ISO again.',
          [['Downloaded', megabytes(offset) + ' of ' + megabytes(bytes.length) + ' MB']]);
      }
      show(true);
      await new Promise(resolve => setTimeout(resolve, RETRY_PAUSE));
    }
  } finally {
    clearInterval(timer);
  }
}

function opfsSupported() {
  return typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.getDirectory === 'function' &&
    typeof FileSystemFileHandle !== 'undefined' &&
    typeof FileSystemFileHandle.prototype.createSyncAccessHandle === 'function';
}

// Removes finished ISOs from earlier runs. A file still locked by a terminated run is skipped and goes next time.
async function clearOutputFolder(folder) {
  const names = [];
  try {
    for await (const name of folder.keys()) names.push(name);
  } catch (error) {
    return;
  }
  for (const name of names) {
    try {
      await folder.removeEntry(name);
    } catch (error) {
      // Locked or already gone.
    }
  }
}

async function freeStorageBytes() {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    if (typeof quota === 'number' && typeof usage === 'number') return quota - usage;
  } catch (error) {
    // Unknown: let the writes report a full disk.
  }
  return null;
}

// Can the finished ISO go to browser storage? Asked before any work. Returns null, or why it cannot. Without storage
// the whole ISO stays in memory, which closes the page on an iPhone or iPad.
async function storageProblem(size) {
  const noStorage = { heading: 'This tab cannot store the finished ISO',
    message: 'Open this page in a normal, not private tab with ' + freeSpaceNeeded(size) + '.' };
  if (!opfsSupported()) return noStorage;
  try {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle(OUTPUT_FOLDER, { create: true });
    await clearOutputFolder(folder);
    const handle = await (await folder.getFileHandle('probe', { create: true })).createSyncAccessHandle();
    await handle.close();
    await folder.removeEntry('probe');
  } catch (error) {
    return noStorage;
  }
  const free = await freeStorageBytes();
  if (free === null || free >= size) return null;
  return { heading: 'Not enough free space',
    message: 'Free up space or leave private browsing: you need ' + freeSpaceNeeded(size) + '.',
    details: [['Free for this tab', 'about ' + gigabytes(free) + ' GB']] };
}

// Where the finished ISO goes: an origin-private file written at offsets, or, where synchronous file handles are
// missing, a Blob assembled from per-window Blobs so no contiguous buffer is ever larger than one window.
async function openOutput(name, size, blobOnly) {
  if (!blobOnly && opfsSupported()) {
    let folder = null;
    try {
      folder = await (await navigator.storage.getDirectory()).getDirectoryHandle(OUTPUT_FOLDER, { create: true });
    } catch (error) {
      folder = null;
    }
    if (folder) {
      await clearOutputFolder(folder);
      // Too little origin quota for the whole ISO (Chrome grants a share of the free disk, smaller in fresh or private
      // profiles: 0.9 GB in a headless run on 19.12): take the Blob path below instead of refusing the install.
      const free = await freeStorageBytes();
      if (free !== null && free < size) folder = null;
    }
    if (folder) {
      const fileName = name + '.' + Date.now() + '.part';
      let fileHandle = null;
      let handle = null;
      try {
        fileHandle = await folder.getFileHandle(fileName, { create: true });
        handle = await fileHandle.createSyncAccessHandle();
        await handle.truncate(0);
      } catch (error) {
        if (handle) {
          try { await handle.close(); } catch (closeError) { /* ignore */ }
        }
        handle = null;
        try { await folder.removeEntry(fileName); } catch (removeError) { /* ignore */ }
      }
      if (handle) {
        return {
          kind: 'opfs',
          write(bytes, position) {
            let written = 0;
            while (written < bytes.length) {
              const count = handle.write(bytes.subarray(written), { at: position + written });
              if (!(count > 0)) {
                const error = new Error(STORAGE_FULL);
                error.name = 'QuotaExceededError';
                throw error;
              }
              written += count;
            }
          },
          async finish() {
            await handle.flush();
            await handle.close();
            handle = null;
            return fileHandle.getFile();
          },
          async discard() {
            if (handle) {
              try { await handle.close(); } catch (error) { /* ignore */ }
              handle = null;
            }
            try { await folder.removeEntry(fileName); } catch (error) { /* ignore */ }
          }
        };
      }
    }
  }
  let parts = [];
  return {
    kind: 'blob',
    write(bytes) {
      parts.push(new Blob([bytes]));
    },
    async finish() {
      const blob = new Blob(parts, { type: 'application/octet-stream' });
      parts = [];
      return blob;
    },
    async discard() {
      parts = [];
    }
  };
}

async function applyPatch(file, CAREER_PATCH, patchBytes, handheld) {
  let plan;
  try {
    plan = VcdiffStream.scan(patchBytes);
  } catch (error) {
    if (error.name === 'VcdiffError') throw failure('The patch download failed its check', 'Reload this page and try again.');
    throw error;
  }
  const finishedCheckFailed = () => failure('The finished ISO failed its check', 'Try again with an unmodified ' + (ADJECTIVES[CAREER_PATCH.region] || CAREER_PATCH.region) + ' ISO.');
  if (plan.targetSize !== CAREER_PATCH.outputBytes) throw finishedCheckFailed();

  // A private or guest window can report more origin storage than it lets a page write; the first full write then
  // throws QuotaExceededError. Start over once with the in-memory Blob output instead of stopping the install; not on
  // an iPhone or iPad, which closes a page that holds the whole ISO.
  try {
    return await applyTo(false);
  } catch (error) {
    if (handheld || error.name !== 'QuotaExceededError' || error.storage !== 'opfs') throw error;
    return await applyTo(true);
  }

  async function applyTo(blobOnly) {
    const output = await openOutput(CAREER_PATCH.outputName, CAREER_PATCH.outputBytes, blobOnly);
    try {
      update(CAREER_PATCH.from === 'release' ? 'Updating your ISO…' : 'Applying the patch…', 0);
      let crc = 0xFFFFFFFF;
      let written = 0;
      let last = 0;
      const readSource = async (position, length) => new Uint8Array(await file.slice(position, position + length).arrayBuffer());
      const onWindow = (bytes, position) => {
        crc = crcBytes(bytes, crc);
        output.write(bytes, position);
        written += bytes.length;
        const percent = Math.floor(written * 100 / CAREER_PATCH.outputBytes);
        if (percent !== last) update(CAREER_PATCH.from === 'release' ? 'Updating your ISO…' : 'Applying the patch…', percent);
        last = percent;
      };
      try {
        await VcdiffStream.apply(patchBytes, plan, readSource, onWindow, { validate: true });
      } catch (error) {
        if (error.name === 'VcdiffError') throw finishedCheckFailed();
        throw error;
      }
      update('Checking the finished ISO… 100%', 100);
      if (written !== CAREER_PATCH.outputBytes || crcHex(crc) !== CAREER_PATCH.outputCrc32) throw finishedCheckFailed();
      const result = await output.finish();
      if (result.size !== CAREER_PATCH.outputBytes) {
        // Every byte was right when it was written, but the browser kept less (Chrome's private window: a file of 256 MB
        // to 1 GB, and no error).
        const error = new Error(STORAGE_FULL);
        error.name = 'QuotaExceededError';
        throw error;
      }
      return { result, storage: output.kind };
    } catch (error) {
      await output.discard();
      if (error && error.name === 'QuotaExceededError') error.storage = output.kind;
      throw error;
    }
  }
}

self.onmessage = async ({ data }) => {
  try {
    const file = data.file;
    if (!(file instanceof File)) throw failure('This is not an ISO', 'Choose the ISO of Gran Turismo PSP, USA or Europe.');
    const info = await IsoInfo.describe(file);
    const refused = refuseByKind(info);
    if (refused) throw refused;
    const region = CAREER_DISCS[info.id];
    const candidates = CAREER_PATCHES.filter(patch => patch.region === region);
    const old = CAREER_OLD_RELEASES.filter(release => release.region === region);
    const near = [...candidates.flatMap(patch => [patch.inputBytes, patch.outputBytes]), ...old.map(release => release.bytes)]
      .filter(size => size - file.size <= MISSING_END);
    const targets = candidates.filter(patch => near.includes(patch.inputBytes)).map(patch => patch.outputBytes);
    const problem = targets.length ? await storageProblem(Math.max(...targets)) : null;
    if (problem && data.handheld) {
      self.postMessage({ type: 'error', heading: problem.heading, message: problem.message, details: problem.details });
      return;
    }
    // The sum of the file as it is comes along for the message when nothing fits.
    const sums = await crcAt(file, new Set([...near, file.size]));
    const oldRelease = old.find(release => release.crc32 === sums.get(release.bytes));
    if (oldRelease) {
      throw failure('Career ' + oldRelease.version + ' cannot be updated', originalInstead(oldRelease.region));
    }
    const finished = candidates.find(patch => patch.outputCrc32 === sums.get(patch.outputBytes));
    if (finished) {
      self.postMessage({ type: 'already-patched', version: finished.version, region: finished.region });
      return;
    }
    const CAREER_PATCH = candidates.find(patch => sums.has(patch.inputBytes) &&
      Object.prototype.hasOwnProperty.call(patch.inputs, sums.get(patch.inputBytes))) || null;
    if (!CAREER_PATCH) throw refuseBySum(info, sums.get(file.size));
    if (problem) self.postMessage({ type: 'note', message: 'If this fails, open the page in a normal, not private tab with ' + freeSpaceNeeded(CAREER_PATCH.outputBytes) + '.' });
    update('Detected: ' + CAREER_PATCH.inputs[sums.get(CAREER_PATCH.inputBytes)] + '.');
    const patchBytes = await loadPatch(CAREER_PATCH);
    const { result, storage } = await applyPatch(resized(file, CAREER_PATCH.inputBytes), CAREER_PATCH, patchBytes, data.handheld);
    self.postMessage({ type: 'ready', file: result, storage, name: CAREER_PATCH.outputName, version: CAREER_PATCH.version,
      update: CAREER_PATCH.from === 'release' });
  } catch (error) {
    // Errors made here carry a heading. The rest come from the browser: their own text goes to the details.
    let { heading, message, details } = error;
    if (!heading) {
      [heading, message] = ['The browser could not finish', 'Reload this page and try again.'];
      if (error instanceof RangeError) [heading, message] = ['The browser ran out of memory', 'Close other tabs and apps, then try again.'];
      if (error.name === 'NotReadableError') [heading, message] = ['This file could not be read', 'Copy it to your device and choose it again.'];
      if (error.name === 'QuotaExceededError') [heading, message] = ['Not enough free space', STORAGE_FULL];
      if (error instanceof TypeError) [heading, message] = ['Could not read the ISO or get the patch', 'Check your connection and try again.'];
      details = [['Error', error.name + ': ' + error.message]];
    }
    self.postMessage({ type: 'error', heading, message, details });
  }
};
