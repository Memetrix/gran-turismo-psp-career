(() => {
  const main = document.querySelector('main');
  const pick = document.querySelector('.pick');
  const pickText = document.getElementById('pick-text');
  const input = document.getElementById('iso');
  const progress = document.getElementById('progress');
  const status = document.getElementById('status');
  const result = document.getElementById('result');
  const title = document.getElementById('result-title');
  const description = document.getElementById('result-text');
  const save = document.getElementById('save-iso');
  const cancel = document.getElementById('cancel');
  const note = document.getElementById('note');
  const details = document.getElementById('details');
  const more = document.getElementById('more');
  const facts = document.getElementById('facts');
  const copy = document.getElementById('copy');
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

  // start, building, done or error: the style sheet shows what belongs to it. The button with the keyboard focus can be
  // gone after that, so the focus goes to the next one.
  function show(state) {
    const lost = document.activeElement === document.body && (state === 'building' || main.dataset.state === 'building');
    const focused = lost || document.activeElement === input || document.activeElement === cancel;
    main.dataset.state = state;
    pickText.textContent = state === 'done' || state === 'error' ? 'Choose another ISO' : 'Choose ISO';
    if (focused) (state === 'building' ? cancel : save.hidden ? input : save).focus({ preventScroll: true });
  }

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

  // What the worker read from a refused file, for the player to compare and to paste into a bug report.
  function showResult(state, heading, message, found) {
    title.textContent = heading;
    description.textContent = message;
    facts.replaceChildren(...(found || []).flatMap(([name, value]) => {
      const term = document.createElement('dt');
      const text = document.createElement('dd');
      term.textContent = name;
      text.textContent = value;
      return [term, text];
    }));
    details.hidden = !found;
    more.open = false;
    copy.textContent = 'Copy details';
    result.hidden = false;
    status.textContent = heading + '. ' + message;
    show(state);
  }

  function fail(heading, message, found) {
    stop();
    clearDownload();
    showResult('error', heading, message, found);
  }

  cancel.addEventListener('click', () => {
    stop();
    clearDownload();
    result.hidden = true;
    status.textContent = 'Cancelled.';
    show('start');
  });

  copy.addEventListener('click', async () => {
    const lines = Array.from(facts.querySelectorAll('dt'), term => term.textContent + ': ' + term.nextElementSibling.textContent);
    try {
      await navigator.clipboard.writeText('GT PSP Career installer 1.2\n' + title.textContent + '\n' + lines.join('\n'));
      copy.textContent = 'Copied';
    } catch (error) {
      // No access to the clipboard: select the text, so the player can copy it by hand.
      more.open = true;
      window.getSelection().selectAllChildren(facts);
      copy.textContent = 'Selected. Copy it by hand';
    }
  });

  function startSelectedFile() {
    if (worker) return;
    const file = input.files && input.files[0];
    if (!file) return;
    stop(false);
    clearDownload();
    result.hidden = true;
    if (typeof Worker !== 'function' || !window.crypto || !window.crypto.subtle) {
      fail('This browser is too old', 'Update your browser or install by hand, see below.');
      return;
    }
    input.disabled = true;
    cancel.hidden = false;
    progress.hidden = false;
    progress.value = 0;
    status.textContent = 'Checking your ISO…';
    show('building');
    let current;
    try {
      current = new Worker('patch-worker.js?v=20261228-2');
    } catch (error) {
      fail('The installer could not start', 'Try another browser or install by hand, see below.');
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
        showResult('done', 'This is the finished ' + data.version + ' ISO (' + data.region + ')', 'Open it in PPSSPP or copy it to the ISO folder of your PSP.');
      } else if (data.type === 'ready') {
        // data.file is a disk-backed File (origin-private storage) or a Blob of per-window parts, never one big buffer.
        stop(false);
        try {
          outputUrl = URL.createObjectURL(data.file);
          save.href = outputUrl;
          save.download = data.name;
          save.hidden = false;
          showResult('done', data.update ? 'Your career ISO is updated to ' + data.version : 'Your career ISO is ready', 'Save it, then open it in PPSSPP or copy it to the ISO folder of your PSP' + (data.update ? ' in place of the old one.' : '.'));
        } catch (error) {
          fail('The browser could not finish', 'Close other tabs and apps, then try again.');
        }
      } else if (data.type === 'note') {
        note.textContent = data.message;
        note.hidden = false;
      } else if (data.type === 'error') {
        fail(data.heading, data.message, data.details);
      }
    };
    current.onerror = (event) => {
      event.preventDefault();
      if (worker === current) fail('The browser could not finish', 'Close other tabs and apps, then try again.');
    };
    try {
      current.postMessage({ file, handheld });
    } catch (error) {
      fail('This file could not be read', 'Copy it to your device and choose it again.');
    }
  }

  if (typeof CAREER_PATCHES === 'undefined' || !CAREER_PATCHES.length) {
    fail('The installer could not load', 'Reload this page.');
    input.disabled = true;
    return;
  }
  input.addEventListener('change', startSelectedFile);
  // A file dropped anywhere on the page counts. While the patch runs, a drop must not open the file in place of the page.
  window.addEventListener('dragover', event => {
    event.preventDefault();
    pick.classList.toggle('over', !worker);
  });
  window.addEventListener('dragleave', () => pick.classList.remove('over'));
  window.addEventListener('drop', event => {
    event.preventDefault();
    pick.classList.remove('over');
    if (worker || !event.dataTransfer.files.length) return;
    input.files = event.dataTransfer.files;
    startSelectedFile();
  });
  window.addEventListener('pagehide', () => mark(false));
  // Mobile browsers can restore a selection without firing another change event.
  window.addEventListener('pageshow', () => {
    if (worker) mark(true);
    if (!worker && result.hidden) startSelectedFile();
  });
  input.disabled = false;
  if (crashed) {
    // Not started again by itself: a restored selection would close the page over and over.
    clearStoredOutput();
    showResult('error', 'The browser closed this page while it worked', 'Close other tabs and apps, use a normal, not private tab, and choose your ISO again.');
  } else if (input.files && input.files[0]) startSelectedFile();
  else clearStoredOutput();
})();
