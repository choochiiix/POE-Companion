import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');

// Observe the actual offscreen layers composited into each frame without
// exposing renderer state or changing how the tree draws.
function observeHeat() {
  const layers = new WeakSet(), seen = new WeakSet();
  const frame = window.heatFrame = { opacity: 0, layers: 0 };
  const proto = CanvasRenderingContext2D.prototype;
  const { putImageData, fillRect, drawImage } = proto;
  proto.putImageData = function (...args) {
    layers.add(this.canvas);
    return putImageData.apply(this, args);
  };
  proto.fillRect = function (...args) {
    if (args[0] === 0 && args[1] === 0 && this.canvas.matches('.poe2-tree-canvas')) {
      frame.opacity = 0;
    }
    return fillRect.apply(this, args);
  };
  proto.drawImage = function (image, ...args) {
    if (layers.has(image) && this.canvas.matches('.poe2-tree-canvas')) {
      if (!seen.has(image)) {
        seen.add(image);
        frame.layers++;
      }
      frame.opacity = this.globalAlpha;
      frame.left = args[0];
    }
    return drawImage.call(this, image, ...args);
  };
}

let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(observeHeat);
    await page.goto('http://127.0.0.1:' + server.address().port + '/#tree');
    const canvas = page.locator('.poe2-tree-canvas');
    await canvas.waitFor();
    const readBuild = () => page.evaluate(() => localStorage.getItem('poe-companion.poe2.build.v1'));
    const saved = await readBuild();
    const panel = page.locator('.poe2-heatmap');
    const button = name => panel.getByRole('button', { name, exact: typeof name === 'string' });
    const matches = panel.locator('.poe2-heatmap-match');
    const frame = () => page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.heatFrame)))));
    await page.getByRole('button', { name: /^Stat heatmap/ }).click();
    await page.waitForFunction(() => window.heatFrame.opacity === 1);
    assert.match(await panel.innerText(), /184 matching nodes/);
    assert.equal(await button(/^Hotspots/).getAttribute('aria-pressed'), 'true');
    const start = await frame();
    const colours = await canvas.evaluate(element => {
      const pixels = element.getContext('2d').getImageData(0, 0, element.width, element.height).data;
      let red = 0, blue = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] > 220 && pixels[i + 1] < 95 && pixels[i + 2] < 80) red++;
        if (pixels[i] < 80 && pixels[i + 1] < 110 && pixels[i + 2] > 180) blue++;
      }
      return { red, blue };
    });
    assert.ok(colours.red > 5 && colours.blue > 100, 'Both hot and cool areas are visible');
    const box = await canvas.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 35, y + 10, { steps: 4 });
    await page.mouse.up();
    assert.ok((await frame()).left > start.left + 20, 'Heat pans with the tree');

    const zoom = page.getByRole('button', { name: 'Zoom in', exact: true });
    let previous = 1, faded = false;
    for (let i = 0; i < 18 && previous > 0; i++) {
      await zoom.click();
      const { opacity, layers } = await frame();
      assert.equal(layers, start.layers, 'Moving the camera reuses the same field');
      assert.ok(opacity <= previous);
      if (opacity > 0 && opacity < 1) faded = true;
      previous = opacity;
    }
    assert.ok(faded && previous === 0, 'The field fades progressively to transparent');
    await button('Fit matches').click();
    await page.waitForFunction(() => window.heatFrame.opacity > .9);
    const first = matches.first();
    const label = await first.locator('strong').textContent();
    const rating = (await first.locator('.poe2-heatmap-rating').textContent()).split(' · ')[0];
    await first.press('Enter');
    const pin = page.locator('.poe2-tree-inspector[data-pinned=true]');
    await pin.waitFor();
    assert.ok((await pin.innerText()).includes(label));
    assert.ok((await pin.locator('.poe2-heatmap-rating').textContent()).startsWith(rating));
    assert.equal((await frame()).opacity, 0);
    await button('Fit matches').click();
    await pin.waitFor({ state: 'hidden' });
    assert.equal((await frame()).layers, start.layers);
    await button(/^All matches/).click();
    await button('Next').click();
    await page.waitForFunction(() => document.activeElement.matches('.poe2-heatmap-match'));
    assert.match(await panel.innerText(), /Page 2 of/);
    assert.ok(await first.evaluate(element => element === document.activeElement));

    const source = panel.getByLabel('Source text');
    await source.fill('+5% to Fire Resistance');
    assert.equal(await matches.count(), 4);
    assert.equal(await panel.locator('.poe2-heatmap-line').filter({ hasText: '+5% to Fire Resistance' }).count(), 4);
    assert.ok((await frame()).layers > start.layers);
    await panel.locator('li > button[aria-label^="Queue "]:enabled').first().click();
    await page.getByRole('button', { name: 'Route planner 1', exact: true }).waitFor();
    await button(/^Remove .* route goal$/).click();
    await panel.getByLabel('Stat family', { exact: true }).click();
    await page.getByRole('listbox', { name: 'Stat family options' })
      .getByRole('option', { name: 'Damage', exact: true }).click();
    await panel.getByText(/No source lines match/).waitFor();
    assert.equal((await frame()).opacity, 0);
    await source.fill('');
    await page.waitForFunction(() => window.heatFrame.opacity > .9);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await button('Clear heatmap').click();
    assert.equal((await frame()).opacity, 0);
    assert.equal(await matches.count(), 0);
    await button('Close tools').click();
    assert.equal(await readBuild(), saved, 'Exploring heat must leave the active build unchanged');
    assert.deepEqual(errors, []);
    console.log('Stat heatmap passed at ' + width + 'px', colours);
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
}
