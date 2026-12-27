import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  detectPlatformFromUserAgent,
  validateWebManifest,
} from './pwa';

test('detects Android Chrome accurately', () => {
  const ua =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
  const info = detectPlatformFromUserAgent(ua, false);
  assert.equal(info.isAndroid, true);
  assert.equal(info.isChrome, true);
  assert.equal(info.isIOS, false);
  assert.equal(info.isSafari, false);
  assert.equal(info.isInIframe, false);
});

test('detects iOS Safari accurately', () => {
  const ua =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
  const info = detectPlatformFromUserAgent(ua, false);
  assert.equal(info.isIOS, true);
  assert.equal(info.isSafari, true);
  assert.equal(info.isAndroid, false);
  assert.equal(info.isChrome, false);
});

test('validateWebManifest accepts compliant GeoHunter manifest', () => {
  const manifest = {
    id: '/',
    name: 'GeoHunter',
    short_name: 'GeoHunter',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: '#060913',
    background_color: '#060913',
    icons: [
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  const result = validateWebManifest(manifest);
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test('validateWebManifest accepts relative GitHub Pages manifest paths', () => {
  const manifest = {
    id: './',
    name: 'GeoHunter',
    short_name: 'GeoHunter',
    start_url: './',
    scope: './',
    display: 'standalone',
    theme_color: '#060913',
    background_color: '#060913',
    icons: [
      { src: './pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: './pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: './pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  const result = validateWebManifest(manifest);
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test('validateWebManifest rejects combined any maskable purpose and AI Studio URL', () => {
  const manifest = {
    id: '/',
    name: 'GeoHunter',
    short_name: 'GeoHunterVeryLongName',
    start_url: 'https://aistudio.google.com/apps/xyz',
    scope: '/',
    display: 'browser',
    theme_color: '#060913',
    background_color: '#060913',
    icons: [
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  };
  const result = validateWebManifest(manifest);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes('short_name')));
  assert.ok(result.errors.some((e) => e.includes('display')));
  assert.ok(result.errors.some((e) => e.includes('any maskable')));
  assert.ok(result.errors.some((e) => e.includes('Google AI Studio')));
});

test('generated icon assets exist with valid headers and maskable icon differs from any icon', () => {
  const read = (p: string) => fs.readFileSync(p);
  const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const icon192 = read('public/pwa-192x192.png');
  const icon512 = read('public/pwa-512x512.png');
  const mask192 = read('public/pwa-maskable-192x192.png');
  const mask512 = read('public/pwa-maskable-512x512.png');
  const apple = read('public/apple-touch-icon.png');
  const fav = read('public/favicon.ico');

  assert.deepEqual(icon192.subarray(0, 8), pngSig);
  assert.equal(icon192.readUInt32BE(16), 192);
  assert.equal(icon192.readUInt32BE(20), 192);

  assert.deepEqual(icon512.subarray(0, 8), pngSig);
  assert.equal(icon512.readUInt32BE(16), 512);
  assert.equal(icon512.readUInt32BE(20), 512);

  assert.deepEqual(mask192.subarray(0, 8), pngSig);
  assert.equal(mask192.readUInt32BE(16), 192);
  assert.equal(mask192.readUInt32BE(20), 192);

  assert.deepEqual(mask512.subarray(0, 8), pngSig);
  assert.equal(mask512.readUInt32BE(16), 512);
  assert.equal(mask512.readUInt32BE(20), 512);

  assert.notEqual(Buffer.compare(icon512, mask512), 0, 'maskable 512 icon must have distinct safe-zone padding');

  assert.deepEqual(apple.subarray(0, 8), pngSig);
  assert.equal(apple.readUInt32BE(16), 180);
  assert.equal(apple.readUInt32BE(20), 180);

  // ICO header: 00 00 01 00 01 00
  assert.equal(fav.readUInt16LE(0), 0);
  assert.equal(fav.readUInt16LE(2), 1);
  assert.equal(fav.readUInt16LE(4), 1);
});
