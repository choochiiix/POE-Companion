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
    const { importPob } = await import('/src/features/poe2/interop/guidance.ts');
    const { evaluateBuild } = await import('/src/features/poe2/evaluation.ts');
    const read = async path => (await fetch('/poe2/' + path)).json();
    const data = {
      characters: await read('character/classes.json'),
      tree: await read('tree/tree.json'),
      items: await read('items/items.json'),
      skills: await read('skills/data.json'),
    };
    const xml = '<PathOfBuilding2><Build className="Warrior" level="10"/><Skills><Skill><Gem gemId="Metadata/Items/Gems/SkillGemSkewer" level="1" quality="0"/><Gem gemId="Metadata/Items/Gems/SupportGemBullseye" level="1" quality="0"/></Skill></Skills></PathOfBuilding2>';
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
    return { skills: imported.build.poe2Skills, originalSkills: [group], issues: originalIssues,
      xml: build.pobSource.xml, resolved, unverified, disabled, removed };
  });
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
