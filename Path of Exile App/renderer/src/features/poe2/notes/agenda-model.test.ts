import assert from 'node:assert/strict';
import test from 'node:test';
import { agendaMatches, agendaNote, agendaTasks, changeAgendaTask, inTaskScope, taskCountLabel } from './agenda-model.ts';
import type { Note } from './types.ts';

function note(body: string): Note {
  return { id: 'note', title: 'Fireball build', body, links: [], buildId: 'variant-a', created: 1, updated: 1, starred: false };
}

test('agenda reuses reader offsets and ignores fenced, indented and inline code', () => {
  const body = [
    '# Gear', '- [ ] Find Ruby Ring', '  - [x] Check base', '> - [ ] Quoted task',
    '', '    - [ ] Example indented code', '', '~~~md', '- [ ] Fenced example', '~~~',
    'Inline `- [ ] not a task`',
  ].join('\r\n');
  const tasks = agendaTasks(body);
  assert.deepEqual(tasks.map(task => [task.text, task.done]), [['Find Ruby Ring',false],['Check base',true],['Quoted task',false]]);
  assert.equal(tasks[0].heading, 'Gear');
  const changed = changeAgendaTask(note(body), tasks[0], 42);
  assert.equal(changed.updated, 42);
  assert.equal(changed.body, body.replace('- [ ] Find Ruby Ring', '- [x] Find Ruby Ring'));
  assert.equal(changeAgendaTask(changed, tasks[0]).body, changed.body);
});

test('agenda filters by title, task text, heading, note-level tags and linked build', () => {
  const row = agendaNote(note('# Progression\n#fire\n- [ ] Acquire gem\n- [x] Equip wand'));
  assert.equal(row.done, 1);
  assert.equal(agendaMatches(row, row.tasks[0], 'fireball acquire', 'fire', 'variant-a', 'Witch'), true);
  assert.equal(agendaMatches(row, row.tasks[0], 'witch progression', '', 'variant-a', 'Witch'), true);
  assert.equal(agendaMatches(row, row.tasks[0], 'equip', '', '', 'Witch'), false);
  assert.equal(agendaMatches(row, row.tasks[0], '', '', '__unlinked'), false);
});

test('task counts reflect the current completion filter on the matching subset', () => {
  const tasks = agendaTasks('- [ ] Check bow\n- [x] Compare rings\n- [ ] Check gloves');
  const matches = tasks.filter(task => task.text.includes('Check'));
  assert.equal(taskCountLabel(matches.filter(task => inTaskScope(task, 'open')).length, 'open'), '2 open');
  assert.equal(taskCountLabel(matches.filter(task => inTaskScope(task, 'done')).length, 'done'), '0 completed');
  assert.equal(taskCountLabel(tasks.filter(task => inTaskScope(task, 'all')).length, 'all'), '3 tasks');
  assert.equal(taskCountLabel(1, 'all'), '1 task');
});
