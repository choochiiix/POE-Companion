// Fixed illustrative snapshot pairs, never read from a player's build.
function sample(name, current, proposed, options = {}) {
  const point = value => ({ value, eligible: true, context: 'default' });
  return { name, before: point(current), after: point(proposed), ...options };
}

function preview(slot, scenario) {
  const rows = [
    sample('Life', 2891, slot ? 2891 : 2902, { goal: 2890 }),
    sample('Cold resistance', 75, slot ? 75 : 72, {
      goal: 75, resistance: true, cap: 75, uncapped: [83, slot ? 80 : 72],
    }),
    sample('Fire resistance', 75, 75, { resistance: true, cap: 75, uncapped: [79, 87] }),
    sample('Strength', 122, 122),
    sample('Energy Shield', 0, 24),
    sample('Hit DPS', 1610, null, { reason: 'Missing skill part for the proposed setup.' }),
  ];
  rows.at(-1).after.eligible = false;
  const denial = ['', 'Campaign rewards are missing.', 'Requires level 82. Character level is 78.'][scenario];
  return { rows, denial };
}

function compare(row, denial) {
  const { before, after, reason, goal } = row;
  if (denial) return { blocked: denial };
  if (![before, after].every(point => point.eligible === true && Number.isFinite(point.value))) {
    return { blocked: reason || 'Missing or unverified value.' };
  }
  if (!before.context || before.context !== after.context) return { blocked: 'Conditions differ.' };
  const delta = after.value - before.value;
  if (!Number.isFinite(delta)) return { blocked: 'Change unavailable.' };
  const result = { delta };
  if (Number.isFinite(goal)) result.met = after.value >= goal;
  if (!row.resistance && before.value !== 0) {
    const relative = delta / Math.abs(before.value) * 100;
    if (Number.isFinite(relative)) result.relative = relative;
  }
  return result;
}
