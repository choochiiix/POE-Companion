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
    const read = async path => (await fetch('/poe2/' + path)).json();
    const data = {
      characters: await read('character/classes.json'),
      tree: await read('tree/tree.json'),
      items: await read('items/items.json'),
      skills: await read('skills/data.json'),
    };
    const xml = '<PathOfBuilding2><Build className="Warrior" level="10"/><Skills><Skill><Gem gemId="Metadata/Items/Gems/SkillGemSkewer" level="1" quality="0"/><Gem gemId="Metadata/Items/Gems/SupportGemBullseye" level="1" quality="0"/></Skill></Skills></PathOfBuilding2>';
    const imported = importPob(xml, data);
    return { skills: imported.build.poe2Skills, issues: imported.report.issues, xml: imported.build.pobSource.xml };
  });
  assert.equal(result.skills.length, 1);
  assert.equal(result.skills[0].supportMetadata['Metadata/Items/Gems/SupportGemBullseye'].level, 1);
  assert.ok(result.issues.every(issue => !issue.message.includes('support levels and quality are preserved but not calculated')));
  assert.ok(result.xml.join('').includes('SupportGemBullseye'));
} finally {
  await browser?.close();
  await server.close();
}
