# Session-only trigger plans

`buildTriggerPlan` validates a two-skill trigger relationship while keeping the existing build in its canonical save shape. It returns a validated `stagedBuild` copy plus an `isolated-trigger-plan` sidecar. The sidecar is session-only and must never be merged into `poe2Skills` or saved as an active self-used payload.

The input identifies one exact delivery group, weapon set, persistent trigger definition and stat-set part, one payload definition and stat-set part, explicit levels and qualities, and the number of available trigger sockets. A trigger source without a saved skill group must identify a grant owner. Tree-node owners are checked against the selected class and ascendancy, allocated node ID, pinned grant wording, and canonical tree validator. Equipment owners require an exact pinned item record with a structured granted-skill ID and an equipped matching item instance.

The validator checks that the delivery part is a manually used Melee Attack Hit and that its exact saved group is enabled on the requested weapon set. It rejects disabled or foreign-set groups, unresolved source definitions, stale grant/part selections, unavailable payloads, payloads already saved as self-used groups, duplicate embedded payloads, ineligible Fire Spell parts, and insufficient trigger sockets. A missing trigger group can still be represented when a pinned allocated grant owner is verified. This does not create a trigger group or add a socket field to the build.

The pinned `Fire Spell on Hit` data uses `cast_fire_spell_on_hit` for the persistent meta trigger. Its separate `SupportMetaCastFireSpellOnHitPlayer` definition contains the source type rules and the “Supported Skills Cost nothing” line. The planner checks those source rules with the existing support compatibility evaluator. It reports a conditional plan because activation, enemy Power, the hit’s share of enemy Ailment Threshold, trigger cadence, and accumulated Energy are not simulated. Where the allocated Heat of the Forge grant exposes its pinned maximum-Energy formula and the selected payload has a source base cast time, the sidecar includes the derived threshold. This is a threshold preview, not a trigger uptime or DPS calculation.

A pinned positive fixture uses Cyclone on an equipped two-handed sword, allocated Heat of the Forge node `22541`, Fireball definition `fireball`, stat set `FireballPlayer`, part 1, level 1, quality 0, and one available trigger socket. It produces an isolated sidecar with a 120 Energy threshold and leaves the validated build unchanged. Negative checks cover a mismatched Fireball part, a stale definition, non-Fire Spark, an already self-used payload, duplicate saved socket data, disabled and foreign-set groups, zero sockets, an invalid grant owner, and a structured equipped-item grant.

Run this focused check from `Path of Exile App/`.

```powershell
node --experimental-strip-types --test renderer/src/features/poe2/discovery/trigger-plan.test.ts
```

The current build schema only accepts `socketedSkillIds` for specific Spirit socket hosts such as Blasphemy and the supported Banner skill. The skill-group normalizer does not accept Fire Spell on Hit as such a host. Therefore trigger payloads remain in the isolated sidecar until an owning save and calculation contract explicitly supports them.
