/**
 * Impostazioni predefinite e accesso a chrome.storage.sync.
 *
 * File condiviso: viene caricato dal content script, dal popup e dalla pagina
 * opzioni. Tutto vive nel namespace globale `OSA` (OhOhSpoilerAlert), così i
 * file possono restare semplici script classici senza bundler né moduli.
 */
(function () {
  'use strict';

  const OSA = (globalThis.OSA = globalThis.OSA || {});

  /**
   * Valori di default. Ogni lista è un array di stringhe (una voce per riga
   * nella pagina opzioni).
   */
  OSA.DEFAULT_SETTINGS = Object.freeze({
    // Interruttore globale (popup).
    enabled: true,

    // Parole chiave "forti": basta che compaiano nel titolo (o nel nome del
    // canale) perché il video venga oscurato.
    keywords: [
      'gta 6',
      'gta vi',
      'gta6',
      'gtavi',
      'grand theft auto 6',
      'grand theft auto vi',
      'vice city',
      'port gellhorn',
      'grassrivers',
      'mount kalaga'
    ],

    // Parole chiave "contestuali": termini generici che scattano SOLO se nello
    // stesso titolo c'è anche un termine di contesto (vedi sotto).
    // "leonida" è qui e non tra le forti perché in italiano è anche il nome
    // del re spartano (Leonida / 300).
    contextKeywords: ['jason', 'lucia', 'leonida', 'ambrosia'],

    // Termini di contesto legati a GTA / Rockstar.
    contextTerms: ['gta', 'rockstar', 'rockstar games', 'grand theft auto'],

    // Canali sempre oscurati: nome del canale, @handle o ID "UC…".
    blockedChannels: [],

    // Parole/frasi che, se presenti nel titolo, impediscono sempre l'oscuramento.
    whitelistWords: [],

    // ID video (o URL) da non oscurare mai.
    whitelistVideoIds: []
  });

  /** Chiavi delle impostazioni che sono liste di stringhe. */
  OSA.LIST_KEYS = Object.freeze([
    'keywords',
    'contextKeywords',
    'contextTerms',
    'blockedChannels',
    'whitelistWords',
    'whitelistVideoIds'
  ]);

  /**
   * Pulisce una lista: converte in stringa, toglie spazi ai lati, scarta le
   * voci vuote e i duplicati (mantenendo l'ordine).
   */
  OSA.cleanList = function cleanList(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const value = String(item == null ? '' : item).trim();
      if (!value || seen.has(value)) continue;
      seen.add(value);
      out.push(value);
    }
    return out;
  };

  /**
   * Unisce i valori salvati con i default, scartando chiavi sconosciute e
   * valori di tipo sbagliato.
   */
  OSA.mergeSettings = function mergeSettings(stored) {
    const src = stored || {};
    const out = { enabled: typeof src.enabled === 'boolean' ? src.enabled : OSA.DEFAULT_SETTINGS.enabled };
    for (const key of OSA.LIST_KEYS) {
      out[key] = Array.isArray(src[key]) ? OSA.cleanList(src[key]) : OSA.DEFAULT_SETTINGS[key].slice();
    }
    return out;
  };

  /** Legge le impostazioni da chrome.storage.sync (con i default per le chiavi mancanti). */
  OSA.loadSettings = async function loadSettings() {
    const stored = await chrome.storage.sync.get(Object.keys(OSA.DEFAULT_SETTINGS));
    return OSA.mergeSettings(stored);
  };

  /** Salva un sottoinsieme di impostazioni. */
  OSA.saveSettings = function saveSettings(partial) {
    return chrome.storage.sync.set(partial);
  };
})();
