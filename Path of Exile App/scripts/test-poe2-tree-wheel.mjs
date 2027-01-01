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
  page.setDefaultTimeout(12000);
  await page.addInitScript(() => {
    const stroke = CanvasRenderingContext2D.prototype.stroke;
    CanvasRenderingContext2D.prototype.stroke = function (...args) {
      if (this.canvas.matches('.poe2-tree-canvas') && args[0] instanceof Path2D) {
        window.routeWidth = this.lineWidth;
      }
      return stroke.apply(this, args);
    };
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    // A portrait can be drawn straight from the class sheet or from a small
    // cached tile. Track the source cell all the way to its position on the map.
    const cells = new WeakMap();
    window.treeFrames = {};
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      const direct = image.src?.includes('/background-');
      const cell = direct ? { src: image.src, x: args[0], y: args[1] } : cells.get(image);
      if (cell && this.canvas.matches('.poe2-tree-canvas')) {
        const { a, e, f } = this.getTransform();
        const scale = direct ? a : a * args[2] / (2 * 1470);
        const key = [cell.src.split('/').pop(), cell.x, cell.y].join(':');
        window.treeFrames[key] = { ...cell, scale, cx: e, cy: f };
      } else if (direct) cells.set(this.canvas, cell);
      return draw.call(this, image, ...args);
    };
  });
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.getByRole('navigation', { name: 'App sections' })
    .getByRole('button', { name: 'Skill tree', exact: true }).click();
  const canvas = page.locator('.poe2-tree-canvas');
  await canvas.waitFor({ state: 'visible' });

  const choose = (field, label) => page.locator('.poe2-tree-page label')
    .filter({ hasText: field }).locator('select').first().selectOption({ label }, { force: true });
  const expectFrame = async (name, x, y) => {
    const key = ['background-' + name + '.webp', x, y].join(':');
    await page.waitForFunction(key => !!window.treeFrames[key], key);
    await page.evaluate(key => {
      Object.defineProperty(window, 'treePortrait', { configurable: true, get: () => window.treeFrames[key] });
    }, key);
  };
  await choose(/^Class/, 'Mercenary');
  await expectFrame('mercenary', 0, 0);
  await choose(/^Ascendancy/, 'Witchhunter');
  await expectFrame('mercenary', 0, 1500);
  assert.equal(await page.locator('.poe2-tree-intelligence').count(), 0);
  await page.locator('.poe2-tree-page').screenshot({ path: '.validation/tree-without-suggestions.png' });
  await page.waitForFunction(() => window.treePortrait.scale < .048);
  const portrait = await page.evaluate(() => window.treePortrait);
  const overview = await canvas.boundingBox();
  assert.ok(Math.abs(portrait.cx - overview.width / 2) < 2 && Math.abs(portrait.cy - overview.height / 2) < 2,
    'The active portrait must move to the center');
  await canvas.click({ position: { x: portrait.cx + 4.35 * portrait.scale * .82,
    y: portrait.cy + 694.4 * portrait.scale * .82 } });
  await page.locator('.poe2-tree-inspector').getByText('Witchbane', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Unpin', exact: true }).click();
  await page.getByRole('button', { name: 'Focus ascendancy' }).click();
  await page.waitForFunction(() => window.treePortrait.scale > .15);
  await canvas.screenshot({ path: '.validation/witchhunter-branch.png' });
  const bounds = await canvas.boundingBox();
  const { cx, cy, scale } = await page.evaluate(() => window.treePortrait);
  // Witchbane sits directly above the Mercenary start on the official Witchhunter branch.
  await page.mouse.click(bounds.x + cx + 4.35 * scale * .82, bounds.y + cy + 694.4 * scale * .82);
  await page.locator('.poe2-tree-inspector').getByText('Witchbane', { exact: true }).waitFor();
  // A new character has no earned ascendancy points. Exercise that guard before planning a path.
  await page.getByRole('button', { name: 'Allocate shortest path' }).click();
  await page.getByText('The allocation would exceed the available passive or ascendancy points.', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Refund node' }).count(), 0);
  const options = page.getByRole('button', { name: 'Tree options' });
  await options.click();
  await page.getByLabel('Ascendancy point budget', { exact: true }).fill('8');
  await options.click();
  await page.getByText(/Manual budgets are planning assumptions/).waitFor();
  await page.getByRole('button', { name: 'Allocate shortest path' }).click();
  await page.getByRole('button', { name: 'Refund node' }).waitFor();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  // Return to the full wheel before testing cursor-anchored zoom.
  await page.getByRole('button', { name: 'Unpin', exact: true }).click();
  await page.getByRole('button', { name: 'Fit tree', exact: true }).click();
  await page.waitForFunction(() => window.treePortrait.scale < .048);
  await canvas.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const { cx, cy } = window.treePortrait;
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: -1400, cancelable: true,
      clientX: rect.left + cx / devicePixelRatio, clientY: rect.top + cy / devicePixelRatio }));
  });
  await page.waitForFunction(() => window.treePortrait.scale > .04);
  await canvas.screenshot({ path: '.validation/tree-witchhunter.png' });
  const center = await page.evaluate(() => window.treePortrait);
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + center.cx, box.y + center.cy);
  await page.mouse.down();
  await page.mouse.move(box.x + center.cx + 50, box.y + center.cy, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(x => Math.abs(window.treePortrait.cx - x) < 2, center.cx + 50);
  await page.getByRole('button', { name: 'Fit tree', exact: true }).click();
  await choose(/^Ascendancy/, 'Not selected');
  await expectFrame('mercenary', 0, 0);
  await choose(/^Class/, 'Witch');
  await choose(/^Ascendancy/, 'Abyssal Lich');
  await expectFrame('witch', 1500, 1500);
  const initialScale = await page.evaluate(() => window.treePortrait.scale);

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
  await page.waitForFunction(scale => window.treePortrait.scale > scale, initialScale);
  assert.equal((await canvas.boundingBox()).y, before.y, 'Zoom should keep the page still');
  await page.mouse.move(before.x + 100, before.y - 20);
  await page.mouse.wheel(0, -300);
  await page.waitForFunction(y => document.querySelector('.poe2-tree-canvas').getBoundingClientRect().y > y, before.y);
  await page.setViewportSize({ width: 1679, height: 947 });
  await choose(/^Class/, 'Monk');
  await choose(/^Ascendancy/, 'Acolyte of Chayula');
  await page.getByRole('button', { name: 'Focus ascendancy' }).click();
  await canvas.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expectFrame('monk', 1500, 1500);
  await page.waitForFunction(() => window.treePortrait.scale > .15);
  const area = await canvas.boundingBox();
  const view = await page.evaluate(() => window.treePortrait);
  // Centered Monk3 coordinates in the pinned tree snapshot.
  const at = (x, y) => [area.x + view.cx + x * view.scale, area.y + view.cy + y * view.scale];
  const [archonX, archonY] = at(-491.303, -965.025);
  await page.evaluate(() => { window.routeWidth = 0; });
  await page.mouse.move(archonX, archonY);
  await inspector.getByText('4 ascendancy points', {exact: true}).waitFor({timeout: 3000});
  await page.waitForFunction(scale => window.routeWidth > 14 * scale, view.scale, {timeout: 3000});
  await canvas.screenshot({ path: '.validation/archon-route.png' });
  // The first segment must be drawn even for a single point.
  await page.evaluate(() => { window.routeWidth = 0; });
  await page.mouse.move(...at(575.681, -680.821));
  await inspector.getByText('1 ascendancy point', {exact: true}).waitFor({timeout: 3000});
  await page.waitForFunction(() => window.routeWidth > 0, null, {timeout: 3000});
  const [x, y] = at(1008.559, 409.295);
  const other = at(572.073, 389.689);
  const keepers = inspector.getByRole('heading', { name: 'Order of the Keepers' });
  await page.mouse.move(x - 12, y);
  await keepers.waitFor({ timeout: 3000 });
  await inspector.getByText('Click to pin and inspect', { exact: true }).waitFor();
  assert.equal(await inspector.evaluate(el => getComputedStyle(el).pointerEvents), 'none',
    'A hover card cannot intercept node clicks or drag gestures');
  assert.equal(await canvas.evaluate(el => el.style.cursor), 'pointer');
  await page.mouse.down();
  await page.mouse.move(x - 9, y);
  await page.mouse.up();
  await inspector.getByRole('button', { name: 'Unpin' }).waitFor({ timeout: 3000 });
  assert.notEqual(await inspector.evaluate(el => getComputedStyle(el).pointerEvents), 'none',
    'A pinned node exposes interactive controls');
  await page.mouse.move(...other);
  assert.ok(await keepers.isVisible(), 'Crossing another node must retain the pin');
  assert.equal(await page.evaluate(() => window.treePortrait.cx), view.cx);
  await inspector.getByRole('button', { name: 'Keeper of the Flame' }).hover();
  await page.getByRole('dialog', { name: 'Keeper of the Flame' }).waitFor({ timeout: 3000 });
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Keeper of the Flame' }).waitFor({state: 'hidden'});
  assert.ok(await keepers.isVisible(), 'Dismissing a skill preview retains its pinned node');
  await page.mouse.move(...other);
  await page.mouse.down();
  await page.mouse.move(other[0] - 35, other[1]);
  assert.equal(await canvas.evaluate(el => el.style.cursor), 'grabbing');
  await page.mouse.move(...other);
  await page.mouse.up();
  assert.ok(await keepers.isVisible(), 'Dragging back to the origin must not trigger a click');
  await page.mouse.click(...other);
  await inspector.getByRole('heading', { name: 'Threads of Chaos' }).waitFor({ timeout: 3000 });
  await inspector.getByRole('button', { name: 'Unpin' }).click();
  await page.mouse.move(x, y);
  await keepers.waitFor({ timeout: 3000 });
  console.log('PASS edge hits, click jitter, stable pin, skill preview, drag return and unpin');
  const beforeResize = await page.evaluate(() => ({
    width: document.querySelector('.poe2-tree-canvas').clientWidth,
    height: document.querySelector('.poe2-tree-canvas').clientHeight,
    ...window.treePortrait,
  }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(previous => {
    const canvas = document.querySelector('.poe2-tree-canvas');
    const camera = window.treePortrait;
    return canvas.clientWidth !== previous.width && canvas.clientHeight !== previous.height &&
      Math.abs(camera.scale - previous.scale) < .000001 &&
      Math.abs(camera.cx - previous.cx - (canvas.clientWidth - previous.width) / 2) < 2 &&
      Math.abs(camera.cy - previous.cy - (canvas.clientHeight - previous.height) / 2) < 2;
  }, beforeResize);
  console.log('PASS manual tree zoom and center are preserved across viewport resize');
  await page.getByRole('button', { name: 'Fit tree', exact: true }).click();
  await canvas.screenshot({ path: '.validation/tree-lich-mobile.png' });
  console.log('PASS PoE2 class and ascendancy art follows selection, pan and zoom');
  console.log('PASS PoE2 map wheel zoom cancels page scroll; inspector and outside wheel remain native');
} finally {
  await browser?.close();
  server.close();
}
