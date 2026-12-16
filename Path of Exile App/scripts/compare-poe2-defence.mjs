import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import fengari from 'fengari';
import { armourReduction, hitChance } from '../calculation-engine/poe2/rules.ts';

const { lua, lauxlib, lualib, to_luastring, to_jsstring } = fengari;
function reference(name, digest) {
  const raw = readFileSync(new URL('../data-sources/poe2/reference/' + name, import.meta.url));
  assert.equal(createHash('sha256').update(raw).digest('hex'), digest);
  return raw.toString('utf8');
}
const defence = reference('CalcDefence.lua', 'b636397f2f2e5d03130240bf18df2c420b618cd914f5f9fb5024e51f1f38b6f6');
const data = reference('Data.lua', '7f49fba3ad9b3a3806dcfa1e1a18fb5b6febf5c84a68dad15566fa3d4989403c');
const ratio = data.match(/ArmourRatio = (\d+),/)[1];
const L = lauxlib.luaL_newstate();
// Load just the math library and the two pinned functions. No IO or package loader.
lauxlib.luaL_requiref(L, to_luastring('math'), lualib.luaopen_math, 1);
lua.lua_pop(L, 1);
function run(source, results) {
  const status = lauxlib.luaL_loadstring(L, to_luastring(source)) || lua.lua_pcall(L, 0, results, 0);
  if (status) throw Error(to_jsstring(lua.lua_tostring(L, -1)));
}
run([
  'calcs = {}',
  'data = { misc = { ArmourRatio = ' + ratio + ' } }',
  'm_min, m_max = math.min, math.max',
  'function round(x) return math.floor(x + 0.5) end',
  defence.match(/function calcs\.armourReductionF\([\s\S]*?\nend/)[0],
  defence.match(/function calcs\.hitChance\([\s\S]*?\nend/)[0],
].join('\n'), 0);
let checks = 0;
function compare(fn, implementation, pairs) {
  for (const [a, b] of pairs) {
    const expression = 'calcs.' + fn + '(' + a + ', ' + b + ')';
    run('return ' + expression, 1);
    const expected = lua.lua_tonumber(L, -1);
    lua.lua_pop(L, 1);
    const actual = implementation(a, b);
    assert.ok(Math.abs(actual - expected) <= 1e-9, expression + ' expected ' + expected + ', got ' + actual);
    checks++;
  }
}
// Positive incoming hits below the reduction cap, no resistance, bypass or armour break.
compare('armourReductionF', armourReduction, [[0, 100], [1, 23], [1000, 100], [5123, 252], [12000, 400]]);
compare('hitChance', hitChance, [[100, 0], [1, 1000], [3000, 400], [500, 220], [50000, 12], [400, 250]]);
console.log(checks + ' PoB2 v0.26.0 Lua comparisons passed (armour and attack hit chance, tolerance 1e-9).');
