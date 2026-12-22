import { once } from 'node:events';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { makeServer } from '../crafting-ui/server.mjs';
import { validateBuild } from '../renderer/src/features/poe2/platform.ts';
import { catalog, read, validation } from './poe2-phase34-evidence.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const build = read(validation + 'reference-driven/phase33-melee-support-inputs.json').fixtures[0].companionBuild;
const bow = catalog('items/items').bases.find(row => row.id.endsWith('/FourCrossbow1'));
const skills = catalog('skills/data').gems;
const siege = skills.find(row => row.name === 'Siege Cascade');
build.poe2Skills = [{ groupId: 'siege', name: siege.name, skillId: siege.id, level: 1, quality: 20,
  skillPart: 1, skillDefinitionId: 'siege_cascade', statSetId: 'SiegeCascadePlayer',
  selected: true, enabled: true, supports: [], weaponSet: 1 }];
build.weaponSets['1']['main-hand'] = { itemId: bow.id, baseId: bow.id, itemClass: bow.itemClass,
  baseType: bow.baseType, name: bow.name, requirements: bow.requirements, rarity: 'Normal',
  tags: bow.tags, level: 1, implicit: [], explicit: [], modifiers: [], baseStats: bow.baseStats };
validateBuild(build);
const server = makeServer();
server.listen(0,'127.0.0.1');
await once(server,'listening');
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [1440,390]) {
    const context = await browser.newContext({ viewport: { width, height: 940 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(12000);
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.evaluate(build => {
      localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(build));
      localStorage.setItem('poe-companion.game.v1', JSON.stringify('poe2'));
    }, build);
    const open = async () => {
      await page.reload();
      await page.getByRole('button',{ name: 'Character',exact: true }).click();
      await page.getByText('Conditional support context',{ exact:true }).click();
    };
    await open();
    const choose = async option => {
      await page.getByLabel('Enemy immobilised',{ exact:true }).click();
      await page.getByRole('listbox', { name:'Enemy immobilised options' })
        .getByRole('option',{ name:option, exact:true }).click();
    };
    const trace = page.locator('.poe2-calculations details').filter({ has: page.locator('summary',
      { hasText: 'Enemy immobilised ·' }) });
    await trace.locator('summary').focus();
    await page.keyboard.press('Enter');
    await trace.getByText(/Choose Yes or No/).waitFor();
    await choose('Yes');
    await trace.getByText(/Applied multiplier 2.4×/).waitFor();
    const output = page.locator('.poe2-calc-offence-summary');
    await output.waitFor();
    const before = await output.innerText();
    assert.doesNotMatch(before, /verified hit DPS/);
    await choose('No');
    await trace.getByText(/Applied multiplier 1×/).waitFor();
    assert.notEqual(await output.innerText(), before);
    assert.ok(await trace.evaluate(element => element.scrollWidth <= element.clientWidth + 2));
    await choose('Unknown');
    await output.waitFor({ state:'detached' });
    await open();
    await trace.locator('summary').filter({hasText:'Unspecified'}).waitFor();
    const scenario = structuredClone(build);
    for (const name of ['Raging Spirits','Cast on Block']) {
      const gem = skills.find(g => g.name === name), def = gem.skillDefinitions[0];
      scenario.poe2Skills.push({ groupId: def.id, name, skillId: gem.id, skillDefinitionId: def.id,
        statSetId: def.statSets[0].id, weaponSet: 1, level: 1, quality: 0, supports: [], enabled: true });
    }
    validateBuild(scenario);
    await page.evaluate(value => localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(value)), scenario);
    await open();
    for (const [title, first, second, expected] of [
      ['Summon limit','Casts in the last 5 s','Hits per cast',/10 active summons/],
      ['Energy gain','Blocks','Total socketed spell cast time (ms)',/2 resets · 75 Energy left/],
    ]) {
      const panel = page.locator('.poe2-calculations details').filter({ has: page.locator('summary',{hasText:title}) });
      await panel.locator('summary').focus();
      await page.keyboard.press('Enter');
      await panel.getByLabel(first).fill('11');
      await panel.getByLabel(second).fill(title === 'Summon limit' ? '2' : '1000');
      await panel.getByText(expected).waitFor();
      await panel.getByLabel(first).fill('-1');
      await panel.getByText(expected).waitFor({state:'detached'});
      assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 2));
    }
    for (const [name, part, fields, expected] of [
      ['Flameblast',0,[['Release stages','2']],/17.5–27.5 Fire/],
      ['Contagion',0,[['Observation window','10000'],['Application times','3000, 0, 9000'],['Prior spreads','4']],/9,?000 ms active/],
      ['Poisonburst Arrow',1,[['Observation window','5000'],['Base poison damage','100']],/440 damage/],
    ]) {
      const gem = skills.find(g => g.name === name), def = gem.skillDefinitions[0];
      const copy = structuredClone(build);
      Object.assign(copy.poe2Skills[0], { name, skillId: gem.id, skillDefinitionId: def.id,
        statSetId: def.statSets[part].id, skillPart: part + 1 });
      validateBuild(copy);
      await page.evaluate(value => localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(value)), copy);
      await open();
      const panel = page.locator('.poe2-calculations details').filter({ has: page.locator('summary',
        { hasText: /Channel release|Chaos debuff|Single poison/ }) });
      await panel.locator('summary').focus();
      await page.keyboard.press('Enter');
      for (const [field,value] of fields) await panel.getByLabel(field).fill(value);
      await panel.getByText(expected).waitFor();
      await panel.getByLabel(fields[0][0]).fill('-1');
      await panel.getByText(expected).waitFor({state:'detached'});
      assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 2));
    }
    for (const [name, label, fields, expected] of [
      ['Ball Lightning',/Hits enemies in range/, [['Active window','1000'],['First opportunity','0']],/5 event opportunities · last slot at 800 ms/],
      ['Ancestral Cry',/Requires 100 Glory/, [['Available Glory','99']],/1 more Glory required/],
      ['Cluster Grenade',/cannot Fork/, [['Proposed forks','3']],/0 allowed · 3 prevented/],
    ]) {
      const gem = skills.find(g => g.name === name), def = gem.skillDefinitions[0];
      const copy = structuredClone(build);
      Object.assign(copy.poe2Skills[0], { name, skillId: gem.id, skillDefinitionId: def.id,
        statSetId: def.statSets[0].id, skillPart: 1 });
      validateBuild(copy);
      await page.evaluate(value => localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(value)), copy);
      await open();
      const panel = page.locator('.poe2-calculations details').filter({has:page.locator('summary',{hasText:label})});
      await panel.locator('summary').focus();
      await page.keyboard.press('Enter');
      for (const [field,value] of fields) await panel.getByLabel(field).fill(value);
      await panel.getByText(expected).waitFor();
      await panel.getByLabel(fields[0][0]).fill('-1');
      await panel.getByText(expected).waitFor({state:'detached'});
      assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 2));
    }
    const breaker = structuredClone(read(validation + 'reference-driven/phase33-melee-support-inputs.json').fixtures[0].companionBuild);
    const mace = catalog('items/items').bases.find(row => row.id === breaker.weaponSets[1]['main-hand'].baseId);
    Object.assign(breaker.weaponSets[1]['main-hand'],{ implicit:[], modifiers:[], level:1,
      tags:mace.tags, baseStats:mace.baseStats });
    const link = skills.find(g => g.name === 'Armour Demolisher I').id;
    Object.assign(breaker.poe2Skills[0], {quality:20, supports:[link],
      supportMetadata:{[link]:{enabled:true,level:1,quality:0}}});
    validateBuild(breaker);
    await page.evaluate(value => localStorage.setItem('poe-companion.poe2.build.v1',JSON.stringify(value)),breaker);
    await open();
    const armour = page.locator('.poe2-calculations details').filter({has:page.locator('summary',
      {hasText:/Armour break per landed hit · 5.4/})});
    await armour.locator('summary').focus();
    await page.keyboard.press('Enter');
    await armour.getByText(/50% more Armour broken/).waitFor();
    assert.ok(await armour.evaluate(el => el.scrollWidth <= el.clientWidth + 2));
    assert.deepEqual(errors, []);
    await context.close();
    console.log('PASS Siege Cascade encounter, keyboard and reload at ' + width);
  }
} finally {
  await browser?.close();
  server.close();
}
