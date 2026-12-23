import { clockRows, formatClock, formatDelta, personalBest, type ClockStore } from './run-clock-model.ts';
import type { SessionDesk } from './session-board-model.ts';
import type { LootSession } from './loot-tally-model.ts';
import { deathPatterns, type DeathSession } from './death-log-model.ts';

export type DebriefSections = {
  clock: boolean; tasks: boolean; taskDetails: boolean; notes: boolean; loot: boolean; deaths?: boolean;
};
type Inputs = {
  buildName: string; clock: ClockStore; elapsed: number; desk?: SessionDesk; loot?: LootSession; deathSession?: DeathSession; generated: number;
};
export function debriefStats(clock: ClockStore, desk?: SessionDesk, loot?: LootSession) {
  const rows = clockRows(clock.run);
  const completed = rows.filter(row => row.time !== undefined);
  const tasks = desk?.tasks ?? [];
  const tally = loot?.lines.filter(line => line.gained || line.spent) ?? [];
  return {
    rows, completed, latest: completed.at(-1), reference: clock.run.reference,
    personalBest: personalBest(clock), remaining: rows.filter(row => row.time === undefined),
    done: tasks.filter(task => task.done), open: tasks.filter(task => !task.done), tally,
  };
}
const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/[\[\]*_~`|<>]/g, character => '\\' + character).replace(/[\r\n]+/g, ' ');
export function debriefReport(input: Inputs, sections: DebriefSections, markdown = true) {
  const { clock, desk, loot, elapsed, buildName } = input;
  const stats = debriefStats(clock, desk, loot);
  const safe = (value: string) => markdown ? escape(value) : value.replace(/[\r\n]+/g, ' ');
  const header = (label: string) => (markdown ? '## ' : '') + label;
  const lines = [(markdown ? '# ' : '') + 'Play Mode debrief', '', 'Active build: ' + safe(buildName),
    'Snapshot: ' + new Date(input.generated).toLocaleString(), '',
    'Clock, active build checklist, selected loot tally and death observations are independent records. They are shown together for review; this report does not attribute tasks or loot to the timed run or determine a cause of death.', ''];
  if (sections.clock) {
    lines.push(header('Run clock'), '', 'Status: ' + clock.run.status + ' · Elapsed: ' + formatClock(elapsed),
      'Recorded splits: ' + stats.completed.length + '/' + stats.rows.length,
      'Run reference PB: ' + (stats.reference ? formatClock(stats.reference.time) : 'No reference captured for this run'),
      'Current route PB record: ' + (stats.personalBest ? formatClock(stats.personalBest.time) : 'None recorded'), '');
    if (markdown) {
      lines.push('| Split | Cumulative | Segment | Reference cumulative | Δ vs run reference |',
        '| --- | ---: | ---: | ---: | ---: |');
      stats.rows.forEach(row => lines.push('| ' + safe(row.label) + ' | ' + (row.time === undefined ? '—' : formatClock(row.time)) +
        ' | ' + (row.segment === undefined ? '—' : formatClock(row.segment)) + ' | ' + (row.best === undefined ? '—' : formatClock(row.best)) +
        ' | ' + (row.delta === undefined ? '—' : formatDelta(row.delta)) + ' |'));
    } else {
      stats.rows.forEach(row => lines.push(safe(row.label) + ': ' + (row.time === undefined ? 'Not recorded' : formatClock(row.time)) +
        ' · Segment ' + (row.segment === undefined ? '—' : formatClock(row.segment)) +
        ' · Reference ' + (row.best === undefined ? '—' : formatClock(row.best)) +
        ' · Delta ' + (row.delta === undefined ? '—' : formatDelta(row.delta))));
    }
    lines.push('', 'Remaining splits: ' + (stats.remaining.map(row => safe(row.label)).join(', ') || 'None'), '');
  }
  if (sections.tasks) {
    lines.push(header('Active build checklist'), '', 'Completed: ' + stats.done.length + ' · Remaining: ' + stats.open.length, '');
    if (!desk) lines.push('No checklist recorded for this active build.');
    for (const task of [...stats.done, ...stats.open]) {
      lines.push((task.done ? '- [x] ' : '- [ ] ') + safe(task.title));
      if (sections.taskDetails && task.detail) lines.push('  ' + safe(task.detail));
    }
    lines.push('');
  }
  if (sections.notes) {
    lines.push(header('Current build desk notes'), '', desk?.notes || 'No notes recorded.', '');
  }
  if (sections.loot) {
    lines.push(header('Selected loot tally'), '');
    if (!loot) lines.push('No active loot session recorded.');
    else {
      lines.push('Session: ' + safe(loot.name) + ' · League: ' + safe(loot.league || 'Unscoped'),
        'Started: ' + new Date(loot.started).toLocaleString() + ' · Updated: ' + new Date(loot.updated).toLocaleString(),
        'Accounting currency: ' + safe(loot.quote || 'Unspecified') + '. Raw counts only; no valuation or hourly rate is inferred.', '');
      if (markdown) lines.push('| Currency | Gained | Spent | Net |', '| --- | ---: | ---: | ---: |');
      if (!stats.tally.length) lines.push(markdown ? '| No recorded changes | — | — | — |' : 'No currency changes recorded.');
      stats.tally.forEach(row => {
        const net = row.gained - row.spent;
        lines.push(markdown ? '| ' + safe(row.name) + ' | ' + row.gained + ' | ' + row.spent + ' | ' + net + ' |' :
          safe(row.name) + ': +' + row.gained + ' / −' + row.spent + ' · Net ' + net);
      });
    }
  }
  if (sections.deaths) {
    const session = input.deathSession;
    lines.push('', header('Selected death observation session'), '');
    if (!session) lines.push('No observation session selected.');
    else {
      lines.push('Session: ' + safe(session.name) + ' · Recorded build: ' + safe(session.buildName) +
        (session.archivedAt ? ' · Archived' : '') + ' · ' + session.entries.length + ' observations',
      'Suspected mechanics are user-entered labels, not verified causes or simulations.', '');
      deathPatterns([session]).forEach(row => lines.push('- ' + safe(row.mechanic) + ': ' + row.count + ' observations'));
      if (!session.entries.length) lines.push('No individual observations recorded.');
      for (const entry of [...session.entries].sort((a,b)=>a.timestamp-b.timestamp)) {
        lines.push('- ' + new Date(entry.timestamp).toLocaleString() + ' · Level ' + (entry.level ?? 'unspecified') +
          ' · ' + safe(entry.area || 'Area unspecified') + ' · ' + (entry.mechanics.map(safe).join(', ') || 'No suspected mechanic stated'));
        if (entry.note) lines.push('  ' + safe(entry.note));
      }
    }
  }
  return lines.join('\n').trimEnd() + '\n';
}
