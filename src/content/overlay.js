/**
 * Oscuramento delle card: blur su miniatura e titolo + overlay cliccabile.
 *
 * Stato di una card (attributo data-osa-state):
 *   "blurred"  → sfocata, overlay presente: il PRIMO click rivela soltanto
 *   "revealed" → rivelata dall'utente: il click successivo apre il video
 *
 * Elementi marcati:
 *   data-osa-blur="thumb|title"  elementi da sfocare (vedi content.css)
 *   data-osa-blur-all            sfoca tutti i figli della card
 *   data-osa-inert               elementi resi `inert` (niente focus/click da tastiera)
 *   data-osa-positioned          card a cui abbiamo dato position:relative
 */
(function () {
  'use strict';

  const OSA = (globalThis.OSA = globalThis.OSA || {});
  const { OVERLAY_CLASS, queryFirst } = OSA.dom;

  // Eventi che non devono MAI arrivare a YouTube quando partono dall'overlay
  // (evitano navigazioni, gesture "tap" di Polymer, menu, ecc.).
  const BLOCKED_EVENTS = ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick', 'auxclick'];
  // Eventi da fermare senza preventDefault (altrimenti sui touch non arriverebbe il click).
  const STOPPED_EVENTS = ['touchstart', 'touchend', 'mouseover', 'mouseout', 'mousemove', 'pointerover', 'pointerout', 'pointermove'];

  /** card → { overlay, host } */
  const overlays = new WeakMap();

  /** Nasconde l'anteprima al passaggio del mouse mentre si è sopra una card oscurata. */
  function setHoverGuard(on) {
    if (on) document.documentElement.setAttribute('data-osa-hover-guard', '');
    else document.documentElement.removeAttribute('data-osa-hover-guard');
  }

  function makeInert(el) {
    if (!el || el.hasAttribute('data-osa-inert')) return;
    el.inert = true;
    el.setAttribute('data-osa-inert', '');
  }

  /** Marca gli elementi da sfocare dentro la card. */
  function markTargets(card, zone) {
    if (!zone.blurAll) {
      const thumb = queryFirst(card, zone.thumbnail, false);
      if (thumb) {
        thumb.setAttribute('data-osa-blur', 'thumb');
        makeInert(thumb);
        const title = queryFirst(card, zone.titleBlur, false);
        if (title && !thumb.contains(title) && !title.contains(thumb)) {
          title.setAttribute('data-osa-blur', 'title');
          makeInert(title);
        }
        return;
      }
      // Miniatura non trovata (markup cambiato?): ripieghiamo sul blur totale.
    }
    card.setAttribute('data-osa-blur-all', '');
    for (const child of card.children) {
      if (!child.classList.contains(OVERLAY_CLASS)) makeInert(child);
    }
  }

  /**
   * Sceglie l'elemento che ospita l'overlay. Se la card è display:contents
   * (non ha un box suo) usiamo il primo figlio.
   */
  function overlayHost(card) {
    const style = getComputedStyle(card);
    if (style.display === 'contents' && card.firstElementChild) return card.firstElementChild;
    return card;
  }

  function span(className, text) {
    const s = document.createElement('span');
    s.className = className;
    s.textContent = text;
    return s;
  }

  function buildOverlay(card, zone, reason, onReveal) {
    const ov = document.createElement('div');
    ov.className = `${OVERLAY_CLASS} ${OVERLAY_CLASS}--${zone.mode === 'full' ? 'full' : 'compact'}`;
    ov.setAttribute('role', 'button');
    ov.tabIndex = 0;

    const icon = span('osa-overlay__icon', '⚠');
    icon.setAttribute('aria-hidden', 'true');
    ov.append(
      icon,
      span('osa-overlay__label', zone.mode === 'full' ? 'Possibile spoiler GTA VI' : 'Spoiler GTA VI?'),
      span('osa-overlay__hint', reason === 'channel' ? 'canale bloccato · clicca per mostrare' : 'clicca per mostrare')
    );

    const block = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };
    const stop = (e) => e.stopPropagation();

    for (const type of BLOCKED_EVENTS) ov.addEventListener(type, block);
    for (const type of STOPPED_EVENTS) ov.addEventListener(type, stop, { passive: true });

    ov.addEventListener('pointerenter', () => setHoverGuard(true));
    ov.addEventListener('pointerleave', () => setHoverGuard(false));

    // Primo click: rivela soltanto questa card. Non apre il video.
    ov.addEventListener('click', (e) => {
      block(e);
      onReveal(card);
    });
    ov.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        block(e);
        onReveal(card);
      }
    });
    return ov;
  }

  function attachOverlay(card, zone, reason, onReveal) {
    const host = overlayHost(card);
    if (getComputedStyle(host).position === 'static') host.setAttribute('data-osa-positioned', '');
    const overlay = buildOverlay(card, zone, reason, onReveal);
    host.appendChild(overlay);
    overlays.set(card, { overlay, host });
  }

  function removeOverlay(card) {
    const entry = overlays.get(card);
    if (!entry) return;
    entry.overlay.remove();
    entry.host.removeAttribute('data-osa-positioned');
    overlays.delete(card);
  }

  /** Toglie blur, inert e marcatori (ma non l'overlay). */
  function unmark(card) {
    card.removeAttribute('data-osa-blur-all');
    card.querySelectorAll('[data-osa-inert]').forEach((el) => {
      el.inert = false;
      el.removeAttribute('data-osa-inert');
    });
    card.querySelectorAll('[data-osa-blur]').forEach((el) => el.removeAttribute('data-osa-blur'));
  }

  /** Oscura una card sospetta. */
  function apply(card, zone, reason, onReveal) {
    card.setAttribute('data-osa-state', 'blurred');
    card.setAttribute('data-osa-reason', reason);
    markTargets(card, zone);
    attachOverlay(card, zone, reason, onReveal);
  }

  /**
   * Controllo di integrità su una card già oscurata: se YouTube ha
   * ri-renderizzato parte della card (overlay rimosso, miniatura sostituita)
   * rimettiamo le cose a posto.
   */
  function ensure(card, zone, onReveal) {
    if (card.getAttribute('data-osa-state') !== 'blurred') return;
    const entry = overlays.get(card);
    if (!entry || !entry.overlay.isConnected) {
      overlays.delete(card);
      attachOverlay(card, zone, card.getAttribute('data-osa-reason') || '', onReveal);
    }
    const marked = card.hasAttribute('data-osa-blur-all') || card.querySelector('[data-osa-blur="thumb"]');
    if (!marked) markTargets(card, zone);
  }

  /** L'utente ha cliccato l'overlay: mostriamo la card. */
  function reveal(card) {
    removeOverlay(card);
    unmark(card);
    card.setAttribute('data-osa-state', 'revealed');
    setHoverGuard(false);
  }

  /** Riporta la card allo stato originale di YouTube. */
  function clear(card) {
    removeOverlay(card);
    unmark(card);
    card.removeAttribute('data-osa-state');
    card.removeAttribute('data-osa-reason');
  }

  OSA.blur = { apply, ensure, reveal, clear, setHoverGuard };
})();
