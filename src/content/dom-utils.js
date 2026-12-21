/**
 * Piccoli helper per leggere il DOM di YouTube in modo tollerante.
 */
(function () {
  'use strict';

  const OSA = (globalThis.OSA = globalThis.OSA || {});

  const OVERLAY_CLASS = 'osa-overlay';

  /**
   * Restituisce il primo elemento che corrisponde a uno dei selettori, in
   * ordine di priorità. Con includeSelf=true anche la radice stessa può
   * corrispondere (utile per ":scope" o per card che sono già un <a>).
   */
  function queryFirst(root, selectors, includeSelf = true) {
    if (!root || !selectors) return null;
    for (const sel of selectors) {
      try {
        if (includeSelf && root.matches(sel)) return root;
        const el = root.querySelector(sel);
        if (el && !el.closest('.' + OVERLAY_CLASS)) return el;
      } catch (_e) {
        /* selettore non valido: lo saltiamo */
      }
    }
    return null;
  }

  /** Come queryFirst, ma su tutto il documento. */
  function queryDoc(selectors) {
    return queryFirst(document.documentElement, selectors, false);
  }

  /** textContent dell'elemento escludendo eventuali overlay nostri al suo interno. */
  function ownText(el) {
    if (!el.querySelector('.' + OVERLAY_CLASS)) return el.textContent || '';
    const clone = el.cloneNode(true);
    clone.querySelectorAll('.' + OVERLAY_CLASS).forEach((o) => o.remove());
    return clone.textContent || '';
  }

  /**
   * Testo "leggibile" di un elemento: attributo title, poi testo visibile,
   * poi aria-label. Spazi compattati.
   */
  function textOf(el) {
    if (!el) return '';
    const raw = el.getAttribute('title') || ownText(el).trim() || el.getAttribute('aria-label') || '';
    return raw.replace(/\s+/g, ' ').trim();
  }

  /** true se l'elemento occupa spazio nella pagina (non è display:none o staccato). */
  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    if (typeof el.checkVisibility === 'function') return el.checkVisibility();
    return el.getClientRects().length > 0;
  }

  OSA.dom = { OVERLAY_CLASS, queryFirst, queryDoc, textOf, isVisible };
})();
