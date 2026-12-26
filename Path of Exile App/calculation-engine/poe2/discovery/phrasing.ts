import { factLabel } from './labels.ts';
import { drain } from './work.ts';
import { compareId } from './index.ts';
import type { Entity, Index, Query } from './types.ts';

type Alias = { terms: string[]; mode?: Query['mode']; goal?: string };
const aliases: Alias[] = [
  {
    terms: [
      'trigger fire spells',
      'trigger fire spell',
      'fire spell trigger',
      'automatically cast fire spells',
      'triggered fire spells',
      'fire spells from melee hits',
      'fire spell on hit',
    ],
    goal: 'trigger:fire',
    mode: 'trigger',
  },
  {
    terms: ['trigger an eruption', 'volcanic eruption on hit', 'trigger eruption'],
    goal: 'trigger:eruption',
    mode: 'trigger',
  },
  {
    terms: [
      'several ailments',
      'multiple ailments',
      'different ailments',
      'many ailments',
      'elemental ailments',
      'distinct ailments',
      'one damage type',
      'single damage type',
    ],
    goal: 'payoff:ailments',
    mode: 'backward',
  },
  {
    terms: [
      'self damage',
      'self fire',
      'damage to myself',
      'hurt myself',
      'self harm',
      'taking fire damage',
      'mitigate',
    ],
    mode: 'solve',
  },
  { terms: ['heavy stun', 'heavy stuns'], goal: 'event:heavy-stun' },
  {
    terms: [
      'melee hits',
      'melee hit',
      'strike hit',
      'strike hits',
      'without manual casting',
      'without manually casting',
      'without manual cast',
      'without manually casting it',
      'weapon',
      'unique weapon',
      'without casting',
      'automatically cast',
    ],
  },
  { terms: ['trigger', 'triggered', 'triggers'], mode: 'trigger' },
  {
    terms: [
      'shared scaling',
      'scale multiple',
      'multiple outputs',
      'scale together',
      'attribute stacking',
    ],
    mode: 'scaling',
  },
  {
    terms: ['what is missing', 'missing piece', 'what else do i need', 'missing pieces'],
    mode: 'missing',
  },
  { terms: ['connect', 'bridge', 'combine', 'works with'], mode: 'connect' },
];
const ignored = new Set(
  'i im am want to a an the my me with from for and or is are can how could please preferably prefer using use around build idea make do deal apply one help find way of this that get it what'.split(
    ' ',
  ),
);

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKC')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
const contains = (text: string, phrase: string) =>
  phrase.length > 0 && (' ' + text + ' ').includes(' ' + phrase + ' ');

type Row = { entity: Entity; name: string; id: string; raw: string; fields: string; bonus: number };
const cache = new WeakMap<Entity[], Row[]>();
export function* prepareLookup(index: Index): Generator<void, Row[]> {
  const old = cache.get(index.entities);
  if (old) return old;
  const rows: Row[] = [];
  for (const entity of index.entities) {
    if (rows.length % 128 === 0) yield;
    const rules = index.byEntity.get(entity.id) ?? [];
    const fields = [
      entity.kind,
      entity.variant,
      entity.slot,
      entity.weapon,
      entity.ascendancy,
      entity.className,
      ...(entity.instillation
        ? [
            'anoint anointment instil instill instillation amulet recipe',
            entity.instillation.id,
            ...entity.instillation.emotions,
          ]
        : []),
      ...(entity.tags ?? []),
      ...(entity.types ?? []),
      ...new Set(entity.clauses.filter((c) => !c.noise).map((c) => c.text)),
      ...new Set(
        rules.flatMap((r) => [
          r.family,
          r.effect,
          r.gives,
          r.summary,
          ...(r.needs ?? []),
          ...(r.any ?? []),
        ]),
      ),
    ].filter(Boolean);
    rows.push({
      entity,
      name: normalize(entity.name),
      id: normalize(entity.id),
      raw: normalize(entity.rawId),
      fields: normalize(fields.join(' ')),
      bonus:
        (entity.selectable === false ? -28 : 0) +
        (rules.length ? 10 : 0) +
        (entity.kind === 'skill' || entity.kind === 'support' || entity.kind === 'unique' ? 6 : 0) +
        (entity.variant === 'Current' ? 4 : 0),
    });
  }
  cache.set(index.entities, rows);
  return rows;
}
function recordsFor(index: Index) {
  return cache.get(index.entities) ?? drain(prepareLookup(index));
}

/** Only matching rows earn a rank. All search tokens must be accounted for. */
export function lookup(index: Index, text: string, limit = 10): Entity[] {
  const term = normalize(text.slice(0, 1000));
  if (!term) return [];
  const tokens = term.split(' ').filter((t) => !ignored.has(t));
  const ranked: { entity: Entity; score: number }[] = [];
  for (const row of recordsFor(index)) {
    let score = 0;
    if (row.id === term || row.raw === term) score = 165;
    else if (row.name === term) score = 160;
    else if (row.name.startsWith(term)) score = 118;
    else if (row.name.includes(term)) score = 95;
    else if (term.length >= 3 && row.fields.includes(term)) score = 65;
    else if (
      tokens.length >= 2 &&
      tokens.every((token) => row.name.includes(token) || row.fields.includes(token))
    )
      score = 30;
    if (score) ranked.push({ entity: row.entity, score: score + row.bonus });
  }
  ranked.sort((a, b) => b.score - a.score || compareId(a.entity, b.entity));
  return ranked.slice(0, Math.max(0, Math.min(100, limit))).map((row) => row.entity);
}

/** Prefer the longest non-overlapping names. A generic mention of ‘Fire’ in
 * a question is never permission to silently pin every source named Fire. */
function explicitEntities(index: Index, text: string) {
  const named = recordsFor(index).filter(
    (r) =>
      r.entity.selectable !== false &&
      (r.id === text ||
        r.raw === text ||
        r.name === text ||
        (r.name.includes(' ') &&
          !['term', 'base', 'affix', 'augment'].includes(r.entity.kind) &&
          contains(text, r.name))),
  );
  named.sort(
    (a, b) => b.name.length - a.name.length || b.bonus - a.bonus || compareId(a.entity, b.entity),
  );
  const matched: Row[] = [];
  for (const row of named) {
    if (matched.some((p) => contains(p.name, row.name))) continue;
    if (row.name !== text && row.id !== text && row.raw !== text) {
      if (aliases.some((a) => a.terms.includes(row.name))) continue;
      if (!index.byEntity.has(row.entity.id) && row.entity.kind === 'passive') continue;
    }
    matched.push(row);
    if (matched.length === 8) break;
  }
  return matched;
}

export function parseQuestion(
  text: string,
  index: Index,
): { query: Query; unresolved: string[]; interpretation: string[] } {
  const normalized = normalize(text.slice(0, 2000));
  const named = explicitEntities(index, normalized);
  let rest = ' ' + normalized + ' ';
  for (const { name, id, raw } of named)
    for (const part of [id, raw, name]) rest = rest.replace(' ' + part + ' ', ' ');
  const found = aliases.filter((alias) => alias.terms.some((term) => contains(rest, term)));
  const namedGoal = found.find((alias) => alias.goal)?.goal;
  const fireSpellTrigger =
    /\b(?:trigger(?:s|ed|ing)?|cast(?:s|ing)?|set off|activate(?:s|d|ing)?)\b/.test(rest) &&
    /\bfire spells?\b/.test(rest);
  const ailmentGoal = findAilmentGoal(rest);
  const goal = fireSpellTrigger ? 'trigger:fire' : (ailmentGoal?.goal ?? namedGoal);
  const mode = fireSpellTrigger
    ? 'trigger'
    : ailmentGoal
      ? 'backward'
      : found.find((alias) => alias.mode)?.mode;
  const seeds = named.map((r) => r.entity.id);
  const query: Query = {
    seeds,
    intent: 'Discover',
    limit: 12,
    mode: mode ?? (seeds.length > 1 ? 'connect' : 'forward'),
  };
  if (goal) query.goal = goal;
  if (
    goal === 'payoff:ailments' &&
    /\b(?:one|single|same)\s+(?:type\s+of\s+)?damage\s+type\b|\b(?:one|single|same)\s+type\s+of\s+damage\b/.test(
      rest,
    )
  )
    query.singleType = true;
  if (
    /\b(preferably|prefer|ideally|if possible)\b/.test(normalized) &&
    /\bweapon\b/.test(normalized)
  )
    query.preferWeapon = true;
  const interpretation = [
    seeds.length ? 'Start from ' + named.map((r) => r.entity.name).join(' + ') + '.' : '',
    goal ? factLabel(goal) + '.' : '',
    query.preferWeapon ? 'A unique weapon remains optional.' : '',
  ].filter(Boolean);
  const known = new Set(
    found.flatMap((a) => a.terms.filter((t) => contains(rest, t))).flatMap((t) => t.split(' ')),
  );
  if (fireSpellTrigger)
    for (const word of [
      'trigger',
      'triggers',
      'triggered',
      'triggering',
      'cast',
      'casts',
      'casting',
      'set',
      'off',
      'activate',
      'activates',
      'activated',
      'fire',
      'spell',
      'spells',
      'manual',
      'manually',
      'it',
    ])
      if (rest.split(' ').includes(word)) known.add(word);
  if (ailmentGoal)
    for (const word of ailmentGoal.recognized) if (rest.split(' ').includes(word)) known.add(word);
  if (goal === 'payoff:ailments')
    for (const word of [
      'one',
      'single',
      'same',
      'type',
      'damage',
      'several',
      'multiple',
      'different',
      'many',
      'elemental',
      'ailments',
      'distinct',
    ])
      if (rest.split(' ').includes(word)) known.add(word);
  const unresolved = [
    ...new Set(rest.split(' ').filter((t) => t.length > 1 && !ignored.has(t) && !known.has(t))),
  ].slice(0, 12);
  return { query, unresolved, interpretation };
}

function findAilmentGoal(text: string): { goal: string; recognized: string[] } | undefined {
  const match = text.match(
    /\b(freeze|frozen|chill|chilled|ignite|ignited|shock|shocked|electrocute|electrocuted)\b/,
  );
  if (!match) return undefined;
  const term = match[1]!;
  const name =
    term.startsWith('froz') || term.startsWith('free')
      ? 'freeze'
      : term.startsWith('chill')
        ? 'chill'
        : term.startsWith('ignit')
          ? 'ignite'
          : term.startsWith('shock')
            ? 'shock'
            : 'electrocute';
  const contribution =
    /\b(contribut(?:e|es|ed|ing)|buildup|build up|chance|magnitude|enable(?:s|d|ing)?|allow(?:s|ed|ing)?)\b/.test(
      text,
    );
  const infliction =
    /\b(inflict(?:s|ed|ing)?|apply|applies|applied|cause(?:s|d)?|freeze|frozen|chill|chilled|ignite|ignited|shock|shocked|electrocute|electrocuted)\b/.test(
      text,
    );
  if (!contribution && !infliction) return undefined;
  const actionWords = contribution
    ? [
        'contribute',
        'contributes',
        'contributed',
        'contributing',
        'buildup',
        'build',
        'up',
        'chance',
        'magnitude',
        'enable',
        'enables',
        'enabled',
        'enabling',
        'allow',
        'allows',
        'allowed',
      ]
    : [
        'inflict',
        'inflicts',
        'inflicted',
        'inflicting',
        'apply',
        'applies',
        'applied',
        'cause',
        'causes',
        'caused',
      ];
  return {
    goal: (contribution ? 'can:' : 'state:') + name,
    recognized: [...actionWords, term, name],
  };
}
