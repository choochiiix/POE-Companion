const scenario = document.querySelector('#scenario');
const slots = [...document.querySelectorAll('input')];
const format = value => value.toLocaleString('en-US', { maximumFractionDigits: 2 });
const signed = value => (value > 0 ? '+' : '') + format(value);

function cell(tr, label, text, detail, tone = '') {
  const element = document.createElement(label === 'Metric' ? 'th' : 'td');
  if (label === 'Metric') element.scope = 'row';
  element.dataset.label = label;
  element.className = tone;
  element.append(text);
  if (detail) {
    const note = document.createElement('small');
    note.textContent = detail;
    element.append(note);
  }
  tr.append(element);
}

function render() {
  const slot = slots.findIndex(input => input.checked);
  const { rows, denial } = preview(slot, scenario.selectedIndex);
  const body = document.querySelector('tbody');
  body.replaceChildren();
  const goals = [];
  for (const row of rows) {
    const { delta, blocked, relative, met } = compare(row, denial);
    const tr = body.insertRow();
    const unit = row.resistance ? '%' : '';
    cell(tr, 'Metric', row.name, row.resistance ? 'Cap ' + row.cap + '%' : '');
    for (const [index, point] of [row.before, row.after].entries()) {
      const show = point.eligible && Number.isFinite(point.value) && !(index && blocked);
      cell(tr, index ? 'After swap' : 'Current', show ? format(point.value) + unit : 'Unavailable',
        show && row.resistance ? row.uncapped[index] + '% uncapped' : '');
    }
    const tone = delta > 0 ? 'gain' : delta < 0 ? 'loss' : '';
    const detail = delta === 0 ? 'Unchanged' : relative !== undefined ? signed(relative) + '%' : '';
    cell(tr, 'Change', blocked ? 'Blocked' : signed(delta) + (row.resistance ? ' pp' : ''),
      denial ? '' : blocked || detail, tone);
    if (row.goal === undefined) {
      cell(tr, 'Goal', 'No goal');
    } else {
      goals.push({ name: row.name, met });
      cell(tr, 'Goal', blocked ? 'Unknown' : met ? 'Met' : 'Missed',
        'At least ' + format(row.goal) + unit, blocked ? '' : met ? 'gain' : 'loss');
    }
  }
  const missed = goals.filter(goal => goal.met === false).map(goal => goal.name);
  const verdict = missed.length ? missed.join(', ') + ' goal missed.'
    : goals.some(goal => goal.met === undefined) ? 'Goals unresolved.' : 'Both selected goals met.';
  document.querySelector('[role=status]').textContent = 'Ring ' + (slot + 1) + ' · ' +
    (denial ? 'Swap denied. ' + denial : verdict + ' Hit DPS unavailable.');
}
for (const control of [scenario, ...slots]) control.addEventListener('change', render);
render();
