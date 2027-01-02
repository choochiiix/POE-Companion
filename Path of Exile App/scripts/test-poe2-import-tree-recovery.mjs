import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const rendererRequire = createRequire(new URL('../renderer/package.json', import.meta.url));
const { createServer } = await import(pathToFileURL(rendererRequire.resolve('vite')).href);
const { chromium } = require('playwright');
const server = await createServer({ root: fileURLToPath(new URL('../renderer/', import.meta.url)), server: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  await page.route('**/tree-test', route => route.fulfill({ contentType: 'text/html', body: '<html></html>' }));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/tree-test`);
  const result = await page.evaluate(async () => {
    const { importPob } = await import('/src/features/poe2/interop/guidance.ts');
    const read = async path => (await fetch('/poe2/' + path)).json();
    const data = { characters: await read('character/classes.json'), tree: await read('tree/tree.json'),
      items: await read('items/items.json'), skills: await read('skills/data.json') };
    const root = data.tree.classStartNodeIds.Monk;
    const bridge = data.tree.nodes[root].links.find(id => !data.tree.nodes[id].ascendancyId && data.tree.nodes[id].type !== 'classStart');
    const child = data.tree.nodes[bridge].links.find(id => id !== root && !data.tree.nodes[id].ascendancyId && data.tree.nodes[id].type !== 'classStart');
    const xml = (nodes, extra = '', attributes = '') => `<PathOfBuilding2><Build className="Monk" level="89"/><Tree><Spec nodes="${nodes}" ${attributes}>${extra}</Spec></Tree></PathOfBuilding2>`;
    const partial = importPob(xml(`${bridge},99999999`, '<Overrides><VariantOverride nodeId="99999999" effectId="12"/></Overrides>', 'treeVersion="future" masteryEffects="broken"'), data);
    const disconnected = importPob(xml(child), data);
    const duplicate = importPob(xml(bridge, `<WeaponSet1 nodes="${bridge},${bridge}"/>`), data);
    const missingRootData = { ...data, tree: { ...data.tree, nodes: { ...data.tree.nodes } } };
    delete missingRootData.tree.nodes[root];
    const missingRoot = importPob(xml(bridge), missingRootData);
    return { bridge, child, partial, disconnected, duplicate, missingRoot };
  });
  assert.deepEqual(result.partial.build.tree.allocatedNodeIds, [result.bridge]);
  assert.deepEqual(result.partial.build.pobSource.pendingVariants, [{ sourceId: '99999999', effectId: 12 }]);
  assert.ok(result.partial.omissions.some(x => x.includes('Tree version differs')));
  assert.ok(result.partial.omissions.some(x => x.includes('Malformed mastery')));
  assert.ok(result.partial.omissions.some(x => x.includes('recovered spend:')));
  assert.equal(result.partial.build.tree.pointBudgetProvenance, 'unverified');
  assert.deepEqual(result.disconnected.build.tree.allocatedNodeIds, []);
  assert.ok(result.disconnected.build.pobSource.pendingNodes.includes(result.child));
  assert.deepEqual(result.duplicate.build.tree.nodeWeaponSets[result.bridge], [1]);
  assert.ok(result.duplicate.omissions.some(x => x.includes('Duplicate weapon set assignment')));
  assert.deepEqual(result.missingRoot.build.tree.allocatedNodeIds, []);
  assert.ok(result.missingRoot.build.pobSource.pendingNodes.includes(result.bridge));
  console.log('PASS tree import isolation, missing roots and bridges, assignments, version and budget reporting');
} finally {
  await browser?.close();
  await server.close();
}
