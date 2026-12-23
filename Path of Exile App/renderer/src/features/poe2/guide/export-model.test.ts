import test from 'node:test';
import assert from 'node:assert/strict';
import { localGuideAsset, safeStaticValue } from './export-model.ts';

const origin = 'http://127.0.0.1:4317/';
test('standalone export loads only same-origin versioned local raster images', () => {
  assert.equal(localGuideAsset('/poe2/items/art/123.webp', origin), '/poe2/items/art/123.webp');
  assert.equal(localGuideAsset(origin + 'poe2/tree/assets/skills.webp', origin), '/poe2/tree/assets/skills.webp');
  for (const unsafe of ['https://example.com/poe2/image.webp', '/other/image.png', '/poe2/../private.png',
    '/poe2/%2e%2e/private.png', '/poe2/image.svg', '/poe2/image.png?source=private',
    'data:image/png;base64,abc', 'javascript:alert(1)']) {
    assert.equal(localGuideAsset(unsafe, origin), null, unsafe);
  }
});

test('static style snapshot rejects URL expressions, markup injection and declarations', () => {
  assert.equal(safeStaticValue('grid'), true);
  assert.equal(safeStaticValue('rgba(0, 0, 0, 0.5)'), true);
  assert.equal(safeStaticValue('var(--guide-image-1)'), true);
  for (const unsafe of ['url(https://outside.example/image)', 'url(/poe2/art.webp)', 'background; display:none',
    'expression(alert(1))', 'javascript:alert(1)', 'data:image/png;base64,value', '<style>']) {
    assert.equal(safeStaticValue(unsafe), false, unsafe);
  }
});
