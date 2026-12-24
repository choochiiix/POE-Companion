import { colors, maxBases, maxRules, simulate, supportedBase, validateRules, type Border, type LootBase, type LootRule } from './model.ts';

// Bound the entire exported subset, including the largest legal exact-name draft.
export const maxImportCharacters = maxRules * maxBases * 340;
export const maxImportBytes = maxImportCharacters * 4;
const maxBlocks = maxRules * maxBases;
const maxLines = maxBlocks * 6 + 10000;

export type ImportDiagnostic = {
  block?: number; line: number; kind: 'unsupported' | 'invalid' | 'limit'; message: string; source: string;
};
export type ImportedBlock = {
  number: number; line: number; action: string; endLine: number; base?: string; minLevel?: number; border?: Border;
  diagnostics: ImportDiagnostic[];
};
export type FilterImport = {
  blocks: ImportedBlock[];
  rules: LootRule[];
  diagnostics: ImportDiagnostic[];
  comments: number;
  validBlocks: number;
  complete: boolean;
};
type SourceLine = { line: number; text: string; raw: string };

function withoutComment(line: string) {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    if (line[i] === '#' && !quoted) return { text: line.slice(0, i).trim(), comment: true };
  }
  return { text: line.trim(), comment: false };
}
const excerpt = (value: string) => value.length > 280 ? value.slice(0, 280) + '…' : value;
function diagnostic(line: SourceLine, kind: ImportDiagnostic['kind'], message: string, block?: number): ImportDiagnostic {
  return { block, line: line.line, kind, message, source: excerpt(line.raw) };
}

function readBlock(number: number, header: SourceLine, body: SourceLine[], available: Set<string>): ImportedBlock {
  const block: ImportedBlock = {
    number, line: header.line, action: header.text, endLine: body.at(-1)?.line ?? header.line, diagnostics: [],
  };
  const report = (line: SourceLine, kind: ImportDiagnostic['kind'], message: string) => block.diagnostics.push(diagnostic(line, kind, message, number));
  if (header.text !== 'Show') report(header, 'unsupported', header.text + ' changes visibility and cannot be represented by Show-only groups.');
  const seen = new Set<string>();
  for (const line of body) {
    const directive = line.text.split(/\s+/)[0];
    if (directive === 'BaseType' || directive === 'ItemLevel' || directive === 'SetBorderColor') {
      if (seen.has(directive)) {
        report(line, 'unsupported', 'Repeated ' + directive + ' could change rule semantics. Use one exact directive per Show block.');
        continue;
      }
      seen.add(directive);
    }
    if (directive === 'BaseType') {
      const match = /^BaseType\s+==\s+"([^"]+)"$/.exec(line.text);
      if (!match) {
        const exactOperator = /^BaseType\s+==(?:\s|$)/.test(line.text);
        const multiple = /^BaseType\s+==\s+(?:"[^"]+"\s+)+"[^"]+"$/.test(line.text);
        report(line, exactOperator && !multiple ? 'invalid' : 'unsupported',
          'Only BaseType == "one exact local base name" is representable.');
      } else if (!supportedBase(match[1])) report(line, 'invalid', 'The quoted base name is empty, too long or contains unsupported characters.');
      else if (!available.has(match[1])) report(line, 'unsupported', 'Exact base name is missing from the current local catalog: ' + match[1]);
      else block.base = match[1];
    } else if (directive === 'ItemLevel') {
      const match = /^ItemLevel\s+>=\s+(\d+)$/.exec(line.text);
      if (!match) report(line, /^ItemLevel\s+>=(?:\s|$)/.test(line.text) ? 'invalid' : 'unsupported', 'Only ItemLevel >= N with an integer from 1 to 100 is representable.');
      else if (!Number.isSafeInteger(Number(match[1])) || Number(match[1]) < 1 || Number(match[1]) > 100)
        report(line, 'invalid', 'Required item level must be an integer from 1 to 100.');
      else block.minLevel = Number(match[1]);
    } else if (directive === 'SetBorderColor') {
      const match = /^SetBorderColor\s+(\d+)\s+(\d+)\s+(\d+)$/.exec(line.text);
      if (!match) report(line, /^SetBorderColor\s+\d+\s+\d+\s+\d+\s+\d+$/.test(line.text) ? 'unsupported' : 'invalid',
        'Only the three component RGB border command is representable. Alpha and other arguments are unsupported.');
      else {
        const rgb = match.slice(1).map(Number);
        if (rgb.some(value => !Number.isSafeInteger(value) || value < 0 || value > 255)) {
          report(line, 'invalid', 'Border RGB components must be integers from 0 to 255.');
        } else {
          const color = colors.find(color => color.rgb === rgb.join(' '));
          if (!color) report(line, 'unsupported', 'This exact RGB border is outside the Studio palette.');
          else block.border = color.id;
        }
      }
    } else {
      report(line, 'unsupported', directive === 'Continue' ? 'Continue permits later rules to change the item. This Studio uses first matching Show rule.' : 'Unsupported condition, action or custom line: ' + (directive || 'unknown') + '.');
    }
  }
  if (header.text === 'Show') {
    for (const required of ['BaseType', 'ItemLevel', 'SetBorderColor']) {
      if (!seen.has(required)) report(header, 'invalid', 'Show block is missing required ' + required + '.');
    }
  }
  return block;
}

/** A partial import remains read-only diagnostics. Never discard executable
 * lines, reorder blocks, or approximate unsupported predicates/styles. */
export function parseFilterImport(raw: string, available: Set<string>): FilterImport {
  const result: FilterImport = { blocks: [], rules: [], diagnostics: [], comments: 0, validBlocks: 0, complete: false };
  if (typeof raw !== 'string' || raw.length > maxImportCharacters) {
    result.diagnostics.push({ kind: 'limit', line: 1, message: 'Filter exceeds the bounded source size.', source: '' });
    return result;
  }
  const lines = raw.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  if (lines.length > maxLines) {
    result.diagnostics.push({ kind: 'limit', line: 1, message: 'Filter exceeds the bounded line count.', source: '' });
    return result;
  }
  let header: SourceLine | undefined;
  let body: SourceLine[] = [];
  let stop = false;
  const finish = () => {
    if (!header) return;
    if (result.blocks.length >= maxBlocks) {
      result.diagnostics.push(diagnostic(header, 'limit', 'Show/Hide block count exceeds the Studio capacity.'));
      stop = true;
      return;
    }
    const block = readBlock(result.blocks.length + 1, header, body, available);
    result.blocks.push(block);
    result.diagnostics.push(...block.diagnostics);
    header = undefined;
    body = [];
  };
  for (const [index, rawLine] of lines.entries()) {
    const { text, comment } = withoutComment(rawLine);
    if (comment) result.comments++;
    if (!text) continue;
    const line = { line: index + 1, text, raw: rawLine };
    if (text === 'Show' || text === 'Hide' || text === 'Minimal') {
      finish();
      if (stop) break;
      header = line;
    } else if (!header) {
      result.diagnostics.push(diagnostic(line, 'unsupported', 'Executable text outside a supported Show block.'));
    } else body.push(line);
  }
  if (!stop) finish();
  if (!result.blocks.length && !result.diagnostics.length) {
    result.diagnostics.push({ kind: 'invalid', line: 1, message: 'No Show blocks were found.', source: '' });
  }

  let group: LootRule | undefined;
  for (const block of result.blocks) {
    if (block.diagnostics.length || !block.base || block.minLevel === undefined || block.border === undefined) {
      group = undefined;
      continue;
    }
    result.validBlocks++;
    if (!group || group.minLevel !== block.minLevel || group.border !== block.border ||
      group.bases.length >= maxBases || group.bases.includes(block.base)) {
      if (result.rules.length >= maxRules) {
        const issue: ImportDiagnostic = {
          block: block.number, line: block.line, kind: 'limit',
          message: 'Reassembled groups exceed the Studio limit of ' + maxRules + '.',
          source: 'Show',
        };
        block.diagnostics.push(issue); result.diagnostics.push(issue);
        group = undefined;
        continue;
      }
      group = {
        id: 'import-group-' + (result.rules.length + 1), label: 'Imported group ' + (result.rules.length + 1),
        bases: [], minLevel: block.minLevel, border: block.border, enabled: true,
      };
      result.rules.push(group);
    }
    group.bases.push(block.base);
  }
  if (!result.diagnostics.length && result.rules.length) {
    result.rules = validateRules(result.rules);
    result.complete = true;
  }
  return result;
}

export function compareImportedRules(current: LootRule[], imported: LootRule[], bases: LootBase[], level: number) {
  const before = simulate(current, bases, level).winnerByBase;
  const after = simulate(imported, bases, level).winnerByBase;
  const beforeStyles = new Map(current.map(rule => [rule.id, rule.border]));
  const afterStyles = new Map(imported.map(rule => [rule.id, rule.border]));
  const added: string[] = [], removed: string[] = [], restyled: string[] = [];
  for (const base of bases) {
    const a = before.get(base.name), b = after.get(base.name);
    if (!a && b) added.push(base.name);
    else if (a && !b) removed.push(base.name);
    else if (a && b && beforeStyles.get(a) !== afterStyles.get(b)) restyled.push(base.name);
  }
  return { added, removed, restyled, unchanged: bases.length - added.length - removed.length - restyled.length };
}
