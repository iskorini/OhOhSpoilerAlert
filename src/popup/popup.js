/**
 * Popup della toolbar: interruttore globale e contatore dei video oscurati
 * nella scheda attiva (chiesto al content script via messaggio).
 */
(function () {
  'use strict';

  const OSA = globalThis.OSA;
  const REFRESH_MS = 1000;

  const $enabled = document.getElementById('enabled');
  const $blurred = document.getElementById('blurred');
  const $note = document.getElementById('note');

  function setNote(text) {
    $note.textContent = text || '';
  }

  /** Chiede le statistiche al content script della scheda attiva. */
  async function refreshStats() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // L'URL è visibile solo per le schede YouTube (host permission): per le
    // altre è undefined, ed è proprio quello che ci serve sapere.
    if (!tab || !tab.url || !tab.url.startsWith('https://www.youtube.com/')) {
      $blurred.textContent = '–';
      setNote('Apri YouTube per vedere il contatore.');
      return;
    }

    try {
      const stats = await chrome.tabs.sendMessage(tab.id, { type: 'osa:getStats' });
      if (!stats) throw new Error('nessuna risposta');

      $blurred.textContent = stats.enabled ? String(stats.blurred) : '–';

      const notes = [];
      if (!stats.enabled) notes.push('Protezione disattivata.');
      else if (stats.excludedPage) notes.push('Risultati di ricerca: qui non filtro nulla.');
      if (stats.enabled && stats.revealed) notes.push(`${stats.revealed} rivelati da te.`);
      if (stats.enabled && stats.autoplayDisabled) notes.push('Autoplay disattivato da OhOhSpoilerAlert.');
      setNote(notes.join(' '));
    } catch (_e) {
      // Il content script non c'è: tipicamente la scheda era aperta prima
      // dell'installazione o del ricaricamento dell'estensione.
      $blurred.textContent = '–';
      setNote('Ricarica la scheda di YouTube per attivare l’estensione.');
    }
  }

  async function init() {
    const settings = await OSA.loadSettings();
    $enabled.checked = settings.enabled;

    $enabled.addEventListener('change', async () => {
      await OSA.saveSettings({ enabled: $enabled.checked });
      // Il content script reagisce da solo a chrome.storage.onChanged.
      setTimeout(refreshStats, 200);
    });

    document.getElementById('open-options').addEventListener('click', () => {
      chrome.runtime.openOptionsPage();
      window.close();
    });

    refreshStats();
    setInterval(refreshStats, REFRESH_MS);
  }

  init();
})();
