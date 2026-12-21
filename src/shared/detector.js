/**
 * Logica di rilevamento degli spoiler.
 *
 * Non tocca il DOM: riceve titolo/canale/ID di una card e risponde
 * "sospetto sì/no" con il motivo. È condivisa tra content script e pagina
 * opzioni (box di prova) ed è testabile con Node (vedi tests/).
 */
(function () {
  'use strict';

  const OSA = (globalThis.OSA = globalThis.OSA || {});

  /**
   * Normalizza un testo per il confronto:
   * - NFKD + rimozione dei segni diacritici ("città" → "citta", "Ⅵ" → "VI");
   * - minuscole;
   * - ogni carattere che non è lettera o cifra (spazi, "-", "_", ".", "#",
   *   emoji, punteggiatura…) diventa un singolo spazio.
   * Risultato: parole separate da un solo spazio, senza spazi ai lati.
   */
  OSA.normalize = function normalize(text) {
    if (!text) return '';
    return String(text)
      .normalize('NFKD')
      .replace(/\p{M}+/gu, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  };

  /**
   * Estrae l'ID (11 caratteri) da un ID già pulito o da un URL di YouTube
   * (watch?v=, /shorts/, /embed/, /live/, youtu.be/). Restituisce null se non
   * riconosce nulla.
   */
  OSA.extractVideoId = function extractVideoId(value) {
    if (!value) return null;
    const s = String(value).trim();
    const ID = /^[A-Za-z0-9_-]{11}$/;
    if (ID.test(s)) return s;
    try {
      const url = new URL(s, 'https://www.youtube.com');
      const v = url.searchParams.get('v');
      if (v && ID.test(v)) return v;
      if (url.hostname === 'youtu.be') {
        const id = url.pathname.slice(1, 12);
        if (ID.test(id)) return id;
      }
      const m = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})(?:[/?#]|$)/);
      if (m) return m[1];
    } catch (_e) {
      /* non è un URL: ignoriamo */
    }
    return null;
  };

  /**
   * Normalizza un riferimento a un canale per la blocklist:
   * - "@Handle" o un URL con /@handle → "@handle";
   * - ID canale "UC…" (anche dentro un URL /channel/UC…) → "UC…";
   * - qualsiasi altra cosa → nome normalizzato.
   */
  OSA.normalizeChannelRef = function normalizeChannelRef(value) {
    if (!value) return '';
    const s = String(value).trim();
    const handle = s.match(/(?:^|\/)@([^/?#\s]+)/);
    if (handle) {
      let h = handle[1];
      try { h = decodeURIComponent(h); } catch (_e) { /* lasciamo com'è */ }
      return '@' + h.toLowerCase();
    }
    const channelId = s.match(/(?:^|\/channel\/)(UC[A-Za-z0-9_-]{22})(?:[/?#]|$)/);
    if (channelId) return channelId[1];
    return OSA.normalize(s);
  };

  /** Escape per i caratteri speciali delle regex (prudenza: dopo la normalizzazione non dovrebbero esserci). */
  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Costruisce un'unica regex per una lista di termini, con "word boundary"
   * adatti al testo normalizzato: il termine deve essere preceduto da inizio
   * stringa o spazio e seguito da spazio o fine stringa.
   * Così "gta6" non scatta dentro "gta6x" e "jason" non scatta in "jasonville".
   * I termini più lunghi vengono provati per primi.
   */
  function buildRegex(terms) {
    const normalized = OSA.cleanList((terms || []).map(OSA.normalize));
    if (!normalized.length) return null;
    normalized.sort((a, b) => b.length - a.length);
    const alternatives = normalized.map(escapeRegex).join('|');
    return new RegExp(`(?:^| )(?:${alternatives})(?= |$)`, 'u');
  }
  OSA.buildRegex = buildRegex;

  /**
   * Crea un rilevatore a partire dalle impostazioni. Le regex vengono
   * compilate una volta sola e riusate per tutte le card.
   *
   * @returns {{ evaluate(info: {title?: string, channel?: string, channelRef?: string, videoId?: string}): {suspicious: boolean, reason: string} }}
   */
  OSA.createDetector = function createDetector(settings) {
    const s = OSA.mergeSettings ? OSA.mergeSettings(settings) : settings;

    const strongRe = buildRegex(s.keywords);
    const contextKeywordRe = buildRegex(s.contextKeywords);
    const contextTermRe = buildRegex(s.contextTerms);
    const whitelistRe = buildRegex(s.whitelistWords);

    const whitelistIds = new Set(s.whitelistVideoIds.map(OSA.extractVideoId).filter(Boolean));
    const blockedChannels = new Set(s.blockedChannels.map(OSA.normalizeChannelRef).filter(Boolean));

    return {
      evaluate(info) {
        const title = OSA.normalize(info && info.title);
        const channel = OSA.normalize(info && info.channel);
        const channelRef = info && info.channelRef ? OSA.normalizeChannelRef(info.channelRef) : '';
        const videoId = info && info.videoId;

        // 1. Whitelist: vince su tutto.
        if (videoId && whitelistIds.has(videoId)) return { suspicious: false, reason: 'whitelist-id' };
        if (whitelistRe && whitelistRe.test(title)) return { suspicious: false, reason: 'whitelist-word' };

        // 2. Canale bloccato (per nome, @handle o ID).
        if ((channel && blockedChannels.has(channel)) || (channelRef && blockedChannels.has(channelRef))) {
          return { suspicious: true, reason: 'channel' };
        }

        // 3. Parola chiave forte nel titolo o nel nome del canale.
        if (strongRe && (strongRe.test(title) || (channel && strongRe.test(channel)))) {
          return { suspicious: true, reason: 'keyword' };
        }

        // 4. Parola contestuale + termine GTA/Rockstar nello STESSO titolo.
        if (contextKeywordRe && contextTermRe && contextKeywordRe.test(title) && contextTermRe.test(title)) {
          return { suspicious: true, reason: 'context' };
        }

        return { suspicious: false, reason: 'none' };
      }
    };
  };
})();
