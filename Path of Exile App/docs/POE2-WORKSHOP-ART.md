# Workshop art audit

Milestone acceptance covers the 578 identities enumerated by applying
[the fixed ID and name exclusions](../scripts/poe2-workshop-art-scope.mjs) to the
whole catalog. All 578 decoded in the built app offline. Both the audit and browser
guard reject additional missing records. The raw provenance manifest keeps every ID.

Run `node scripts/poe2-workshop-art-audit.mjs` to verify the built renderer's
offline currency and augment catalogs and refresh `POE2-WORKSHOP-ART.json`.
Use `--public` before rebuilding `renderer/dist/` to inspect current public
catalog and asset files. Use `--check` to reject report drift, and add
`--strict` to fail when any catalog record has no local art. Broken, blank,
unreadable or wrong-digest files fail in every mode.

The audit starts the real `makeServer` on an ephemeral loopback port and uses an
isolated Edge profile under `.validation/`. It writes labeled, paged contact
sheets to `.validation/poe2-workshop-art/sheets/`; this location is ignored by
Git. Null icon records appear in sheets as missing art and never count as
verified. Duplicate analysis groups shared artwork by decoded file digest; this
is expected for some tier or family variants.

Four in-process negative controls confirm rejection of malformed WebP bytes,
uniform blank pixels, wrong identity hashes and zero-dimension images. The
report links each currency image to its provenance digest and each augment
image to its hash-derived filename and pinned source revision. Supplemental
art leads are listed as evidence only and do not count as locally covered.
