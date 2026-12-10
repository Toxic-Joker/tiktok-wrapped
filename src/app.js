/* app.js — file loading, year picker, wiring. */
(function (TTW) {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const drop = $('drop'), input = $('file'), ready = $('ready'), yearsEl = $('years'), errEl = $('error');
  const tzOffset = -new Date().getTimezoneOffset();
  let raw = null, year = null;

  function showError(msg) { errEl.textContent = msg; errEl.hidden = !msg; }
  function setDrop(title, sub, state) {
    $('drop-title').textContent = title;
    $('drop-sub').textContent = sub;
    drop.classList.remove('busy', 'done');
    if (state) drop.classList.add(state);
  }

  async function load(file) {
    if (!file) return;
    showError('');
    ready.hidden = true;
    if (/\.zip$/i.test(file.name)) {
      showError('That is the zip file. Unzip it first, then drop user_data_tiktok.json.');
      return;
    }
    setDrop(`Reading ${file.name}…`, `${(file.size / 1048576).toFixed(1)} MB, in this tab only`, 'busy');
    try {
      const text = await file.text();
      await new Promise((r) => setTimeout(r, 30)); // let the busy state paint
      let parsed;
      try { parsed = JSON.parse(text); } catch {
        throw new Error('This file is not valid JSON. Request your data again with the JSON format (not TXT).');
      }
      const years = TTW.availableYears(parsed, tzOffset);
      if (!years.length) throw new Error('No dated activity found. Is this the TikTok export (user_data_tiktok.json)?');
      raw = parsed;
      year = years[0];
      renderYears(years);
      setDrop(`Loaded ${file.name}`, 'Pick a year, then hit play. Drop another file to replace it.', 'done');
      ready.hidden = false;
      $('play').focus();
    } catch (e) {
      raw = null;
      setDrop('Drop user_data_tiktok.json here', 'or click to choose the file');
      showError(e.message || String(e));
    }
  }

  function renderYears(years) {
    yearsEl.replaceChildren(...years.map((y) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'year'; b.textContent = y;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(y === year));
      b.onclick = () => { year = y; yearsEl.querySelectorAll('.year').forEach((x) => x.setAttribute('aria-checked', String(+x.textContent === y))); };
      return b;
    }));
  }

  $('play').onclick = () => {
    if (!raw) return;
    try {
      const st = TTW.analyze(raw, { year, tzOffset });
      TTW.play(st, { onClose: () => $('play').focus() });
    } catch (e) { showError(e.message || String(e)); }
  };

  input.onchange = () => load(input.files[0]);
  drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } };
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => load(e.dataTransfer.files[0]));
  // Dropping anywhere on the page works too; never let the browser navigate to the file.
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => { e.preventDefault(); if (!drop.contains(e.target)) load(e.dataTransfer.files[0]); });
})(window.TTW);
