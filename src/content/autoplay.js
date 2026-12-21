/**
 * Gestione dell'autoplay nella pagina /watch.
 *
 * Se il prossimo video in coda è sospetto:
 *   1. spegne l'interruttore autoplay del player (e se lo ricorda);
 *   2. se il countdown "Prossimo video" è già visibile, lo annulla.
 * Quando il prossimo video torna "pulito", riaccende l'autoplay SOLO se era
 * stata l'estensione a spegnerlo.
 */
(function () {
  'use strict';

  const OSA = (globalThis.OSA = globalThis.OSA || {});
  const { queryDoc, textOf, isVisible } = OSA.dom;

  // Ricordato per scheda (sopravvive alle navigazioni interne e ai reload).
  const STORAGE_KEY = 'osa-autoplay-disabled-by-us';
  // Dopo un click sull'interruttore YouTube aggiorna aria-checked in modo
  // asincrono: per un attimo non lo tocchiamo più, per evitare doppi click.
  const TOGGLE_COOLDOWN_MS = 1500;

  let cooldownUntil = 0;

  function sel() {
    return OSA.SELECTORS.autoplay;
  }

  function getToggle() {
    return queryDoc(sel().toggle);
  }

  function isOn(toggle) {
    return toggle.getAttribute('aria-checked') === 'true';
  }

  function disabledByUs() {
    try {
      return sessionStorage.getItem(STORAGE_KEY) === '1';
    } catch (_e) {
      return false;
    }
  }

  function setDisabledByUs(value) {
    try {
      if (value) sessionStorage.setItem(STORAGE_KEY, '1');
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch (_e) {
      /* sessionStorage non disponibile: pazienza */
    }
  }

  function clickToggle(toggle) {
    cooldownUntil = Date.now() + TOGGLE_COOLDOWN_MS;
    (toggle.closest('button') || toggle).click();
  }

  /** Piccolo avviso in basso a sinistra. */
  function toast(message) {
    const old = document.querySelector('.osa-toast');
    if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'osa-toast';
    el.setAttribute('role', 'status');
    el.textContent = message;
    (document.body || document.documentElement).appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }

  /** Raccoglie le informazioni disponibili sul prossimo video. */
  function getNextInfo() {
    const s = sel();
    const title = textOf(queryDoc(s.upNextTitle));
    const channel = textOf(queryDoc(s.upNextChannel));
    const link = queryDoc(s.upNextLink) || queryDoc(s.nextButton);
    const videoId = link ? OSA.extractVideoId(link.getAttribute('href')) : null;
    return { title, channel, videoId };
  }

  /**
   * Il prossimo video è sospetto?
   * @returns {boolean|null} null = non lo sappiamo (dati non ancora pronti)
   */
  function isNextSuspicious(detector) {
    const info = getNextInfo();
    let verdict = null;

    if (info.title) verdict = detector.evaluate(info).suspicious;

    // Incrocio con le card già analizzate (es. il primo video della sidebar).
    if (info.videoId) {
      const card = document.querySelector(`[data-osa-vid="${CSS.escape(info.videoId)}"]`);
      if (card) {
        const cardSuspicious = card.getAttribute('data-osa-suspicious') === '1';
        verdict = verdict === null ? cardSuspicious : verdict || cardSuspicious;
      }
    }
    return verdict;
  }

  /** Da chiamare a ogni scansione della pagina /watch. */
  function check(detector) {
    if (!detector) return;
    const suspicious = isNextSuspicious(detector);
    if (suspicious === null) return;

    const toggle = getToggle();
    const canClick = Date.now() >= cooldownUntil;

    if (suspicious) {
      if (toggle && isOn(toggle) && canClick) {
        clickToggle(toggle);
        setDisabledByUs(true);
        toast('OhOhSpoilerAlert: autoplay disattivato, il prossimo video potrebbe contenere spoiler su GTA VI.');
      }
      // Ripiego: se il countdown è già partito, lo annulliamo.
      const countdown = queryDoc(sel().countdown);
      const cancel = queryDoc(sel().cancelButton);
      if (countdown && cancel && isVisible(countdown) && canClick) {
        cooldownUntil = Date.now() + TOGGLE_COOLDOWN_MS;
        cancel.click();
      }
    } else if (disabledByUs() && toggle && !isOn(toggle) && canClick) {
      clickToggle(toggle);
      setDisabledByUs(false);
      toast('OhOhSpoilerAlert: autoplay riattivato.');
    }
  }

  /** Estensione spenta: se avevamo disattivato noi l'autoplay, lo riaccendiamo. */
  function restore() {
    if (!disabledByUs()) return;
    const toggle = getToggle();
    if (!toggle) return; // niente player in questa pagina: ci riproveremo
    if (!isOn(toggle)) clickToggle(toggle);
    setDisabledByUs(false);
  }

  function isDisabledByUs() {
    return disabledByUs();
  }

  OSA.autoplay = { check, restore, isDisabledByUs, toast };
})();
