export type SavedQuery = {
  seeds: string[];
  exclude: string[];
  assume: string[];
  intent: string;
  mode: string;
  goal: string;
  question: string;
  free: boolean;
  skillId?: string;
  options?: Record<string, string>;
};

export type SavedConcept = {
  id: string;
  name: string;
  query: SavedQuery;
  pinnedIds: string[];
  variants: Record<string, string>;
  assumptions: string[];
  exclusions: string[];
  notes: string;
  revision: string;
  savedAt: number;
};

export type ConceptStore = { version: 1; concepts: SavedConcept[] };
export type StoreSnapshot = { store: ConceptStore; warning: string; durable: boolean };
export const conceptStorageKey = 'poe-companion.poe2.concepts.v1';
export const conceptFormat = 'poe-companion-poe2-concepts';
export const maxConcepts = 100;
const maxBytes = 1024 * 1024;
const maxIds = 200;
const maxText = 4000;
const namespacedKinds = new Set([
  'unique',
  'base',
  'affix',
  'skill',
  'support',
  'passive',
  'class',
  'ascendancy',
  'augment',
  'term',
  'grant',
]);
const validIntents = new Set(['Discover', 'Complete', 'Solve', 'Experiment', 'Budget', 'Optimize']);
const validModes = new Set([
  'forward',
  'backward',
  'connect',
  'missing',
  'solve',
  'scaling',
  'trigger',
  'remove',
]);
const validSlots = new Set([
  'helmet',
  'body-armour',
  'gloves',
  'boots',
  'belt',
  'amulet',
  'ring-one',
  'ring-two',
  'ring-three',
  'main-hand',
  'off-hand',
]);
const validStates = new Set([
  'physical',
  'fire',
  'cold',
  'lightning',
  'chaos',
  'poison',
  'ignite',
  'bleed',
  'shock',
  'freeze',
  'electrocute',
  'chill',
]);

const blankStore = (): ConceptStore => ({ version: 1, concepts: [] });
const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
function cleanString(value: unknown, max = maxText): string {
  return typeof value === 'string' &&
    value.length <= max &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(value) &&
    !/[\ud800-\udfff]/u.test(value)
    ? value
    : '';
}
function optionalText(value: unknown, max: number, label: string): string {
  if (value === undefined) return '';
  const text = cleanString(value, max);
  if (typeof value !== 'string' || text !== value)
    throw Error(`Invalid or oversized concept ${label}.`);
  return text;
}
function stringList(value: unknown, maxCount = maxIds, maxLength = 420): string[] {
  if (!Array.isArray(value) || value.length > maxCount)
    throw Error('Concept list exceeds its safe limit.');
  const rows = value.map((item) => {
    const text = cleanString(item, maxLength).trim();
    if (!text) throw Error('Concept contains an invalid or empty reference.');
    return text;
  });
  if (new Set(rows).size !== rows.length) throw Error('Concept contains duplicate references.');
  return rows;
}
function stringMap(value: unknown, limit = maxIds): Record<string, string> {
  if (!isObject(value) || Object.keys(value).length > limit)
    throw Error('Concept options exceed their safe limit.');
  const result: Record<string, string> = {};
  for (const [key, raw] of Object.entries(value)) {
    const safeKey = cleanString(key, 420);
    const safeValue = cleanString(raw, 1000);
    if (
      !safeKey ||
      !safeValue ||
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype'
    )
      throw Error('Concept contains unsafe options.');
    result[safeKey] = safeValue;
  }
  return result;
}
function validNamespacedId(value: string): boolean {
  const split = value.indexOf(':');
  return (
    split > 0 &&
    split <= 24 &&
    namespacedKinds.has(value.slice(0, split)) &&
    value.length <= 420 &&
    !/[\u0000-\u001f]/u.test(value)
  );
}
function validReferenceToken(value: string): boolean {
  return (
    validNamespacedId(value) ||
    (value.length <= 1000 &&
      /^[a-z][a-z0-9_-]{0,39}:[^\u0000-\u001f\u007f-\u009f]{1,950}$/u.test(value))
  );
}
function namespacedList(value: unknown): string[] {
  const values = stringList(value);
  if (values.some((item) => !validNamespacedId(item)))
    throw Error('Saved references must use namespaced entity IDs.');
  return values;
}
function validateOptions(value: unknown): Record<string, string> {
  const options = stringMap(value);
  for (const [key, raw] of Object.entries(options)) {
    const val = raw.trim();
    const numericRanges: Record<string, [number, number]> = {
      skillLevel: [1, 100],
      itemLevel: [1, 100],
      augmentSockets: [0, 40],
      metaSockets: [0, 5],
      energy: [0, 100000],
      enemyPower: [0, 100000],
      frenzy: [0, 100],
      endurance: [0, 100],
      power: [0, 100],
      spirit: [0, 100000],
      set: [1, 3],
      maxPieces: [0, 7],
      level: [1, 100],
      strength: [0, 100000],
      dexterity: [0, 100000],
      intelligence: [0, 100000],
      points: [0, 500],
      ascPoints: [0, 500],
      weaponPoints: [0, 500],
      sockets: [0, 5],
    };
    if (Object.hasOwn(numericRanges, key)) {
      const [minimum, maximum] = numericRanges[key]!;
      if (!/^\d{1,6}$/u.test(val) || Number(val) < minimum || Number(val) > maximum)
        throw Error(`Invalid ${key} concept limit.`);
      continue;
    }
    if (/^branch(?:0|[1-9]\d?|1\d{2})$/u.test(key)) {
      if (!validNamespacedId(val))
        throw Error('Saved branch choices must be namespaced references.');
      continue;
    }
    if (/^variant(?:[0-9]|10)?$/u.test(key)) {
      if (!val || val.length > 420) throw Error('Invalid saved variant choice.');
      continue;
    }
    if (key === 'closedSlots') {
      const values = val ? val.split(',') : [];
      if (new Set(values).size !== values.length || values.some((item) => !validSlots.has(item)))
        throw Error('Invalid saved equipment slot limits.');
      continue;
    }
    if (key === 'forbid') {
      const values = val ? val.split(',') : [];
      if (
        new Set(values).size !== values.length ||
        values.some((item) => !item.startsWith('state:') || !validStates.has(item.slice(6)))
      )
        throw Error('Invalid saved exclusion settings.');
      continue;
    }
    if (
      (key === 'encounter' && !['clear', 'boss'].includes(val)) ||
      (key === 'preferWeapon' && val !== 'yes') ||
      (key === 'keep' && val !== 'no') ||
      (key === 'scan' && val !== 'yes') ||
      (key === 'normalChest' && val !== 'yes')
    ) {
      throw Error(`Invalid saved ${key} setting.`);
    }
    if (key === 'chosenDelivery' && (!validNamespacedId(val) || !val.startsWith('skill:')))
      throw Error('Saved delivery must be a namespaced skill reference.');
    if (
      !new Set([
        'encounter',
        'preferWeapon',
        'keep',
        'scan',
        'normalChest',
        'chosenDelivery',
        'selectedTarget',
        'definition',
        'part',
        'className',
        'ascendancy',
        'clause',
        'remove',
      ]).has(key) &&
      !/^variant(?:[0-9]|10)?$/u.test(key)
    )
      throw Error(`Unknown saved concept option ${key}.`);
  }
  const branches = Object.entries(options)
    .filter(([k]) => /^branch\d+$/.test(k))
    .map(([, id]) => id);
  if (new Set(branches).size !== branches.length)
    throw Error('The saved branch contains duplicate pieces.');
  return options;
}
export function validateQuery(value: unknown): SavedQuery {
  if (
    !isObject(value) ||
    !Array.isArray(value.seeds) ||
    !Array.isArray(value.exclude) ||
    !Array.isArray(value.assume) ||
    typeof value.free !== 'boolean'
  )
    throw Error('Invalid saved concept query.');
  const query: SavedQuery = {
    seeds: namespacedList(value.seeds),
    exclude: namespacedList(value.exclude),
    assume: stringList(value.assume),
    intent: cleanString(value.intent, 80).trim(),
    mode: cleanString(value.mode, 80).trim(),
    goal: cleanString(value.goal, 1000),
    question: cleanString(value.question, 2000),
    free: value.free,
  };
  if (
    !validIntents.has(query.intent) ||
    !validModes.has(query.mode) ||
    [query.intent, query.mode, query.goal, query.question].some(
      (row, i) => row === '' && [value.intent, value.mode, value.goal, value.question][i] !== '',
    )
  )
    throw Error('Invalid saved query intent, mode or text.');
  if (value.skillId !== undefined) {
    const skillId = cleanString(value.skillId, 420);
    if (!validNamespacedId(skillId) || !skillId.startsWith('skill:'))
      throw Error('Invalid saved skill identity.');
    query.skillId = skillId;
  }
  if (value.options !== undefined) query.options = validateOptions(value.options);
  return query;
}
function validateConcept(value: unknown): SavedConcept {
  if (!isObject(value)) throw Error('Invalid saved concept.');
  const id = cleanString(value.id, 100);
  const name = cleanString(value.name, 120).trim();
  const revision = cleanString(value.revision, 200);
  if (
    !id ||
    !name ||
    !revision ||
    typeof value.savedAt !== 'number' ||
    !Number.isFinite(value.savedAt) ||
    value.savedAt < 0
  )
    throw Error('Concept identity, name, revision or timestamp is invalid.');
  return {
    id,
    name,
    query: validateQuery(value.query),
    pinnedIds: namespacedList(value.pinnedIds),
    variants: stringMap(value.variants),
    assumptions: stringList(value.assumptions, maxIds, 1000),
    exclusions: stringList(value.exclusions, maxIds, 1000),
    notes: optionalText(value.notes, 8000, 'notes'),
    revision,
    savedAt: value.savedAt,
  };
}
export function validateConceptStore(value: unknown): ConceptStore {
  if (
    !isObject(value) ||
    value.version !== 1 ||
    !Array.isArray(value.concepts) ||
    value.concepts.length > maxConcepts
  )
    throw Error('Invalid concept library version or size.');
  const concepts = value.concepts.map(validateConcept);
  if (new Set(concepts.map((row) => row.id)).size !== concepts.length)
    throw Error('Duplicate saved concept identity.');
  return { version: 1, concepts };
}
export function parseConceptExport(raw: string): SavedConcept {
  if (
    typeof raw !== 'string' ||
    raw.length > maxBytes ||
    new TextEncoder().encode(raw).byteLength > maxBytes
  )
    throw Error('Concept file exceeds the 1 MB limit.');
  const value: unknown = JSON.parse(raw, (key, item) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype')
      throw Error('Unsafe concept property.');
    return item;
  });
  if (!isObject(value) || value.format !== conceptFormat || value.version !== 1)
    throw Error('Expected a version 1 concept file.');
  return validateConcept(value.concept);
}
export function serializeConcept(concept: SavedConcept): string {
  const raw = JSON.stringify(
    { format: conceptFormat, version: 1, concept: validateConcept(concept) },
    null,
    2,
  );
  if (new TextEncoder().encode(raw).byteLength > maxBytes)
    throw Error('Concept file exceeds the 1 MB limit.');
  return raw;
}
export function replaceConcept(store: ConceptStore, concept: SavedConcept): ConceptStore {
  const safe = validateConcept(concept);
  const found = store.concepts.some((row) => row.id === safe.id);
  if (!found && store.concepts.length >= maxConcepts)
    throw Error('The concept library holds up to 100 concepts.');
  return validateConceptStore({
    version: 1,
    concepts: found
      ? store.concepts.map((row) => (row.id === safe.id ? safe : row))
      : [...store.concepts, safe],
  });
}
export function removeConcept(store: ConceptStore, id: string): ConceptStore {
  return validateConceptStore({
    version: 1,
    concepts: store.concepts.filter((row) => row.id !== id),
  });
}
export function appendConceptToLatestStore(
  read: () => StoreSnapshot,
  write: (store: ConceptStore, base: StoreSnapshot) => StoreSnapshot,
  concept: SavedConcept,
): StoreSnapshot {
  const latest = read();
  return write(replaceConcept(latest.store, concept), latest);
}
export function rebindConceptReference(
  concept: SavedConcept,
  previousId: string,
  nextId: string,
): SavedConcept {
  if (!validReferenceToken(previousId) || !validReferenceToken(nextId))
    throw Error('Concept references must be safe, non-empty reference IDs before rebinding.');
  const replace = (ids: string[]) => [
    ...new Set(ids.map((id) => (id === previousId ? nextId : id))),
  ];
  const options =
    concept.query.options &&
    Object.fromEntries(
      Object.entries(concept.query.options).map(([key, value]) => [
        key,
        value === previousId ? nextId : value,
      ]),
    );
  return validateConcept({
    ...concept,
    query: {
      ...concept.query,
      seeds: replace(concept.query.seeds),
      exclude: replace(concept.query.exclude),
      assume: replace(concept.query.assume),
      ...(options ? { options } : {}),
      ...(concept.query.skillId === previousId ? { skillId: nextId } : {}),
    },
    pinnedIds: replace(concept.pinnedIds),
    assumptions: replace(concept.assumptions),
    exclusions: replace(concept.exclusions),
    variants: Object.fromEntries(
      Object.entries(concept.variants).map(([key, value]) => [
        key,
        value === previousId ? nextId : value,
      ]),
    ),
  });
}

export function rebindConceptOption(
  concept: SavedConcept,
  key: string,
  value?: string,
): SavedConcept {
  if (
    !new Set(['definition', 'part', 'className', 'ascendancy', 'skillLevel', 'clause']).has(key) ||
    (value !== undefined &&
      (typeof value !== 'string' ||
        !value.trim() ||
        value.length > 420 ||
        /[\u0000-\u001f\u007f-\u009f]/u.test(value)))
  ) {
    throw Error('Choose a valid current setting before rebinding this concept.');
  }
  const options = { ...(concept.query.options ?? {}) };
  if (value === undefined) delete options[key];
  else options[key] = value;
  return validateConcept({
    ...concept,
    query: { ...concept.query, options },
  });
}

export function createConceptRepository(getStorage: () => Storage) {
  let session: ConceptStore | undefined;
  // A library, recent list and revision review can read independently. A later
  // read must never rebase an editor's pending write onto someone else's bytes.
  const revisions = new WeakMap<ConceptStore, string | null>();
  let sessionWarning = '';
  function readConceptStore(): StoreSnapshot {
    if (session) return { store: session, warning: sessionWarning, durable: false };
    try {
      const raw = getStorage().getItem(conceptStorageKey);
      if (raw && (raw.length > maxBytes || new TextEncoder().encode(raw).byteLength > maxBytes))
        throw Error('Oversized concept library.');
      const store = raw === null ? blankStore() : validateConceptStore(JSON.parse(raw));
      revisions.set(store, raw);
      return { store, warning: '', durable: true };
    } catch {
      return {
        store: blankStore(),
        warning:
          'Stored concepts are invalid or storage is unavailable. Existing bytes are preserved. Edits remain in this session.',
        durable: false,
      };
    }
  }
  function writeConceptStore(next: ConceptStore, base: StoreSnapshot): StoreSnapshot {
    const checked = validateConceptStore(next);
    const encoded = JSON.stringify(checked);
    if (new TextEncoder().encode(encoded).byteLength > maxBytes)
      throw Error('Concept library exceeds the 1 MB limit. Export or remove concepts.');
    if (session && session !== base.store)
      throw Error('Session concepts changed elsewhere. Reopen the library before saving.');
    if (base.durable && !session) {
      try {
        const port = getStorage();
        if (port.getItem(conceptStorageKey) !== revisions.get(base.store)) {
          sessionWarning =
            'Concept library changed elsewhere. Your edits are session-only until reloaded.';
        } else {
          port.setItem(conceptStorageKey, encoded);
          revisions.set(checked, encoded);
          return { store: checked, warning: '', durable: true };
        }
      } catch {
        sessionWarning =
          'Concept storage is unavailable or full. Your edits remain in this session.';
      }
    } else {
      sessionWarning = base.warning || 'Concept edits are available for this session only.';
    }
    session = checked;
    return { store: checked, warning: sessionWarning, durable: false };
  }
  return { readConceptStore, writeConceptStore };
}

const browserRepository = createConceptRepository(() => globalThis.localStorage);
export const readConceptStore = browserRepository.readConceptStore;
export const writeConceptStore = browserRepository.writeConceptStore;
