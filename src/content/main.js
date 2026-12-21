/**
 * Content script principale: orchestra scansione, oscuramento e messaggi.
 *
 * Flusso:
 *   1. carica le impostazioni da chrome.storage.sync e crea il rilevatore;
 *   2. un MutationObserver segnala i cambiamenti del DOM; le scansioni vengono
 *      raggruppate (al massimo una ogni SCAN_MIN_INTERVAL_MS);
 *   3. ogni scansione cerca le card delle zone attive nella pagina corrente,
 *      le valuta e oscura quelle sospette;
 *   4. "yt-navigate-finish" (navigazione interna della SPA) forza una scansione;
 *   5. le modifiche alle impostazioni vengono applicate al volo.
 */
(function () {
  'use strict';

  const OSA = globalThis.OSA;
  if (!OSA || !OSA.SELECTORS || globalThis.__osaContentLoaded) return;
  globalThis.__osaContentLoaded = true;

  const S = OSA.SELECTORS;
  const { queryFirst, textOf, isVisible } = OSA.dom;
  const LOG = '[OhOhSpoilerAlert]';

  /** Intervallo minimo tra due scansioni (throttling). */
  const SCAN_MIN_INTERVAL_MS = 150;

  const state = {
    enabled: false,
    detector: null,
    zones: [],
    /** Card rivelate dall'utente in questa scheda (chiave: ID video o titolo normalizzato). */
    revealed: new Set(),
    timer: null,
    lastScan: 0
  };

  // ---------------------------------------------------------------------------
  // Preparazione selettori
  // ---------------------------------------------------------------------------

  function isValidSelector(selector) {
    try {
      document.createDocumentFragment().querySelector(selector);
      return true;
    } catch (_e) {
      console.warn(LOG, 'Selettore non valido ignorato:', selector);
      return false;
    }
  }

  function validList(list) {
    return (list || []).filter(isValidSelector);
  }

  /** Valida una volta sola i selettori di selectors.js e pre-calcola i selettori combinati. */
  function prepareZones() {
    state.zones = S.zones
      .map((zone) => {
        const cards = validList(zone.cards);
        return {
          ...zone,
          cards,
          cardSelector: cards.join(', '),
          title: validList(zone.title),
          channel: validList(zone.channel),
          channelLink: validList(zone.channelLink),
          link: validList(zone.link),
          thumbnail: validList(zone.thumbnail),
          titleBlur: validList(zone.titleBlur)
        };
      })
      .filter((zone) => zone.cardSelector);
  }

  /** Regole CSS generate dai selettori centralizzati (anteprima al passaggio del mouse). */
  function injectDynamicStyles() {
    const preview = validList(S.hoverPreview);
    if (!preview.length) return;
    const style = document.createElement('style');
    style.id = 'osa-dynamic-style';
    style.textContent =
      `html[data-osa-hover-guard] :is(${preview.join(', ')}) {` +
      ' visibility: hidden !important; opacity: 0 !important; }';
    (document.head || document.documentElement).appendChild(style);
  }

  // ---------------------------------------------------------------------------
  // Pagine e zone
  // ---------------------------------------------------------------------------

  function pageMatches(name, path) {
    const fn = S.pages[name];
    return typeof fn === 'function' && fn(path);
  }

  function isExcludedPage(path) {
    return S.excludedPages.some((name) => pageMatches(name, path));
  }

  function activeZones(path) {
    return state.zones.filter((zone) => zone.pages.some((name) => pageMatches(name, path)));
  }

  // ---------------------------------------------------------------------------
  // Analisi delle card
  // ---------------------------------------------------------------------------

  /** Estrae titolo, canale, riferimento al canale e ID video da una card. */
  function extractInfo(card, zone) {
    const title = textOf(queryFirst(card, zone.title));
    const channel = textOf(queryFirst(card, zone.channel, false));
    const channelLink = queryFirst(card, zone.channelLink, false);
    const link = queryFirst(card, zone.link);
    return {
      title,
      channel,
      channelRef: channelLink ? channelLink.getAttribute('href') || '' : '',
      videoId: link ? OSA.extractVideoId(link.getAttribute('href')) : null
    };
  }

  function revealKeyOf(info) {
    return info.videoId || 'title:' + OSA.normalize(info.title);
  }

  /** L'utente ha cliccato sull'overlay. */
  function onReveal(card) {
    const key = card.getAttribute('data-osa-reveal');
    if (key) state.revealed.add(key);
    OSA.blur.reveal(card);
  }

  /** Riporta una card allo stato originale e dimentica che l'avevamo analizzata. */
  function resetCard(card) {
    OSA.blur.clear(card);
    for (const attr of ['data-osa-key', 'data-osa-zone', 'data-osa-vid', 'data-osa-suspicious', 'data-osa-reveal']) {
      card.removeAttribute(attr);
    }
  }

  function resetAll() {
    document.querySelectorAll('[data-osa-key]').forEach(resetCard);
    OSA.blur.setHoverGuard(false);
  }

  /**
   * Analizza una card. La "chiave" (ID + titolo + canale) viene salvata in
   * data-osa-key: se non cambia la card non viene rianalizzata; se cambia
   * (YouTube ricicla i nodi durante lo scroll) la card viene ripulita e
   * rivalutata da capo.
   */
  function processCard(card, zone) {
    const info = extractInfo(card, zone);
    // Titolo non ancora renderizzato: aspettiamo la prossima mutazione.
    if (!info.title) return;

    const key = `${info.videoId || ''}|${info.title}|${info.channel}`;
    if (card.getAttribute('data-osa-key') === key) {
      OSA.blur.ensure(card, zone, onReveal);
      return;
    }

    // Card nuova o riciclata.
    resetCard(card);
    card.querySelectorAll('[data-osa-key]').forEach(resetCard); // eventuali card annidate
    card.setAttribute('data-osa-key', key);
    card.setAttribute('data-osa-zone', zone.id);
    if (info.videoId) card.setAttribute('data-osa-vid', info.videoId);

    const result = state.detector.evaluate(info);
    card.setAttribute('data-osa-suspicious', result.suspicious ? '1' : '0');
    if (!result.suspicious) return;

    const revealKey = revealKeyOf(info);
    card.setAttribute('data-osa-reveal', revealKey);
    if (state.revealed.has(revealKey)) {
      card.setAttribute('data-osa-state', 'revealed');
      return;
    }
    OSA.blur.apply(card, zone, result.reason, onReveal);
  }

  // ---------------------------------------------------------------------------
  // Scansione
  // ---------------------------------------------------------------------------

  function scan() {
    state.lastScan = performance.now();
    if (!state.enabled || !state.detector) return;

    const path = location.pathname;
    if (isExcludedPage(path)) return; // ricerca: non filtriamo nulla

    const zones = activeZones(path);
    if (zones.length) {
      const combined = zones.map((zone) => zone.cardSelector).join(', ');
      // querySelectorAll restituisce i nodi in ordine di documento: un
      // antenato viene sempre prima dei suoi discendenti.
      for (const card of document.querySelectorAll(combined)) {
        const parentCard = card.parentElement && card.parentElement.closest('[data-osa-key]');
        if (parentCard) continue; // card annidata in una card già gestita
        const zone = zones.find((z) => card.matches(z.cardSelector));
        if (zone) processCard(card, zone);
      }
    }

    if (pageMatches('watch', path)) OSA.autoplay.check(state.detector);
  }

  /** Programma una scansione rispettando l'intervallo minimo (batching). */
  function scheduleScan() {
    if (state.timer) return;
    const wait = Math.max(0, SCAN_MIN_INTERVAL_MS - (performance.now() - state.lastScan));
    state.timer = setTimeout(() => {
      state.timer = null;
      try {
        scan();
      } catch (e) {
        console.error(LOG, 'Errore durante la scansione:', e);
      }
    }, wait);
  }

  /** true se il nodo appartiene a un elemento creato da noi. */
  function isOwnNode(node) {
    return node.nodeType === 1 && (node.classList.contains('osa-overlay') || node.classList.contains('osa-toast'));
  }

  function onMutations(records) {
    if (!state.enabled) return;
    for (const record of records) {
      const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      if (!target || target.closest('.osa-overlay, .osa-toast')) continue;
      if (record.type === 'childList') {
        const nodes = [...record.addedNodes, ...record.removedNodes];
        if (nodes.length && nodes.every(isOwnNode)) continue;
      }
      scheduleScan();
      return;
    }
  }

  // ---------------------------------------------------------------------------
  // Impostazioni
  // ---------------------------------------------------------------------------

  function applySettings(settings) {
    state.detector = OSA.createDetector(settings);
    state.enabled = !!settings.enabled;
    // Ripartiamo da zero: le card rivelate restano rivelate (state.revealed).
    resetAll();
    if (state.enabled) scan();
    else OSA.autoplay.restore();
  }

  async function reloadSettings() {
    try {
      applySettings(await OSA.loadSettings());
    } catch (e) {
      // Succede ad esempio se l'estensione è stata ricaricata: la pagina va aggiornata.
      console.warn(LOG, 'Impossibile leggere le impostazioni:', e);
    }
  }

  // ---------------------------------------------------------------------------
  // Messaggi dal popup
  // ---------------------------------------------------------------------------

  function countVisible(selector) {
    let n = 0;
    document.querySelectorAll(selector).forEach((el) => {
      if (isVisible(el)) n++;
    });
    return n;
  }

  function getStats() {
    const path = location.pathname;
    return {
      enabled: state.enabled,
      excludedPage: isExcludedPage(path),
      blurred: countVisible('[data-osa-state="blurred"]'),
      revealed: countVisible('[data-osa-state="revealed"]'),
      autoplayDisabled: OSA.autoplay.isDisabledByUs()
    };
  }

  // ---------------------------------------------------------------------------
  // Avvio
  // ---------------------------------------------------------------------------

  function init() {
    prepareZones();
    injectDynamicStyles();

    new MutationObserver(onMutations).observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      // Solo gli attributi che cambiano quando YouTube ricicla una card.
      attributeFilter: ['title', 'href', 'aria-label', 'hidden']
    });

    // Navigazione interna della SPA di YouTube.
    document.addEventListener('yt-navigate-finish', scheduleScan);
    document.addEventListener('yt-page-data-updated', scheduleScan);

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync') reloadSettings();
    });

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message && message.type === 'osa:getStats') sendResponse(getStats());
      return false;
    });

    reloadSettings();
  }

  init();
})();
