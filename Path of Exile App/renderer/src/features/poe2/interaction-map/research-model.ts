import type { Branch, MapConnection } from './model.ts';

export const researchStorageKey = 'poe2.research-boards.v1';
export const researchStatuses = ['open', 'reviewed', 'planned'] as const;
export type ResearchStatus = (typeof researchStatuses)[number];

export type ResearchPin = {
  id: string;
  skillId: string;
  skillName: string;
  targetId: string;
  targetName: string;
  branch: Branch;
  status: ResearchStatus;
  evidenceStatus: string;
  explanation: string;
  conditions: string[];
  evidence: string[];
  sources: string[];
  version: string;
  note: string;
};

export type ResearchBoard = {
  id: string;
  name: string;
  note: string;
  pins: ResearchPin[];
};

export type ResearchStore = {
  version: 1;
  activeId: string;
  boards: ResearchBoard[];
};

const maxBoards = 20;
const maxPins = 150;
const validBranches: Branch[] = ['support', 'item', 'passive', 'ascendancy'];

export function defaultResearchStore(): ResearchStore {
  return { version: 1, activeId: 'initial', boards: [{ id: 'initial', name: 'Build research', note: '', pins: [] }] };
}

function boundedText(value: unknown, limit: number): string {
  return typeof value === 'string' ? value.slice(0, limit) : '';
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((line): line is string => typeof line === 'string')
    .slice(0, 30).map(line => line.slice(0, 1200)) : [];
}

function plainObject(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function readPin(value: unknown): ResearchPin | undefined {
  const row = plainObject(value);
  if (!row || !validBranches.includes(row.branch as Branch)) return;
  const skillId = boundedText(row.skillId, 512);
  const targetId = boundedText(row.targetId, 512);
  if (!skillId || !targetId) return;
  const branch = row.branch as Branch;
  return {
    id: pinIdentity(skillId, branch, targetId),
    skillId,
    skillName: boundedText(row.skillName, 200) || skillId,
    targetId,
    targetName: boundedText(row.targetName, 200) || targetId,
    branch,
    status: researchStatuses.includes(row.status as ResearchStatus) ? row.status as ResearchStatus : 'open',
    evidenceStatus: boundedText(row.evidenceStatus, 80),
    explanation: boundedText(row.explanation, 1500),
    conditions: stringList(row.conditions),
    evidence: stringList(row.evidence),
    sources: stringList(row.sources),
    version: boundedText(row.version, 200),
    note: boundedText(row.note, 800),
  };
}

export function parseResearchStore(value: unknown): ResearchStore | undefined {
  const row = plainObject(value);
  if (!row || row.version !== 1 || !Array.isArray(row.boards)) return;
  const used = new Set<string>();
  const boards: ResearchBoard[] = [];
  for (const candidate of row.boards.slice(0, maxBoards)) {
    const board = plainObject(candidate);
    const id = boundedText(board?.id, 100);
    const name = boundedText(board?.name, 100).trim();
    if (!board || !id || !name || used.has(id)) continue;
    used.add(id);
    const pinIds = new Set<string>();
    const pins: ResearchPin[] = [];
    for (const value of Array.isArray(board.pins) ? board.pins.slice(0, maxPins) : []) {
      const pin = readPin(value);
      if (pin && !pinIds.has(pin.id)) {
        pinIds.add(pin.id);
        pins.push(pin);
      }
    }
    boards.push({ id, name, note: boundedText(board.note, 2000), pins });
  }
  if (!boards.length) return defaultResearchStore();
  return { version: 1, activeId: boards.some(board => board.id === row.activeId) ? row.activeId as string : boards[0]!.id, boards };
}

export function pinIdentity(skillId: string, branch: Branch, targetId: string): string {
  return JSON.stringify([skillId, branch, targetId]);
}

export function makeResearchPin(
  skill: { id: string; name: string }, connection: MapConnection, version: string, sourceLabels: string[],
): ResearchPin {
  return {
    id: pinIdentity(skill.id, connection.branch, connection.target.id),
    skillId: skill.id,
    skillName: skill.name,
    targetId: connection.target.id,
    targetName: connection.name,
    branch: connection.branch,
    status: 'open',
    evidenceStatus: connection.status,
    explanation: connection.explanation,
    conditions: connection.conditions.slice(),
    evidence: connection.evidence.slice(),
    sources: sourceLabels.slice(),
    version,
    note: '',
  };
}

export function activeResearchBoard(store: ResearchStore): ResearchBoard {
  return store.boards.find(board => board.id === store.activeId) ?? store.boards[0]!;
}

export function createResearchBoard(store: ResearchStore, id: string, name: string): ResearchStore {
  name = name.trim().slice(0, 100);
  if (!id || !name || store.boards.length >= maxBoards || store.boards.some(board => board.id === id)) return store;
  return { ...store, activeId: id, boards: [...store.boards, { id, name, note: '', pins: [] }] };
}

export function updateResearchBoard(
  store: ResearchStore, change: (board: ResearchBoard) => ResearchBoard,
): ResearchStore {
  const board = activeResearchBoard(store);
  const next = change(board);
  if (next === board) return store;
  return { ...store, boards: store.boards.map(row => row.id === board.id ? next : row) };
}

export function addResearchPin(store: ResearchStore, pin: ResearchPin): ResearchStore {
  return updateResearchBoard(store, board => {
    if (board.pins.length >= maxPins || board.pins.some(row => row.id === pin.id)) return board;
    return { ...board, pins: [...board.pins, pin] };
  });
}

export function editResearchPin(store: ResearchStore, id: string, change: Partial<Pick<ResearchPin, 'status' | 'note'>>): ResearchStore {
  return updateResearchBoard(store, board => ({
    ...board,
    pins: board.pins.map(pin => pin.id === id ? { ...pin, ...change } : pin),
  }));
}

export function removeResearchPin(store: ResearchStore, id: string): ResearchStore {
  return updateResearchBoard(store, board => ({ ...board, pins: board.pins.filter(pin => pin.id !== id) }));
}

export type ComparedConnection = { id: string; left?: MapConnection; right?: MapConnection };

export function compareResearchConnections(left: MapConnection[], right: MapConnection[]) {
  const rows = new Map<string, ComparedConnection>();
  function collect(connections: MapConnection[], side: 'left' | 'right') {
    for (const connection of connections) {
      if (connection.branch === 'support' && !connection.sourceRecommended) continue;
      const id = JSON.stringify([connection.branch, connection.target.id]);
      const row = rows.get(id) ?? { id };
      row[side] = connection;
      rows.set(id, row);
    }
  }
  collect(left, 'left');
  collect(right, 'right');
  const values = [...rows.values()].sort((a, b) => (a.left ?? a.right)!.name.localeCompare((b.left ?? b.right)!.name));
  return {
    common: values.filter(row => row.left && row.right),
    leftOnly: values.filter(row => row.left && !row.right),
    rightOnly: values.filter(row => !row.left && row.right),
  };
}
