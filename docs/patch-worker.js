importScripts('patch-config.js?v=20261223-1', 'vcdiff-stream.js?v=20261223-1');

const CHUNK_BYTES = 4 * 1024 * 1024;
// Finished ISOs live in this origin-private folder until the next run; the page never sees the folder itself.
const OUTPUT_FOLDER = 'gtpsp-career-installer';
const STORAGE_FULL = 'Your device ran out of free storage while saving the finished ISO. Free up space and try again.';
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

async function fileCrc(file) {
  let crc = 0xFFFFFFFF;
  let last = -1;
  for (let offset = 0; offset < file.size; offset += CHUNK_BYTES) {
    const bytes = new Uint8Array(await file.slice(offset, offset + CHUNK_BYTES).arrayBuffer());
    crc = crcBytes(bytes, crc);
    const percent = Math.round(Math.min(file.size, offset + bytes.length) * 100 / file.size);
    if (percent !== last) update('Checking your ISO… ' + percent + '%', percent);
    last = percent;
  }
  return crcHex(crc);
}

// Every entry whose source ISO (inputBytes) or finished ISO (outputBytes) has this size. An original disc and an ISO
// from an earlier career release can share a size with another entry, so the CRC32 decides.
function patchesForSize(size) {
  return CAREER_PATCHES.filter(patch => patch.inputBytes === size || patch.outputBytes === size);
}

async function loadPatch(CAREER_PATCH) {
  update('Downloading the career patch…', 0);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 180000);
  try {
    const response = await fetch(CAREER_PATCH.patchPath, { signal: controller.signal });
    if (!response.ok) throw new Error('Could not download the career patch. Check your connection and try again.');
    // Pin both release size and SHA-256 before decoding any downloaded bytes.
    const bytes = new Uint8Array(CAREER_PATCH.patchBytes);
    if (response.body) {
      const reader = response.body.getReader();
      let offset = 0;
      let last = -1;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (offset + value.length > bytes.length) throw new Error('The patch download was not valid. Please try again.');
        bytes.set(value, offset);
        offset += value.length;
        const percent = Math.floor(offset * 100 / bytes.length);
        if (percent !== last) update('Downloading the career patch… ' + percent + '%', percent);
        last = percent;
      }
      if (offset !== bytes.length) throw new Error('The patch download was incomplete. Please try again.');
    } else {
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength !== bytes.length) throw new Error('The patch download was incomplete. Please try again.');
      bytes.set(new Uint8Array(buffer));
    }
    update('Checking the patch download…');
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hex = Array.from(hash, value => value.toString(16).padStart(2, '0')).join('');
    if (hex !== CAREER_PATCH.patchSha256) throw new Error('The patch download failed its check. Please try again.');
    return bytes;
  } finally {
    clearTimeout(timeout);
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
  const noStorage = { heading: 'Open this page in a normal tab',
    message: 'This tab can’t store the finished ISO, most likely because it is private. Open the page in a normal, not private tab. You need ' + freeSpaceNeeded(size) + '.' };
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
    message: 'You need ' + freeSpaceNeeded(size) + ', and this tab can use about ' + gigabytes(free) +
      ' GB. Free up space and try again. If this is a private tab, open the page in a normal one.' };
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
    if (error.name === 'VcdiffError') throw new Error('The patch download failed its check. Please try again.');
    throw error;
  }
  const finishedCheckFailed = () => new Error('The finished ISO failed its check. Please retry with an unmodified copy of your ' + CAREER_PATCH.region + ' ISO.');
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
      update(CAREER_PATCH.from === 'release' ? 'Updating your career ISO… Keep this page open.' : 'Applying the career patch… Keep this page open.', 0);
      let crc = 0xFFFFFFFF;
      let written = 0;
      let last = 0;
      const readSource = async (position, length) => new Uint8Array(await file.slice(position, position + length).arrayBuffer());
      const onWindow = (bytes, position) => {
        crc = crcBytes(bytes, crc);
        output.write(bytes, position);
        written += bytes.length;
        const percent = Math.floor(written * 100 / CAREER_PATCH.outputBytes);
        if (percent !== last) update(CAREER_PATCH.from === 'release' ? 'Updating your career ISO… Keep this page open.' : 'Applying the career patch… Keep this page open.', percent);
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
      if (result.size !== CAREER_PATCH.outputBytes) throw finishedCheckFailed();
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
    const candidates = file instanceof File ? patchesForSize(file.size) : [];
    const old = file instanceof File ? CAREER_OLD_RELEASES.filter(release => release.bytes === file.size) : [];
    if (!candidates.length && !old.length) {
      throw new Error('Choose an unmodified Gran Turismo PSP ISO (USA or Europe) or an ISO made with an earlier Career release.');
    }
    const targets = candidates.filter(patch => patch.inputBytes === file.size).map(patch => patch.outputBytes);
    const problem = targets.length ? await storageProblem(Math.max(...targets)) : null;
    if (problem && data.handheld) {
      self.postMessage({ type: 'error', heading: problem.heading, message: problem.message });
      return;
    }
    if (problem) self.postMessage({ type: 'note', message: problem.message + ' A computer with enough memory can still finish here, so you can wait.' });
    const checksum = await fileCrc(file);
    const oldRelease = old.find(release => release.crc32 === checksum);
    if (oldRelease) {
      throw new Error('This is the Career ' + oldRelease.version + ' ISO (' + oldRelease.region + '). It stores the game data ' +
        'differently, so it cannot be updated with a small patch. Choose your original ' + oldRelease.region +
        ' Gran Turismo PSP ISO instead. Your career save carries over.');
    }
    const finished = candidates.find(patch => patch.outputBytes === file.size && patch.outputCrc32 === checksum);
    if (finished) {
      self.postMessage({ type: 'already-patched', version: finished.version, region: finished.region });
      return;
    }
    const CAREER_PATCH = candidates.find(patch => patch.inputBytes === file.size &&
      Object.prototype.hasOwnProperty.call(patch.inputs, checksum)) || null;
    if (!CAREER_PATCH) {
      throw new Error('This ISO is not supported (CRC32 ' + checksum + '). Choose an unmodified ' + (candidates[0] || old[0]).region +
        ' ISO or an ISO made with an earlier Career release, without other changes.');
    }
    update('Detected: ' + CAREER_PATCH.inputs[checksum] + '.');
    const patchBytes = await loadPatch(CAREER_PATCH);
    const { result, storage } = await applyPatch(file, CAREER_PATCH, patchBytes, data.handheld);
    self.postMessage({ type: 'ready', file: result, storage, name: CAREER_PATCH.outputName, version: CAREER_PATCH.version,
      update: CAREER_PATCH.from === 'release' });
  } catch (error) {
    let message = error.message || 'Could not finish the patch. Please try again.';
    if (error.name === 'AbortError') message = 'The patch download timed out. Check your connection and try again.';
    if (error instanceof RangeError) message = 'The browser ran out of memory. Close other apps and try again, or use the manual installation guide.';
    if (error.name === 'NotReadableError') message = 'Could not read this ISO. Copy it to your device’s storage and try again.';
    if (error.name === 'QuotaExceededError') message = STORAGE_FULL;
    if (error instanceof TypeError) message = 'Could not read the ISO or download the patch. Check your connection and try again.';
    self.postMessage({ type: 'error', message });
  }
};
