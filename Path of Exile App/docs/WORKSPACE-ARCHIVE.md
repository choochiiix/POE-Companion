# Private workspace archive

Use **Settings → Workspace backup** to transfer durable data between browser profiles
or between desktop and browser. Choose the categories, inspect the list of stores and
choose **Download archive**. Keep the private JSON file somewhere you trust. It is unencrypted
and may contain private notes, build names and saved equipment.

## Included data and privacy

The default selection covers saved builds, variants, checkpoints, notes and boards,
pins, Discover concepts, Vault copies and loadouts, crafting and filters, guide
progress, goals and item plans. Manual sale drafts, protected interactions, market
records and original pasted imports have separate opt-in controls. Credentials,
provider caches, appearance preferences and unknown storage keys are excluded.
Use **Share guide** when you want to share a checklist with another player.

Leaving originals off removes raw XML and original clipboard text. A pasted Vault
reference keeps its identity, label and links as a read-only manual reference.
Paste it again to recheck the rolls. Include originals when the receiving profile
needs the original text. Other saved records can contain personal information you
typed into names, notes or plans. Review the file before moving it.

## Restore behavior

The importer enforces the format version and current generated PoE2 snapshot
manifest, allow listed keys, safe JSON property rules, 10 MB archive limit and
per-store size limits before writing. Owning build, Lab, notebook, Canvas,
recipe, planning, loadout, filter and protected-interaction validators check
incoming values. The preview lists collisions and known cross references that
point outside the selected archive. Restore requires a checked consent control.
Only known workspace identities and typed links are remapped. Item, affix and passive
IDs stay unchanged, as does note prose.

An imported active build becomes a new Lab variant even when this profile
already has an active build. Lab variants and collection stores are appended
while retaining their prior records. Per-build goals and item plans follow a
copied variant. Target pairings, note build links and Vault loadout references
are remapped by their owning field. A saved Workshop recipe is a singleton. When a local recipe already exists,
restore stops before writing so neither recipe is lost. Protected interactions and manual sale drafts are
opt-in sensitive categories. Original pasted imports are omitted unless the
separate control is enabled.

All target values are validated before the first write. The app requests a download of
the existing colliding stores as a pre-restore archive before the write begins. If a
storage write fails, the importer restores the previous raw values in reverse
write order and reports if the browser also rejects rollback. The UI will not
silently replace a single-record store when it cannot represent a second copy. That store stops the
whole restore before any writes. The active build is copied into Lab, while
other singleton-shaped records such as an existing Workshop recipe stop the
operation.

Feature stores can cache values in module memory, so affected screens may need a
refresh to display restored values. Save pending screen edits before refreshing.

## Remaining boundaries

Only durable values visible in this browser's localStorage are archived.
Session-only edits and unsaved Workshop branches cannot be enumerated through
the storage API. Save their contents in the owning tool before closing. Restore
checks Vault snapshots and recipes against the installed catalog. Unsupported
snapshots and conflicts in stores that only accept one value block the restore.
If storage rejects both a write and its rollback, the UI reports the recovery
failure. Keep the source archive and the pre-restore backup.

See [the storage inventory](POE2-STORAGE-AUDIT.md) and
[the packaged recovery check](DESKTOP-DECISION-QA.md).
