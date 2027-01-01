import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { makeServer } from '../crafting-ui/server.mjs';
import { workshopControls } from './poe2-workshop-browser.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser, page;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
  page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(origin + '/')) errors.push(request.url());
  });
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const read = key => page.evaluate(key => JSON.parse(localStorage.getItem('poe-companion.poe2.' + key + '.v1')), key);
  const build = () => read('build');
  const vault = async () => (await read('item-vault'))?.entries ?? [];
  const instanceRolls = instance => instance.explicit.map(row => ({
    id: row.id,
    origin: row.origin,
    sourceId: row.sourceId,
    values: Object.fromEntries(row.stats.map(stat => [stat.id, stat.min])),
  }));
  const transferRoll = row => ({ id: row.id, values: row.values, origin: row.origin, sourceId: row.sourceId });
  const ws = workshopControls(page);

  await page.goto(origin);
  await page.evaluate(() => {
    localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify({ level: 82, className: 'Warrior' }));
  });
  await page.reload();
  await page.getByRole('navigation', { name: 'App sections' }).getByRole('button', { name: 'Crafting', exact: true }).click();
  await page.locator('#poe2CraftingPanel .ws-board').waitFor();
  const initialBuild = await build();
  const initialVault = await vault();

  // A completed legal Desecrated Rawhide Belt keeps its actual chosen roll and bone identity.
  await ws.start({ base: 'Rawhide Belt', rarity: 'rare', level: 80, seed: 2718 });
  await ws.apply('Preserved Collarbone');
  await button('Reveal at Well of Souls').click();
  const offers = page.locator('input[name="well-option"]');
  assert.ok(await offers.count() > 0, 'bone must present legal Desecrated choices');
  const pendingBuild = await build();
  assert.deepEqual(pendingBuild, initialBuild, 'starting or pending a handoff must not change equipment');
  assert.deepEqual(await vault(), initialVault, 'starting or pending a handoff must not change the Vault');
  assert.equal(await button('Save to vault').count(), 0, 'pending choice must block save handoff');
  await offers.first().check();
  await button('Confirm choice').click();
  assert.deepEqual(await vault(), initialVault, 'resolving a choice must not save implicitly');
  const beltRaw = (await ws.item.innerText());
  assert.match(beltRaw, /Desecrated suffix|Desecrated prefix|desecrated/i);
  await button('Save to vault').click();
  assert.equal((await vault()).length, initialVault.length + 1, 'Vault changes only after Save to vault');
  const beltEntry = (await vault()).at(-1);
  assert.ok(beltEntry?.snapshot.raw, 'completed belt must save as an exact copy');
  const beltRolls = beltEntry.snapshot.raw.modifiers;
  const desecrated = beltRolls.find(row => row.origin === 'desecrated');
  assert.ok(desecrated, 'saved belt must retain desecrated origin');
  assert.equal(desecrated.sourceId, 'Metadata/Items/Currency/AbyssalBenchTicketJewellery');
  assert.ok(Object.keys(desecrated.values).length, 'saved Desecrated raw values must be present');
  assert.deepEqual(await build(), initialBuild, 'Save to Vault must not equip the item');

  // Recover the vault copy into Workshop, verify the exact roll, then explicitly equip it.
  await button('Vault & equipment').click();
  const copyBelt = page.getByRole('button', { name: 'Craft a copy', exact: true }).last();
  await copyBelt.click();
  assert.deepEqual((await vault()).at(-1).snapshot.raw.modifiers, beltRolls, 'recovered belt raw rolls');
  assert.deepEqual(await build(), initialBuild, 'Craft a copy must not change equipment');
  await button('Equip in PoE2 build').click();
  const equippedBelt = (await build()).equipment.belt;
  assert.ok(equippedBelt, 'explicit equip stores the belt');
  assert.equal(equippedBelt.craftedId, beltEntry.snapshot.raw.craftedId);
  assert.deepEqual(instanceRolls(equippedBelt).filter(row => row.origin === 'desecrated').map(transferRoll),
    [transferRoll(desecrated)]);

  // Recovering an equipped item also starts an independent copy and preserves every raw roll.
  await button('Vault & equipment').click();
  await page.getByRole('button', { name: /Recover a copy/ }).click();
  const recoveredBeltText = await ws.item.innerText();
  assert.match(recoveredBeltText, /Rawhide Belt/);
  assert.deepEqual((await build()).equipment.belt, equippedBelt, 'recovery must not mutate equipped data');
  await button('Save to vault').click();
  assert.deepEqual((await vault()).at(-1).snapshot.raw.modifiers, beltRolls,
    'vault → equipped → recovered → vault must preserve every raw roll and source');

  // Perfect Essence of Haste: preserve source and rolled values through vault/recovery/equip.
  const vaultBeforeWeapon = await vault();
  await ws.start({ base: 'Broadsword', rarity: 'rare', level: 85, seed: 420 });
  await ws.apply('Perfect Essence of Haste');
  await button('Save to vault').click();
  assert.equal((await vault()).length, vaultBeforeWeapon.length + 1);
  const weaponEntry = (await vault()).at(-1);
  assert.ok(weaponEntry.snapshot.raw, 'Perfect Essence weapon must have an exact raw snapshot');
  const hasteRoll = weaponEntry.snapshot.raw.modifiers.find(row => row.origin === 'essence');
  assert.ok(hasteRoll, 'Perfect Essence source modifier must be retained');
  assert.equal(hasteRoll.sourceId, 'Metadata/Items/Currency/CurrencyPerfectEssenceSpeed');
  assert.ok(Object.keys(hasteRoll.values).length, 'Perfect Essence values must be stored');
  const hasteRaw = structuredClone(hasteRoll);
  await button('Vault & equipment').click();
  await page.getByRole('button', { name: 'Craft a copy', exact: true }).last().click();
  const copiedHaste = (await vault()).at(-1).snapshot.raw.modifiers.find(row => row.origin === 'essence');
  assert.deepEqual(copiedHaste, hasteRaw, 'essence values and source must survive repeated copy');
  assert.deepEqual((await build()).equipment.belt, equippedBelt, 'weapon recovery must not alter the belt');
  assert.equal((await build()).weaponSets?.['1']?.['main-hand'], undefined, 'saved/copy weapon is not equipped implicitly');
  await button('Equip in PoE2 build').click();
  const equippedWeapon = (await build()).weaponSets['1']['main-hand'];
  assert.ok(equippedWeapon, 'weapon equips only after explicit action');
  assert.deepEqual(transferRoll(instanceRolls(equippedWeapon).find(row => row.id === hasteRoll.id)),
    transferRoll(hasteRaw));

  // A socket-bound augment round-trips by canonical identity and remains non-replaceable.
  await ws.start({ base: 'Stocky Mitts', rarity: 'normal', level: 70, seed: 604 });
  const buildBeforeGlove = await build();
  const vaultBeforeGlove = await vault();
  await ws.apply('Artificer\'s Orb');
  const socketBoundId = 'Metadata/Items/SoulCores/SoulCoreSpecial31';
  const augments = page.locator('#poe2CraftingPanel [aria-label="Crafting currencies"]');
  await augments.getByRole('searchbox').fill("Atziri's Soul Core of Alacrity");
  await augments.getByRole('button', { name: /Atziri's Soul Core of Alacrity/ }).click();
  assert.equal(await button('Insert augment').isEnabled(), true, await ws.inspector.innerText());
  const socketPreview = button(/Preview .*Test Atziri/);
  await socketPreview.waitFor();
  await button('More actions').click();
  const craftPreview = button(/Preview .*Compare crafted item with build/);
  await craftPreview.waitFor();
  await ws.item.getByText('Compare all slots', { exact: true }).click();
  const penalty = ws.item.getByLabel('Campaign penalty (%)');
  await penalty.clear();
  assert.equal(await socketPreview.count(), 0);
  assert.equal(await craftPreview.count(), 0);
  assert.ok(await button('Insert augment').isEnabled());
  await penalty.fill('0');
  await socketPreview.waitFor();
  await craftPreview.waitFor();
  await button('More actions').click();
  await button('Insert augment').click();
  assert.match(await page.locator('[aria-label="Current item"]').innerText(), /Atziri.s Soul Core of Alacrity/);
  await button('Save to vault').click();
  assert.equal((await vault()).length, vaultBeforeGlove.length + 1);
  const gloveEntry = (await vault()).at(-1);
  assert.ok(gloveEntry.snapshot.raw, 'socket-bound augment must save as exact: ' + await page.locator('[aria-label="Current item"]').innerText());
  assert.equal(gloveEntry.snapshot.raw.sockets[0]?.id, socketBoundId,
    await page.locator('[aria-label="Current item"]').innerText());
  assert.deepEqual(await build(), buildBeforeGlove, 'vault save is read-only');
  await button('Vault & equipment').click();
  await page.getByRole('button', { name: 'Craft a copy', exact: true }).last().click();
  assert.equal((await vault()).at(-1).snapshot.raw.sockets[0].id, socketBoundId);
  assert.deepEqual((await build()).weaponSets['1']['main-hand'], equippedWeapon, 'glove copy must not mutate weapon');
  await button('Equip in PoE2 build').click();
  const equippedGloves = (await build()).equipment.gloves;
  assert.equal(equippedGloves.sockets[0].id, socketBoundId, 'explicit equip must keep the socket-bound identity');
  assert.equal(equippedGloves.sockets[0].socketBound, true);
  await button('Vault & equipment').click();
  await page.locator('.ws-copy .ws-inline').filter({ hasText: /gloves/i })
    .getByRole('button', { name: 'Recover a copy', exact: true }).click();
  assert.equal((await build()).equipment.gloves.sockets[0].id, socketBoundId, 'recovery must leave equipped gloves intact');
  await button('Save to vault').click();
  assert.deepEqual((await vault()).at(-1).snapshot.raw.sockets[0], { id: socketBoundId, socketBound: true },
    'socket-bound identity must survive vault → equip → recover → vault');

  // Native Grasping Ring socket: resolve Carved Tenacity as Gloves and retain the exact slot through reload.
  const buildBeforeRing = await build();
  const vaultBeforeRing = await vault();
  await ws.start({ base: 'Grasping Ring', rarity: 'rare', level: 85, seed: 1 });
  assert.equal(await ws.item.locator('.ws-sockets button').count(), 1, 'Grasping Ring has one native Gloves socket');
  await ws.view('Library');
  await ws.search.fill('Carved Tenacity');
  await ws.option('Carved Tenacity').click();
  await ws.inspector.getByRole('heading', { name: 'Carved Tenacity', exact: true }).waitFor();
  assert.equal(await button('Insert augment').isEnabled(), true, await ws.inspector.innerText());
  const glovesEffect = 'Enemies you Critically Hit get 100% reduced Life Regeneration Rate for 4 seconds';
  const unrelatedEffects = [
    'Your speed is unaffected by Slows while Sprinting',
    'Enemies have no Critical Damage Bonus for 4 seconds after you Blind them',
  ];
  assert.match(await ws.inspector.innerText(), new RegExp(glovesEffect.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  for (const effect of unrelatedEffects) assert.equal((await ws.inspector.innerText()).includes(effect), false);
  await button('Insert augment').click();
  assert.match(await ws.item.innerText(), new RegExp(glovesEffect.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  for (const effect of unrelatedEffects) assert.equal((await ws.item.innerText()).includes(effect), false);
  const nativeSocketRaw = {
    baseId: 'Metadata/Items/Rings/FourRingB6',
    implicitRolls: [{ id: 'RingImplicitGloveSocket', values: { local_item_benefit_socketable_as_if_gloves: 1 } }],
    sockets: [{ id: 'Metadata/Items/SoulCores/CarvedTenacity' }],
  };
  await button('Save to vault').click();
  assert.equal((await vault()).length, vaultBeforeRing.length + 1);
  const graspingEntry = (await vault()).at(-1);
  assert.equal(graspingEntry.snapshot.status, 'structured');
  assert.equal(graspingEntry.snapshot.raw.baseId, nativeSocketRaw.baseId);
  assert.deepEqual(graspingEntry.snapshot.raw.implicitRolls, nativeSocketRaw.implicitRolls);
  assert.deepEqual(graspingEntry.snapshot.raw.sockets, nativeSocketRaw.sockets);
  assert.deepEqual(graspingEntry.snapshot.item.sockets[0].effects, [glovesEffect],
    'stored Carved Tenacity socket must contain only its Gloves effect');
  assert.deepEqual(await build(), buildBeforeRing, 'saving the ring must not equip it');

  await page.reload();
  await page.locator('#poe2CraftingPanel .ws-board').waitFor();
  const persistedRing = (await vault()).find(entry => entry.id === graspingEntry.id);
  assert.deepEqual(persistedRing, graspingEntry, 'native ring socket and implicit must survive reload');
  await button('Vault & equipment').click();
  await page.locator('.ws-copy .ws-inline').filter({ hasText: 'Rare Grasping Ring' })
    .getByRole('button', { name: 'Craft a copy', exact: true }).click();
  assert.deepEqual((await build()), buildBeforeRing, 'Craft a copy must not equip the ring');
  assert.match(await ws.item.innerText(), /1 · Carved Tenacity/);
  await ws.select('Equip destination', 'ring-one');
  await button('Equip in PoE2 build').click();
  const equippedRing = (await build()).equipment['ring-one'];
  assert.equal(equippedRing.sockets[0].id, nativeSocketRaw.sockets[0].id);
  assert.deepEqual(equippedRing.rawImplicitRolls, nativeSocketRaw.implicitRolls);

  // Recover the equipped ring as an independent crafting copy, add real Flesh Catalyst quality,
  // and verify that only effective display values scale while raw rolls remain unchanged.
  const equippedBeforeCatalyst = await build();
  await button('Vault & equipment').click();
  await page.locator('.ws-copy .ws-inline').filter({ hasText: 'Ring 1' })
    .getByRole('button', { name: 'Recover a copy', exact: true }).click();
  assert.deepEqual(await build(), equippedBeforeCatalyst, 'Craft Equipped starts a copy without replacing the item');
  const lifeBefore = (await vault()).find(entry => entry.id === graspingEntry.id).snapshot.raw.modifiers
    .find(row => row.id === 'IncreasedLife1');
  assert.ok(lifeBefore, 'deterministic level 85 ring seed includes a Life roll');
  await ws.apply('Flesh Catalyst');
  for (let quality = 1; quality < 20; quality++) await button('Apply Flesh Catalyst').click();
  await page.getByText('Flesh Catalyst · Quality +20%', { exact: true }).waitFor();
  await button('Save to vault').click();
  const catalystEntry = (await vault()).at(-1);
  assert.equal(catalystEntry.snapshot.raw.qualityType, 'Flesh Catalyst');
  assert.equal(catalystEntry.snapshot.raw.quality, 20);
  const lifeAfterCatalyst = catalystEntry.snapshot.raw.modifiers.find(row => row.id === lifeBefore.id);
  assert.deepEqual(lifeAfterCatalyst.values, lifeBefore.values, 'Flesh Catalyst must not overwrite the raw Life roll');
  const lifeDisplay = catalystEntry.snapshot.item.explicit.find(row => row.id === lifeBefore.id)
    .stats.find(stat => stat.id === 'base_maximum_life');
  assert.equal(lifeDisplay.min, Math.trunc(lifeBefore.values.base_maximum_life * 1.2));
  assert.notEqual(lifeDisplay.min, lifeBefore.values.base_maximum_life, 'Flesh Catalyst must change displayed Life');
  assert.deepEqual(catalystEntry.snapshot.raw.sockets, nativeSocketRaw.sockets, 'Catalyst must retain the native augment');
  assert.deepEqual(await build(), equippedBeforeCatalyst, 'crafting a recovered copy must leave equipped data unchanged');

  await button('Vault & equipment').click();
  await page.getByRole('button', { name: 'Craft a copy', exact: true }).last().click();
  const recoveredCatalyst = (await vault()).find(entry => entry.id === catalystEntry.id);
  assert.deepEqual(recoveredCatalyst.snapshot.raw.modifiers.find(row => row.id === lifeBefore.id).values, lifeBefore.values);
  assert.equal(recoveredCatalyst.snapshot.item.explicit.find(row => row.id === lifeBefore.id)
    .stats.find(stat => stat.id === 'base_maximum_life').min, lifeDisplay.min, 'reload recovery must not double-apply Catalyst');
  assert.deepEqual(recoveredCatalyst.snapshot.raw.sockets, nativeSocketRaw.sockets);
  await ws.select('Equip destination', 'ring-one');
  await button('Equip in PoE2 build').click();
  const equippedCatalystRing = (await build()).equipment['ring-one'];
  assert.equal(equippedCatalystRing.quality, 20);
  assert.equal(equippedCatalystRing.rawExplicitRolls.find(row => row.id === lifeBefore.id).values.base_maximum_life,
    lifeBefore.values.base_maximum_life);
  assert.equal(equippedCatalystRing.explicit.find(row => row.id === lifeBefore.id)
    .stats.find(stat => stat.id === 'base_maximum_life').min, lifeDisplay.min);
  assert.deepEqual(equippedCatalystRing.sockets[0], catalystEntry.snapshot.item.sockets[0]);

  assert.deepEqual(errors, [], 'browser/runtime errors or external requests');
  console.log('PASS Desecrated belt, Perfect Essence weapon, socket-bound and native sockets, catalyst raw/display rolls, reload, explicit handoffs, and negative pending guard');
} catch (error) {
  if (browser) console.error((await page.locator('main').innerText().catch(() => '')).slice(-1800));
  console.error(error);
  throw error;
} finally {
  await browser?.close();
  server.close();
}
