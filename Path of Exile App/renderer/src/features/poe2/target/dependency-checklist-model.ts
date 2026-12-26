export type DependencyKind = 'equipment' | 'gem' | 'passive' | 'Spirit' | 'level';
export type DependencyState = 'ready' | 'needs-prerequisite' | 'check-in-game';
export type DependencyInput = {
  id: string;
  label: string;
  kind: DependencyKind;
  stage: string;
  ready?: boolean;
  prerequisite?: string;
  reason: string;
};
export type DependencyRow = DependencyInput & { state: DependencyState };

/** Keep each dependency tied to the exact stage that was evaluated. Unknown inputs never pass. */
export function dependencyChecklist(rows: readonly DependencyInput[]): DependencyRow[] {
  return rows.map(row => ({
    ...row,
    state: row.ready === true ? 'ready' : row.ready === false && row.prerequisite
      ? 'needs-prerequisite' : 'check-in-game',
  }));
}
