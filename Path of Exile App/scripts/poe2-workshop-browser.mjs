import assert from 'node:assert/strict';

/** Shared actions against the built renderer. Use the same control paths as the interactive app. */
export function workshopControls(page) {
  const panel = page.locator('#poe2CraftingPanel');
  const picker = panel.getByRole('region', { name: 'Crafting currencies' });
  const btn = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const select = (name, option) => page.locator('select[aria-label="' + name + '"]').selectOption(option, { force: true });
  const search = picker.getByRole('searchbox');
  const option = name => picker.locator('.ws-choice').filter({ has: page.getByText(name, { exact: true }) });
  const inspector = panel.getByRole('region', { name: 'Action inspector' });
  const item = panel.getByRole('region', { name: 'Current item' });
  const view = async name => {
    const controls = panel.getByRole('navigation', { name: 'Workshop views' });
    if (await controls.isVisible()) await controls.getByRole('button', { name, exact: true }).click();
  };
  const start = async ({ base = 'Broadsword', rarity = 'normal', level = 85, seed = 42, kind = 'equipment' } = {}) => {
    await panel.locator('.ws-board').waitFor();
    const setup = panel.locator('.ws-setup');
    if (!await setup.isVisible()) await panel.getByRole('button', { name: 'New item', exact: true }).click();
    await setup.waitFor({ state: 'visible' });
    await select('Target type', kind);
    await panel.getByLabel('Search workshop bases').fill(base);
    await page.locator('select[aria-label="Base item"] option').filter({ hasText: base }).first().waitFor({ state: 'attached' });
    const exact = await page.locator('select[aria-label="Base item"] option').evaluateAll((options, base) =>
      options.find(o => o.label === base || o.label.startsWith(base + ' ·'))?.value, base);
    if (exact) await select('Base item', exact);
    await select('Starting rarity', rarity);
    await panel.getByLabel('Item level', { exact: true }).fill(String(level));
    await panel.getByLabel('Craft seed', { exact: true }).fill(String(seed));
    const count = await panel.locator('.poe2-craft-tabs button').count();
    await btn('Create item').click();
    await panel.locator('.poe2-craft-tabs button').nth(count).waitFor();
    assert.match(await panel.locator('.poe2-crafting-status').innerText(), /Created /);
    assert.equal(await item.getAttribute('data-rarity'), rarity.startsWith('unique:') ? 'unique' : rarity);
  };
  const inspect = async name => {
    await view('Library');
    await search.fill(name);
    await option(name).click();
    await inspector.getByRole('heading', { name, exact: true }).waitFor();
    return inspector.locator('.ws-apply');
  };
  const apply = async name => {
    const button = await inspect(name);
    assert.equal(await button.getAttribute('aria-disabled'), 'false', await inspector.innerText());
    await button.click();
  };
  const chooseTool = async (menu, name) => {
    const control = panel.getByRole('button', { name: menu, exact: true });
    if (!await control.isVisible()) await btn('Workshop tools').click();
    await control.click();
    await page.getByRole('menuitem', { name, exact: true }).click();
  };
  const close = async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
  };
  return { panel, picker, btn, select, search, option, inspector, item, view, start, inspect, apply, chooseTool, close };
}

/** Open one of the item workspace tools from its persistent Tools menu. */
export async function chooseItemTool(page, name) {
  const items = page.locator('#poe2ItemsPanel');
  const panel = items.getByRole('group', { name: 'Item tools', exact: true });
  if (!await panel.isVisible()) await items.getByRole('button', { name: 'Item tools', exact: true }).click();
  const tool = panel.getByRole('button', { name, exact: true });
  await tool.waitFor({ state: 'visible' });
  await tool.click();
}
