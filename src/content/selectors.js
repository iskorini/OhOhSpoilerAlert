/**
 * ============================================================================
 *  SELETTORI CSS DI YOUTUBE — UNICO PUNTO DA AGGIORNARE
 * ============================================================================
 *
 * YouTube cambia spesso il proprio markup. Quando l'estensione smette di
 * oscurare qualcosa, quasi sempre basta correggere questo file (vedi README,
 * sezione "Aggiornare i selettori").
 *
 * Regole generali:
 * - Ogni voce è una LISTA di selettori provati in ordine: il primo che trova
 *   qualcosa vince. Aggiungi i selettori nuovi IN CIMA e lascia i vecchi come
 *   ripiego finché YouTube non li elimina del tutto.
 * - I selettori non validi vengono scartati all'avvio con un avviso in console
 *   (non bloccano il resto).
 * - Il selettore speciale ":scope" indica la card stessa.
 *
 * Struttura di una zona:
 *   id          identificativo interno (finisce in data-osa-zone)
 *   mode        'full' = overlay grande, 'compact' = overlay ridotto
 *   blurAll     true = sfoca tutto il contenuto della card (non solo miniatura e titolo)
 *   pages       in quali pagine è attiva (chiavi di `pages` qui sotto)
 *   cards       contenitore di una singola card/video
 *   title       elemento da cui leggere il titolo
 *   channel     elemento da cui leggere il nome del canale
 *   channelLink link al canale (per @handle / ID canale)
 *   link        link al video (per ricavare l'ID)
 *   thumbnail   elemento miniatura da sfocare
 *   titleBlur   elemento titolo da sfocare
 *
 * L'ordine delle zone conta: se una card corrisponde a più zone vince la
 * prima (per questo gli Shorts stanno prima della home).
 */
(function () {
  'use strict';

  const OSA = (globalThis.OSA = globalThis.OSA || {});

  // Selettori condivisi da più zone (markup classico "ytd-*" e nuovo "lockup").
  const TITLE = [
    '#video-title',
    '[class*="lockup-metadata-view-model"][class*="__title"]',
    'h3 a',
    'h3',
    'a[title]'
  ];
  const TITLE_BLUR = [
    'h3',
    '#video-title',
    '[class*="lockup-metadata-view-model"][class*="__title"]'
  ];
  const CHANNEL = [
    'ytd-channel-name #text',
    '#channel-name #text',
    '[class*="content-metadata-view-model"] a[href^="/@"]',
    '[class*="content-metadata-view-model"][class*="metadata-text"]'
  ];
  const CHANNEL_LINK = ['a[href^="/@"]', 'a[href^="/channel/"]'];
  const VIDEO_LINK = [
    'a#thumbnail[href]',
    'a#video-title-link[href]',
    'a[href*="/watch?v="]',
    'a[href^="/shorts/"]'
  ];
  const THUMBNAIL = [
    'ytd-thumbnail',
    'ytd-playlist-thumbnail',
    '[class*="lockup-view-model"][class*="content-image"]',
    'yt-thumbnail-view-model',
    '#thumbnail'
  ];

  OSA.SELECTORS = {
    /**
     * Pagine riconosciute (in base a location.pathname).
     * La ricerca è esclusa a priori: i risultati non vengono MAI filtrati.
     */
    pages: {
      search: (path) => path.startsWith('/results'),
      home: (path) =>
        path === '/' ||
        path === '/feed/subscriptions' ||
        path === '/feed/trending' ||
        path === '/feed/explore',
      watch: (path) => path === '/watch'
    },
    excludedPages: ['search'],

    zones: [
      // --- 5. Shorts nel feed (scaffali e card reel) e nella sidebar --------
      {
        id: 'shorts',
        mode: 'compact',
        blurAll: true,
        pages: ['home', 'watch'],
        cards: [
          'ytd-rich-shelf-renderer[is-shorts] ytd-rich-item-renderer',
          'ytd-rich-item-renderer:has(ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2)',
          'ytd-reel-shelf-renderer ytd-reel-item-renderer',
          'ytd-reel-item-renderer',
          'ytm-shorts-lockup-view-model-v2',
          'ytm-shorts-lockup-view-model'
        ],
        title: [
          '[class*="shortsLockupViewModelHostMetadataTitle"]',
          '#video-title',
          'h3',
          'a[title]'
        ],
        channel: [],
        channelLink: [],
        link: ['a[href^="/shorts/"]', 'a[href*="/watch?v="]'],
        thumbnail: [],
        titleBlur: []
      },

      // --- 1. Home e feed: griglia principale ------------------------------
      {
        id: 'home',
        mode: 'full',
        blurAll: false,
        pages: ['home'],
        cards: [
          'ytd-rich-item-renderer',
          'ytd-grid-video-renderer',
          'ytd-rich-grid-renderer yt-lockup-view-model'
        ],
        title: TITLE,
        channel: CHANNEL,
        channelLink: CHANNEL_LINK,
        link: VIDEO_LINK,
        thumbnail: THUMBNAIL,
        titleBlur: TITLE_BLUR
      },

      // --- 2. Sidebar "Prossimi" nella pagina del video --------------------
      {
        id: 'sidebar',
        mode: 'compact',
        blurAll: false,
        pages: ['watch'],
        cards: [
          'ytd-compact-video-renderer',
          'ytd-compact-radio-renderer',
          'ytd-compact-playlist-renderer',
          'ytd-watch-next-secondary-results-renderer yt-lockup-view-model',
          '#related yt-lockup-view-model',
          '#secondary yt-lockup-view-model'
        ],
        title: TITLE,
        channel: CHANNEL,
        channelLink: CHANNEL_LINK,
        link: VIDEO_LINK,
        thumbnail: THUMBNAIL,
        titleBlur: TITLE_BLUR
      },

      // --- 3. Player: schermata finale, elementi finali, card, "prossimo" --
      {
        id: 'player',
        mode: 'compact',
        blurAll: true,
        pages: ['watch'],
        cards: [
          '.ytp-videowall-still',
          '.ytp-modern-videowall-still',
          '.ytp-ce-element.ytp-ce-video',
          '.ytp-ce-element.ytp-ce-playlist',
          '.ytp-autonav-endscreen-upnext-container',
          '.ytp-cards-teaser'
        ],
        title: [
          '.ytp-videowall-still-info-title',
          '.ytp-modern-videowall-still-info-title',
          '.ytp-ce-video-title',
          '.ytp-ce-playlist-title',
          '.ytp-autonav-endscreen-upnext-title',
          '.ytp-cards-teaser-text-content',
          '[aria-label]',
          ':scope'
        ],
        channel: [
          '.ytp-videowall-still-info-author',
          '.ytp-modern-videowall-still-info-author',
          '.ytp-autonav-endscreen-upnext-author',
          '.ytp-ce-channel-title'
        ],
        channelLink: [],
        link: ['a[href]'],
        thumbnail: [],
        titleBlur: []
      }
    ],

    /** 4. Autoplay (player della pagina /watch). */
    autoplay: {
      // Interruttore autoplay: deve avere aria-checked="true"/"false".
      toggle: [
        '.ytp-autonav-toggle-button[aria-checked]',
        'button[data-tooltip-target-id="ytp-autonav-toggle-button"] [aria-checked]'
      ],
      // Pannello "Prossimo video" che appare a fine video con il countdown.
      upNextTitle: ['.ytp-autonav-endscreen-upnext-title'],
      upNextChannel: ['.ytp-autonav-endscreen-upnext-author'],
      upNextLink: [
        'a.ytp-autonav-endscreen-link-container[href]',
        '.ytp-autonav-endscreen-upnext-container a[href]'
      ],
      countdown: ['.ytp-autonav-endscreen-countdown-overlay'],
      cancelButton: ['.ytp-autonav-endscreen-upnext-cancel-button'],
      // Pulsante "Avanti" del player: il suo href punta al prossimo video.
      nextButton: ['a.ytp-next-button[href]']
    },

    /**
     * Anteprima video che YouTube riproduce al passaggio del mouse sulla
     * miniatura: viene nascosta mentre il puntatore è su una card oscurata.
     */
    hoverPreview: ['ytd-video-preview', '#video-preview']
  };
})();
