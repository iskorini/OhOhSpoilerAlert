/**
 * Pagina opzioni: modifica delle liste salvate in chrome.storage.sync.
 * Il content script ascolta chrome.storage.onChanged, quindi le modifiche
 * arrivano su YouTube senza ricaricare la pagina.
 */
(function () {
  'use strict';

  const OSA = globalThis.OSA;

  const $form = document.getElementById('form');
  const $enabled = document.getElementById('enabled');
  const $status = document.getElementById('status');
  const $testTitle = document.getElementById('test-title');
  const $testChannel = document.getElementById('test-channel');
  const $testResult = document.getElementById('test-result');

  /** Ogni lista ha una textarea con id uguale alla chiave. */
  const fields = Object.fromEntries(OSA.LIST_KEYS.map((key) => [key, document.getElementById(key)]));

  let dirty = false;

  function setStatus(text, isError = false) {
    $status.textContent = text;
    $status.classList.toggle('error', isError);
  }

  function linesOf(textarea) {
    return OSA.cleanList(textarea.value.split(/\r?\n/));
  }

  function fillForm(settings) {
    $enabled.checked = settings.enabled;
    for (const key of OSA.LIST_KEYS) fields[key].value = settings[key].join('\n');
    dirty = false;
    updateTest();
  }

  /** Legge il form; converte gli URL della whitelist in ID e segnala le righe non valide. */
  function readForm() {
    const data = {};
    for (const key of OSA.LIST_KEYS) data[key] = linesOf(fields[key]);

    const ids = [];
    const invalid = [];
    for (const line of data.whitelistVideoIds) {
      const id = OSA.extractVideoId(line);
      if (id) ids.push(id);
      else invalid.push(line);
    }
    data.whitelistVideoIds = OSA.cleanList(ids);
    return { data, invalid };
  }

  async function save() {
    const { data, invalid } = readForm();
    try {
      await OSA.saveSettings(data);
      fillForm({ ...data, enabled: $enabled.checked });
      if (invalid.length) {
        setStatus(`Salvato. Righe ignorate nella whitelist ID (non riconosciute): ${invalid.join(', ')}`, true);
      } else {
        setStatus(`Salvato alle ${new Date().toLocaleTimeString('it-IT')}.`);
      }
    } catch (e) {
      // Es. quota di chrome.storage.sync superata (circa 8 KB per lista).
      setStatus(`Errore nel salvataggio: ${e.message}`, true);
    }
  }

  async function resetDefaults() {
    if (!confirm('Ripristinare le liste predefinite? Le tue modifiche andranno perse.')) return;
    const defaults = {};
    for (const key of OSA.LIST_KEYS) defaults[key] = OSA.DEFAULT_SETTINGS[key].slice();
    await OSA.saveSettings(defaults);
    fillForm({ ...defaults, enabled: $enabled.checked });
    setStatus('Liste predefinite ripristinate.');
  }

  /** Box di prova: valuta il titolo con le liste attualmente nel form. */
  function updateTest() {
    const title = $testTitle.value.trim();
    if (!title) {
      $testResult.textContent = '';
      $testResult.className = 'test-result';
      return;
    }
    const detector = OSA.createDetector({ enabled: true, ...readForm().data });
    const result = detector.evaluate({ title, channel: $testChannel.value.trim() });
    const reasons = {
      keyword: 'parola chiave forte',
      context: 'parola contestuale + termine GTA/Rockstar',
      channel: 'canale bloccato',
      'whitelist-word': 'whitelist',
      'whitelist-id': 'whitelist',
      none: 'nessuna corrispondenza'
    };
    $testResult.textContent = result.suspicious
      ? `🔒 Verrebbe oscurato (${reasons[result.reason]}).`
      : `✅ Non verrebbe oscurato (${reasons[result.reason]}).`;
    $testResult.className = 'test-result ' + (result.suspicious ? 'bad' : 'good');
  }

  async function init() {
    fillForm(await OSA.loadSettings());

    $form.addEventListener('submit', (e) => {
      e.preventDefault();
      save();
    });
    document.getElementById('reset').addEventListener('click', resetDefaults);

    // Ctrl+S salva.
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save();
      }
    });

    $form.addEventListener('input', () => {
      dirty = true;
      setStatus('Modifiche non salvate.');
      updateTest();
    });
    $testTitle.addEventListener('input', updateTest);
    $testChannel.addEventListener('input', updateTest);

    // L'interruttore si salva subito, come nel popup.
    $enabled.addEventListener('change', () => OSA.saveSettings({ enabled: $enabled.checked }));

    // Allinea la pagina se le impostazioni cambiano altrove (es. dal popup).
    chrome.storage.onChanged.addListener(async (changes, area) => {
      if (area !== 'sync') return;
      const fresh = await OSA.loadSettings();
      if ('enabled' in changes) $enabled.checked = fresh.enabled;
      const listsChanged = OSA.LIST_KEYS.some((key) => key in changes);
      if (listsChanged && !dirty) fillForm(fresh);
    });

    window.addEventListener('beforeunload', (e) => {
      if (dirty) e.preventDefault();
    });
  }

  init();
})();
