import test from 'node:test';
import assert from 'node:assert/strict';
import { STIL, HUELLE } from '../src/oberflaeche/huelle.js';

test('die Gestaltung bringt die Schrift selbst mit und lädt nichts von Google', () => {
  assert.ok(STIL.includes('@font-face') && STIL.includes('url("data:font/woff2;base64,'));
  assert.ok(!STIL.includes('googleapis') && !HUELLE.includes('googleapis'));
  assert.ok(STIL.indexOf('@font-face') < STIL.indexOf('.card {'));
});
