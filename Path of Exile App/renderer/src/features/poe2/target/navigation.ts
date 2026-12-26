export type TargetFocus = { view: 'Equipment' | 'Gems' | 'Passives'; vaultEntryId?: string; gemKey?: string; passiveId?: string };
let pending: TargetFocus | undefined;
let pendingVaultEntry: string | undefined;

export function requestTargetFocus(view: TargetFocus['view'], focus: Omit<TargetFocus, 'view'> = {}) {
  pending = { view, ...focus };
}

export function consumeTargetFocus() {
  const value = pending;
  pending = undefined;
  return value;
}

export function requestVaultEntryFocus(id: string) { pendingVaultEntry = id; }
export function consumeVaultEntryFocus() {
  const value = pendingVaultEntry;
  pendingVaultEntry = undefined;
  return value;
}
