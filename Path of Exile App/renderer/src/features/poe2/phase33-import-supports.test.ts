import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { grantLinks } from './interop/grant-links.ts';
import { resolveGroupSupports } from './phase33-group-support-resolution.ts';
import type { SkillGem, SkillsSnapshot } from './skills-types.ts';

const catalog = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8')) as SkillsSnapshot;
const gem = (name: string): SkillGem => {
  const found = catalog.gems.find(row => row.name === name);
  assert.ok(found, name);
  return found;
};
const assess = (activeName: string, definition: string, supportNames: string[]) =>
  resolveGroupSupports(gem(activeName), definition, supportNames.map(name => ({
    instanceId: name, gem: gem(name), level: 1, quality: 0,
  })), catalog.skillTypes).state;

test('secondary grants retain their own links without applying them to the primary', () => {
  const resolve = (name: string, supports: string[]) => Object.fromEntries(grantLinks(gem(name),
    supports.map(instanceId => ({instanceId,gem:gem(instanceId),level:1,quality:0})),catalog.skillTypes));
  assert.deepEqual(resolve('Wind Dancer',['Maim','Magnified Area I']), {
    Maim:['triggered_wind_dancer'], 'Magnified Area I':['triggered_wind_dancer'],
  });
  const staff = ['Prolonged Duration II','Perpetual Charge','Heightened Charges','Innervate'];
  const expected = {
    'Prolonged Duration II':['charged_staff','charged_staff_shockwave'],
    'Perpetual Charge':['charged_staff'], 'Heightened Charges':['charged_staff'],
    Innervate:['charged_staff_shockwave'],
  };
  assert.deepEqual(resolve('Charged Staff',staff),expected);
  assert.deepEqual(resolve('Charged Staff',staff.reverse()),expected);
  assert.deepEqual(resolve('Charged Staff',['Innervate','Innervate']),{});
});

test('the twelve imported links have source-backed per-grant eligibility or remain uncertain', () => {
  const cases: Array<[string, string, string, string]> = [
    ['Falling Thunder', 'falling_thunder', "Garukhan's Resolve", 'eligible'],
    ['Falling Thunder', 'falling_thunder', 'Nova Projectiles', 'eligible'],
    ['Killing Palm', 'killing_palm', 'Thrill of the Kill II', 'eligible'],
    ['Wind Dancer', 'wind_dancer', 'Maim', 'ineligible'],
    ['Wind Dancer', 'wind_dancer', 'Magnified Area I', 'ineligible'],
    ['Whirling Assault', 'whirling_assault', 'Culmination II', 'eligible'],
    ['Whirling Assault', 'whirling_assault', "Ailith's Chimes", 'ineligible'],
    ['Herald of Ice', 'herald_of_ice', 'Cold Mastery', 'eligible'],
    ['Charged Staff', 'charged_staff', 'Prolonged Duration II', 'eligible'],
    ['Charged Staff', 'charged_staff', 'Perpetual Charge', 'eligible'],
    ['Charged Staff', 'charged_staff', 'Heightened Charges', 'eligible'],
    ['Charged Staff', 'charged_staff', 'Innervate', 'ineligible'],
  ];
  for (const [active, definition, support, expected] of cases)
    assert.equal(assess(active, definition, [support]), expected, `${active} / ${support}`);
  assert.equal(assess('Wind Dancer', 'triggered_wind_dancer', ['Maim']), 'eligible');
  assert.equal(assess('Wind Dancer', 'triggered_wind_dancer', ['Magnified Area I']), 'eligible');
  assert.equal(assess('Charged Staff', 'charged_staff_shockwave', ['Innervate']), 'eligible');
  for (const links of [['Culmination II', "Ailith's Chimes"], ["Ailith's Chimes", 'Culmination II']])
    assert.equal(assess('Whirling Assault', 'whirling_assault', links), 'eligible');
});
