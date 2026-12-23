import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.getByRole('button', { name: 'PoE2', exact: true }).click();
  await page.getByRole('navigation', { name: 'App sections' })
    .getByRole('button', { name: 'Skill tree', exact: true }).click();
  const canvas = page.locator('.poe2-tree-canvas');
  await canvas.waitFor({ state: 'visible' });

  const mapPrevented = await canvas.evaluate(element => {
    const event = new WheelEvent('wheel', { deltaY: 240, bubbles: true, cancelable: true });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  });
  assert.equal(mapPrevented, true, 'Wheel over the map is canceled for zoom');

  const inspector = page.locator('.poe2-tree-inspector');
  const inspectorPrevented = await inspector.evaluate(element => {
    const event = new WheelEvent('wheel', { deltaY: 240, bubbles: true, cancelable: true });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  });
  assert.equal(inspectorPrevented, false, 'Wheel in tree details keeps its native scroll behavior');

  await canvas.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const before = await canvas.boundingBox();
  await page.mouse.move(before.x + 100, before.y + 100);
  const original = await canvas.evaluate(el => el.toDataURL());
  await page.mouse.wheel(0, -400);
  await page.waitForFunction(image => document.querySelector('.poe2-tree-canvas').toDataURL() !== image, original);
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(150);
  assert.equal((await canvas.boundingBox()).y, before.y, 'Zoom should keep the page still');
  await page.mouse.move(before.x + 100, before.y - 20);
  await page.mouse.wheel(0, -300);
  await page.waitForFunction(y => document.querySelector('.poe2-tree-canvas').getBoundingClientRect().y > y, before.y);
  console.log('PASS PoE2 map wheel zoom cancels page scroll; inspector and outside wheel remain native');
} finally {
  await browser?.close();
  server.close();
}
