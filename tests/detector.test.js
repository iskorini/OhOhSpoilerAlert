/**
 * Test della logica di rilevamento (nessuna dipendenza).
 * Esecuzione (dalla cartella del progetto):  node --test
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

require('../src/shared/defaults.js');
require('../src/shared/detector.js');

const OSA = globalThis.OSA;
const detector = OSA.createDetector(OSA.DEFAULT_SETTINGS);
const isSuspicious = (title, extra = {}) => detector.evaluate({ title, ...extra }).suspicious;

test('normalizzazione: minuscole, accenti, separatori, numeri romani Unicode', () => {
  assert.equal(OSA.normalize('  GTA-VI_Trailer.2  '), 'gta vi trailer 2');
  assert.equal(OSA.normalize('Città   PERDUTA'), 'citta perduta');
  assert.equal(OSA.normalize('GTA Ⅵ'), 'gta vi');
  assert.equal(OSA.normalize('#GTA6!!!'), 'gta6');
});

test('parole chiave forti', () => {
  for (const title of [
    'GTA 6 trailer 3 analizzato',
    'Tutti i segreti di GTA VI',
    '#gta6 leak',
    'GTAVI gameplay',
    'Grand Theft Auto VI: la mappa',
    'GRAND-THEFT-AUTO-6 news',
    'Il ritorno a Vice City',
    'Port Gellhorn esplorata',
    'gta.vi ultime notizie'
  ]) {
    assert.equal(isSuspicious(title), true, title);
  }
});

test('word boundary: niente falsi positivi su parole più lunghe', () => {
  assert.equal(isSuspicious('GTA 60 fps mod per GTA 5'), false);
  assert.equal(isSuspicious('gta6x clan montage'), false);
  assert.equal(isSuspicious('GTA Vienna tour'), false);
  assert.equal(isSuspicious('GTA V speedrun'), false);
});

test('parole contestuali: solo con un termine GTA/Rockstar nello stesso titolo', () => {
  assert.equal(isSuspicious('Jason Statham nuovo film'), false);
  assert.equal(isSuspicious('Lucia Annunziata intervista'), false);
  assert.equal(isSuspicious('Leonida e i 300 spartani'), false);
  assert.equal(isSuspicious('Jason e Lucia: teoria sul finale di GTA'), true);
  assert.equal(isSuspicious('Lucia, la nuova protagonista Rockstar'), true);
  assert.equal(isSuspicious('Leonida map size compared - Grand Theft Auto'), true);
});

test('il contesto deve essere nel titolo, non nel canale', () => {
  assert.equal(isSuspicious('Jason reaction', { channel: 'GTA Italia' }), false);
});

test('parola chiave forte nel nome del canale', () => {
  assert.equal(isSuspicious('Video di oggi', { channel: 'GTA 6 News' }), true);
});

test('canali bloccati per nome, @handle e ID', () => {
  const d = OSA.createDetector({
    ...OSA.DEFAULT_SETTINGS,
    blockedChannels: ['Spoiler Channel', '@LeakHub', 'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv']
  });
  assert.equal(d.evaluate({ title: 'Ciao', channel: 'spoiler   channel' }).reason, 'channel');
  assert.equal(d.evaluate({ title: 'Ciao', channel: 'Altro', channelRef: '/@leakhub' }).reason, 'channel');
  assert.equal(d.evaluate({ title: 'Ciao', channelRef: '/channel/UCabcdefghijklmnopqrstuv' }).reason, 'channel');
  assert.equal(d.evaluate({ title: 'Ciao', channel: 'Canale qualunque' }).suspicious, false);
});

test('whitelist per parola e per ID/URL', () => {
  const d = OSA.createDetector({
    ...OSA.DEFAULT_SETTINGS,
    whitelistWords: ['trailer 1'],
    whitelistVideoIds: ['https://www.youtube.com/watch?v=QdBZY2fkU-0', 'abcdefghijk']
  });
  assert.equal(d.evaluate({ title: 'GTA 6 Trailer 1 reaction' }).suspicious, false);
  assert.equal(d.evaluate({ title: 'GTA 6 Trailer 2 reaction' }).suspicious, true);
  assert.equal(d.evaluate({ title: 'GTA VI', videoId: 'QdBZY2fkU-0' }).suspicious, false);
  assert.equal(d.evaluate({ title: 'GTA VI', videoId: 'abcdefghijk' }).suspicious, false);
});

test('estrazione ID video dagli URL', () => {
  assert.equal(OSA.extractVideoId('/watch?v=QdBZY2fkU-0&t=10'), 'QdBZY2fkU-0');
  assert.equal(OSA.extractVideoId('/shorts/abcdefghijk'), 'abcdefghijk');
  assert.equal(OSA.extractVideoId('https://youtu.be/abcdefghijk?si=x'), 'abcdefghijk');
  assert.equal(OSA.extractVideoId('trailer'), null);
});
