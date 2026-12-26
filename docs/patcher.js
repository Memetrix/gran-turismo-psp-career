(() => {
  const input = document.getElementById('iso');
  const progress = document.getElementById('progress');
  const status = document.getElementById('status');
  const result = document.getElementById('result');
  const title = document.getElementById('result-title');
  const description = document.getElementById('result-text');
  const save = document.getElementById('save-iso');
  const cancel = document.getElementById('cancel');
  const note = document.getElementById('note');
  // An iPhone or iPad closes a page that takes too much memory and loads it again, with no error to catch. The mark is
  // still there after that; a page that was left or reloaded by the player removes it.
  const RUNNING = 'gtpsp-installer-running';
  const handheld = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  function mark(running) {
    try {
      if (running) sessionStorage.setItem(RUNNING, '1');
      else sessionStorage.removeItem(RUNNING);
    } catch (error) {
      // No session storage: only the message after a crash is lost.
    }
  }
  let crashed = false;
  try { crashed = sessionStorage.getItem(RUNNING) === '1'; } catch (error) { /* as above */ }
  mark(false);
  // Must match OUTPUT_FOLDER in patch-worker.js.
  const OUTPUT_FOLDER = 'gtpsp-career-installer';
  let worker = null;
  let outputUrl = null;

  function stop(resetInput = true) {
    if (worker) worker.terminate();
    worker = null;
    mark(false);
    note.hidden = true;
    input.disabled = false;
    cancel.hidden = true;
    progress.hidden = true;
    if (resetInput) input.value = '';
  }

  function clearDownload() {
    save.hidden = true;
    save.removeAttribute('href');
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    outputUrl = null;
  }

  // A finished ISO from an earlier visit is no longer offered for download, so its storage can go. Runs only while
  // no worker exists; each worker also clears the folder before it writes.
  function clearStoredOutput() {
    try {
      if (!navigator.storage || typeof navigator.storage.getDirectory !== 'function') return;
      navigator.storage.getDirectory()
        .then(root => root.removeEntry(OUTPUT_FOLDER, { recursive: true }))
        .catch(() => {});
    } catch (error) {
      // Storage is unavailable; nothing was stored.
    }
  }

  function showResult(heading, message) {
    title.textContent = heading;
    description.textContent = message;
    result.hidden = false;
  }

  function fail(message, heading) {
    stop();
    clearDownload();
    status.textContent = 'Installation stopped.';
    showResult(heading || 'Could not finish', message);
  }

  cancel.addEventListener('click', () => {
    stop();
    clearDownload();
    result.hidden = true;
    status.textContent = 'Cancelled. You can choose an ISO to try again.';
  });

  function startSelectedFile() {
    if (worker) return;
    const file = input.files && input.files[0];
    if (!file) return;
    stop(false);
    clearDownload();
    result.hidden = true;
    if (!CAREER_PATCHES.some(patch => file.size === patch.inputBytes || file.size === patch.outputBytes) &&
        !CAREER_OLD_RELEASES.some(release => file.size === release.bytes)) {
      status.textContent = 'This ISO is not supported.';
      showResult('Choose a supported ISO', 'Use an unmodified Gran Turismo PSP ISO, USA or Europe, or an ISO you made with an earlier Career release. Extract CHD, CSO or ZIP files to a plain ISO first.');
      return;
    }
    if (typeof Worker !== 'function' || !window.crypto || !window.crypto.subtle) {
      fail('This browser does not support the installer. Update your browser or use the manual installation guide below.');
      return;
    }
    input.disabled = true;
    cancel.hidden = false;
    progress.hidden = false;
    progress.value = 0;
    status.textContent = 'Checking your ISO…';
    let current;
    try {
      current = new Worker('patch-worker.js?v=20261226-1');
    } catch (error) {
      fail('This browser could not start the installer. Try another browser or use the manual installation guide.');
      return;
    }
    worker = current;
    mark(true);
    current.onmessage = ({ data }) => {
      if (worker !== current) return;
      if (data.type === 'progress') {
        status.textContent = data.message;
        if (typeof data.percent === 'number') progress.value = data.percent;
        else progress.removeAttribute('value');
      } else if (data.type === 'already-patched') {
        stop(false);
        status.textContent = 'Check complete.';
        showResult('This is the finished ' + data.version + ' ISO (' + data.region + ')', 'Your file is ready to play. Open it in PPSSPP or copy it to your PSP’s ISO folder.');
      } else if (data.type === 'ready') {
        // data.file is a disk-backed File (origin-private storage) or a Blob of per-window parts, never one big buffer.
        stop(false);
        try {
          outputUrl = URL.createObjectURL(data.file);
          save.href = outputUrl;
          save.download = data.name;
          save.hidden = false;
          status.textContent = 'Patch applied and checked.';
          showResult(data.update ? 'Your career ISO is updated to ' + data.version : 'Your career ISO is ready', 'Save the ISO below, then open it in PPSSPP or copy it to your PSP’s ISO folder' + (data.update ? ' in place of the old one. Your career save carries over.' : '.'));
        } catch (error) {
          fail('The browser could not prepare the download. Close other apps and try again, or use the manual installation guide.');
        }
      } else if (data.type === 'note') {
        note.textContent = data.message;
        note.hidden = false;
      } else if (data.type === 'error') {
        fail(data.message, data.heading);
      }
    };
    current.onerror = (event) => {
      event.preventDefault();
      if (worker === current) fail('The browser could not finish the patch. Close other apps and try again, or use the manual installation guide.');
    };
    try {
      current.postMessage({ file, handheld });
    } catch (error) {
      fail('Could not read this ISO. Select a file from your device’s storage and try again.');
    }
  }

  if (typeof CAREER_PATCHES === 'undefined' || !CAREER_PATCHES.length) {
    fail('The installer could not load. Reload this page or use the manual installation guide below.');
    input.disabled = true;
    return;
  }
  input.addEventListener('change', startSelectedFile);
  window.addEventListener('pagehide', () => mark(false));
  // Mobile browsers can restore a selection without firing another change event.
  window.addEventListener('pageshow', () => {
    if (worker) mark(true);
    if (!worker && result.hidden) startSelectedFile();
  });
  status.textContent = 'No file selected.';
  input.disabled = false;
  if (crashed) {
    // Not started again by itself: a restored selection would close the page over and over.
    clearStoredOutput();
    showResult('The browser closed this page while it worked', 'Most likely the device ran out of memory. Close other tabs and apps, make sure this is a normal, not private tab, and choose your ISO again.');
  } else if (input.files && input.files[0]) startSelectedFile();
  else clearStoredOutput();
})();
