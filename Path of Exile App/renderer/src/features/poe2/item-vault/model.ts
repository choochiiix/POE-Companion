import type { StoredItemSnapshot } from '../item-editor/item-bridge.ts';
export type { ExactDraft, ItemData, StoredItemSnapshot } from '../item-editor/item-bridge.ts';
export type VaultEntry = {
  id: string; label: string; tags: string[]; notes: string; favorite: boolean;
  source: 'manual' | 'crafted' | 'catalog' | 'clipboard' | 'equipped';
  createdAt: number; updatedAt: number; snapshot: StoredItemSnapshot;
};
export const vaultKey = 'poe-companion.poe2.item-vault.v1';
export const maxEntries = 100;
export const maxArchiveBytes = 2 * 1024 * 1024;
