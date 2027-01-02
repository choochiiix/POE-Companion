import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const rendererRequire = createRequire(new URL('../renderer/package.json', import.meta.url));
const { createServer } = await import(pathToFileURL(rendererRequire.resolve('vite')).href);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../renderer/', import.meta.url));
const server = await createServer({ root, server: { host: '127.0.0.1', port: 4338, strictPort: true } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  await page.route('**/import-test', route => route.fulfill({ contentType: 'text/html', body: '<html></html>' }));
  await page.goto('http://127.0.0.1:4338/import-test');
  const result = await page.evaluate(async () => {
    const { importPob, encodeCode, decodeCode } = await import('/src/features/poe2/interop/guidance.ts');
    const { evaluateBuild } = await import('/src/features/poe2/evaluation.ts');
    const read = async path => (await fetch('/poe2/' + path)).json();
    const data = {
      characters: await read('character/classes.json'),
      tree: await read('tree/tree.json'),
      items: await read('items/items.json'),
      skills: await read('skills/data.json'),
    };
    const xml = '<PathOfBuilding2><Build className="Warrior" level="10"/><Skills><Skill><Gem gemId="Metadata/Items/Gems/SkillGemSkewer" level="1" quality="0"/><Gem gemId="Metadata/Items/Gems/SupportGemBullseye" level="1" quality="0"/></Skill></Skills></PathOfBuilding2>';
    const root = data.tree.classStartNodeIds.Monk;
    const linked = data.tree.nodes[root].links.find(id => !data.tree.nodes[id].ascendancyId && data.tree.nodes[id].type !== 'classStart');
    const gem = data.skills.gems.find(g => g.name === 'Tempest Bell');
    const fixture = '<PathOfBuilding2><Build className="Monk" level="89" mainSocketGroup="1"/>' +
      '<Tree><Spec nodes="' + linked + ',99999999"><Overrides><VariantOverride nodeId="99999999" effectId="12"/></Overrides></Spec></Tree>' +
      '<Skills><Skill set1="true" set3="true" mainActiveSkill="nil"><Gem corrupted="true" corruptLevel="1" level="16" quality="20" gemId="' +
      gem.id + '" variantId="' + gem.card.variantId + '" skillId="' + gem.grantIds[0] + '"/></Skill></Skills></PathOfBuilding2>';
    const { importReview } = await import('/src/features/poe2/interop/review-model.ts');
    const timings = [];
    for (const size of [32, 2_096_000]) {
      const sample = fixture.replace('</PathOfBuilding2>', '<Notes>' + 'x'.repeat(size) + '</Notes></PathOfBuilding2>');
      const code = await encodeCode(sample);
      const start = performance.now();
      const decoded = await decodeCode(code);
      const parsed = performance.now();
      const candidate = importPob(decoded, data);
      const mapped = performance.now();
      importReview({}, candidate.build, candidate.report);
      const reviewed = performance.now();
      if (candidate.build.pobSource.xml.join('') !== sample) throw Error('Incomplete source round trip');
      timings.push({ bytes: sample.length, decode: parsed - start, resolution: mapped - parsed, review: reviewed - mapped });
    }
    const recovered = importPob(fixture, data);
    const { mapPob2Build } = await import('/src/features/poe2/pob2-mapping.ts');
    const shared = fixture.replace('set1="true"', 'set1="true" set2="true"')
      .replace('</Skill>', '<Gem gemId="UnknownFutureSupport" level="1" enabled="false"/></Skill>')
      .replace('</PathOfBuilding2>', '<Config><Input name="conditionCritRecently" boolean="false"/></Config></PathOfBuilding2>');
    const dual = importPob(shared,data);
    const exported = mapPob2Build(dual.build,data,{weaponSet:1,resistancePenalty:0,enemyResistance:0});
    const doc = new DOMParser().parseFromString(exported.xml,'application/xml');
    if (doc.querySelectorAll('Skill').length !== 1 || doc.querySelectorAll('Gem').length !== 2 ||
        !doc.querySelector('Skill[set2="true"] > Gem[gemId="UnknownFutureSupport"]') ||
        !doc.querySelector('Input[name="conditionCritRecently"][boolean="false"]'))
      throw Error('Unedited set assignments, disabled link or direct configuration lost');
    const partial = importPob(fixture.replace('99999999"><Overrides>',linked + ',99999999" treeVersion="future"><Overrides><AttributeOverride dexNodes="99999999"/>'),data);
    const pending = importPob(fixture.replace('<Overrides>', '<WeaponSet3 nodes="' + linked + '"/><Overrides>'), data);
    if (partial.build.tree.allocatedNodeIds.join() !== linked || !partial.omissions.some(row => row.includes('Duplicate passive')))
      throw Error('An unrelated invalid choice removed a connected allocation');
    if (pending.build.tree.allocatedNodeIds.length || !pending.build.pobSource.pendingNodes.includes(linked))
      throw Error('A set 3 passive became a shared allocation');
    const { parsePob2Item } = await import('/src/features/poe2/interop/pob2-items.ts');
    const gloves = parsePob2Item(['Rarity: RARE', 'Test', 'Fists of Stone', 'Item Level: 82',
      'Suffix: {range:0.5}HandWrapsGlobalMeleeSkillGemLevel2', 'Implicits: 0',
      '{suffix}+1 to Level of all Melee Skills', '{suffix}{range:0.5}+(10-12)% to Quality of all Skills'].join('\n'), data.items).instance;
    const bellStats = [true, false].map(allocated => {
      const character = { ...recovered.build, ascendancy: 'Martial Artist', equipment: { gloves },
        tree: { ...recovered.build.tree, allocatedNodeIds: allocated ? ['39595'] : [] } };
      const component = evaluateBuild(character, data).input.componentSelections?.[0];
      return [component?.level, component?.quality];
    });
    const conflict = importPob(fixture.replace(gem.grantIds[0], 'FutureGrant'), data);
    const { readSkillGroups } = await import('/src/features/poe2/skills-model.ts');
    const reread = readSkillGroups(recovered.build.poe2Skills, data.skills.gems);
    const impact = importPob(fixture.replace('corruptLevel="1"', 'statSetIndex="2"'),data);
    assertComponent(impact, 2);
    const shockwave = importPob(fixture.replace('corruptLevel="1"', 'statSetIndex="3" statSetIndexCalcs="3"'),data);
    assertComponent(shockwave, 3);
    function assertComponent(candidate, part) {
      if (candidate.build.poe2Skills[0]?.skillPart !== part) throw Error('Lost a supported Bell component');
    }
    const conflictPart = importPob(fixture.replace('corruptLevel="1"', 'statSetIndex="2" statSetIndexCalcs="3"'),data);
    if (conflictPart.build.poe2Skills.length) throw Error('Ambiguous Bell component activated');
    const otherPart = importPob(fixture.replace('corruptLevel="1"', 'statSetIndex="4"'),data);
    const imported = importPob(xml, data);
    const build = imported.build;
    const group = build.poe2Skills[0];
    const issue = { domain: 'skills', path: '/skills/legacy', sourceId: 'pob-1',
      status: 'unsupported', message: group.skillId + ' support levels and quality are preserved but not calculated',
      affectsCalculation: true };
    const originalIssues = [...imported.report.issues];
    build.pobSource.report.issues.push(issue);
    const blockers = () => evaluateBuild(build, data).input.sources.find(row => row.id === 'pob-source')?.unsupported ?? [];
    const resolved = blockers().includes(issue.message);
    const support = group.supports[0];
    group.supportMetadata[support].verified = false;
    const unverified = blockers().includes(issue.message);
    group.supportMetadata[support].enabled = false;
    const disabled = blockers().includes(issue.message);
    build.poe2Skills = [];
    const removed = blockers().includes(issue.message);
    return { reread, unsupportedPart:otherPart.build.poe2Skills, timings, bellStats, recovered: recovered.build, conflict: conflict.build.poe2Skills, linked, skills: imported.build.poe2Skills, originalSkills: [group], issues: originalIssues,
      xml: build.pobSource.xml, resolved, unverified, disabled, removed };
  });
  console.log('Synthetic import timings (ms)', result.timings);
  assert.deepEqual(result.recovered.tree.allocatedNodeIds, [result.linked]);
  assert.deepEqual(result.recovered.pobSource.pendingNodes, ['99999999']);
  assert.deepEqual(result.recovered.pobSource.pendingVariants, [{ sourceId: '99999999', effectId: 12 }]);
  assert.deepEqual(result.recovered.pobSource.report.counts.passives, { mapped: 1, total: 2 });
  assert.equal(result.recovered.poe2Skills.length, 1);
  const [bell] = result.recovered.poe2Skills;
  assert.deepEqual([bell.name, bell.level, bell.quality, bell.selected, bell.weaponSet], ['Tempest Bell',16,20,true,1]);
  assert.deepEqual(bell.sourceWeaponSets, [1,3]);
  assert.deepEqual(result.reread[0].sourceWeaponSets,[1,3]);
  assert.equal(result.reread[0].corrupted,true);
  assert.equal(result.reread[0].corruptLevel,1);
  assert.deepEqual(result.unsupportedPart,[]);
  assert.deepEqual(result.bellStats, [[17,31],[16,20]]);
  assert.deepEqual(result.conflict, []);
  assert.equal(result.originalSkills.length, 1);
  assert.equal(result.originalSkills[0].supportMetadata['Metadata/Items/Gems/SupportGemBullseye'].level, 1);
  assert.equal(result.resolved, false);
  assert.equal(result.unverified, true);
  assert.equal(result.disabled, false);
  assert.equal(result.removed, false);
  assert.ok(result.issues.every(issue => !issue.message.includes('support levels and quality are preserved but not calculated')));
  assert.ok(result.xml.join('').includes('SupportGemBullseye'));
} finally {
  await browser?.close();
  await server.close();
}
