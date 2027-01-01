import { makeServer } from '../crafting-ui/server.mjs';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const readBuild = () => page.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')));
  await page.goto('http://127.0.0.1:' + server.address().port + '/#character');
  await page.getByRole('spinbutton',{name:'Character level'}).fill('72')
  await page.getByRole('spinbutton',{name:'Character level'}).blur()
  const working = await readBuild()
  const gem = (await (await page.request.get('http://127.0.0.1:'+server.address().port+'/poe2/skills/data.json')).json()).gems.find(g=>g.selectable&&g.kind==='active'&&!g.tags.includes('meta'))
  await button('Settings').click();
  const formats = page.getByRole('dialog').getByText('Other formats · native build JSON, GGG .build and PoB2', { exact: true });
  await formats.click();
  const xml = `<PathOfBuilding2><Build className="Warrior" ascendClassName="None" level="80"/><Tree activeSpec="1"><Spec title="Main" classInternalId="1" ascendancyInternalId="" nodes="3936,999999"><WeaponSet1 nodes="3936"/><WeaponSet2 nodes="999998"/></Spec></Tree><Skills><Skill set1="true" set2="true"><Gem gemId="${gem.id}" level="1" quality="0"/></Skill></Skills><Items><Item id="1">Rarity: RARE
Test Band
Iron Ring
Item Level: 80
Implicits: 0
+60 to maximum Life</Item><ItemSet id="1"><Slot name="Ring 1" itemId="1"/></ItemSet></Items><Config><Input name="enemyLevel" value="83"/></Config></PathOfBuilding2>`;
  const input = page.getByRole('textbox', { name: 'Guidance JSON, XML or local code' });
  await button('Review import').waitFor();
  assert.equal(await button('Review import').isDisabled(), true);
  await input.fill(xml);
  await formats.click();
  await input.waitFor({ state: 'hidden' });
  await formats.click();
  assert.equal(await input.inputValue(), xml);
  await button('Review import').click();
  const review = page.getByRole('region', { name: 'Review imported build' });
  await review.waitFor();
  assert.ok(await review.evaluate(el => document.activeElement === el.closest('.poe2-foreign-proposal')));
  await review.getByRole('button', { name: 'Source details', exact: true }).click();
  await review.getByText(/Passive 999999/).first().waitFor();
  await review.getByText('Inspect validated build JSON', { exact: true }).click();
  const preview = await review.locator('.import-review-source pre').innerText();
  assert.ok(!JSON.parse(preview).tree.allocatedNodeIds.includes('999999'));
  assert.match(preview, /ring-one/)
  assert.match(preview, /60 to maximum Life/)
  assert.match(preview, /"weaponSet": 2/)
  await button('Create separate variant').click();
  assert.deepEqual(await readBuild(),working);

  assert.deepEqual(errors, []);
  console.log('PASS PoB2 preview, passive omission, separate variant and working build preservation');

  await input.fill('<PathOfBuilding><Build/></PathOfBuilding>');
  await button('Review import').click();
  await page.getByText(/Expected a PoB2 build document/).waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS invalid legacy root rejection');
} finally {
  await browser?.close();
  server.close();
}
