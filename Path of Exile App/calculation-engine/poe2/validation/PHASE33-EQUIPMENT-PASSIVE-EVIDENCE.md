# Equipment and passive evidence

The independent TypeScript engine consumes normalized source modifiers. The pinned
PoB2 source is used for development verification only. Its archive and source
identities remain recorded in the existing reference manifests.

| Rule | Source and scope | Regression evidence |
| --- | --- | --- |
| Doubled Accuracy and no critical hits | Tree node 44017. Accuracy doubles after increased modifiers, and critical chance is multiplied by zero. | `passive-clause-integration.test.ts` checks the combined calculation. |
| Equipped shield scaling | Tree node 27687 and PoB2 `ModCache.lua` shield rating tags. Each complete 75 points of local Armour and Evasion grants 4% increased attack damage. | The integration test checks two complete units, unknown defence and inactive weapon sets. |
| Attribute scaling | Tree nodes 3281 and 31172 and PoB2 `ModCache.lua` per-stat tags. Complete attribute units apply before the stated speed cap. | The integration test checks spell damage, capped attack speed and missing attributes. |
| Equipment defence scaling | Tree node 31724 and PoB2 `ModCache.lua` use local Energy Shield on equipped boots as the source of flat Armour. | The integration test checks the local property and unknown source gating. |
| Quiver bonus effect | Tree node 30132 and PoB2 `CalcSetup.lua` and `ModStore.lua` add a scaled copy of active quiver bonuses with per-modifier precision. | The integration test uses the pinned Dexterity affix, and `poe2-quiver-effect.test.ts` covers precision and unresolved shapes. |
| Local and global rolls | Pinned `LocalIncreasedSpiritAndMana1` on Rattling Sceptre. Local Spirit and global Mana are resolved separately. | `equipment-source-rolls.test.ts` checks both roll endpoints. |
| Weapon Accuracy | Pinned local physical damage and Accuracy affix. Its flat Accuracy joins the global stack before increases and multiplicative effects. | The integration test checks the real affix and doubled Accuracy. |
| Resource and attribute scaling | Tree nodes 19044, 16618, 24039, 36564 and 46644. PoB2 per-stat modifiers use complete units of the resolved source resource or attribute. | `poe2-resource-scaling.test.ts`, `poe2-ordinary-resource-scaling.test.ts` and the adapter integration test cover ordering and unknown inputs. |
| Equipped defence scaling | Tree nodes 8143 and 17150. PoB2 `CalcDefence.lua` applies gained Armour to the pre-increase Evasion base, preserving slot scope. | `poe2-ordinary-item-scaling.test.ts` and `poe2-defence-gain-scaling.test.ts` check local ratings and target scaling. |
| Weapon Accuracy damage | Tree node 41008 and PoB2 `CalcPerform.lua` and `ModStore.lua`. Weapon BASE Accuracy grants physical damage with upward rounding before skill effectiveness. | `poe2-weapon-accuracy-scaling.test.ts` and the adapter integration test cover the actual local roll and missing inputs. |
| Keystone overrides | Tree node 56349. PoB2 sets maximum Life to one and prevents chaos hit damage without changing chaos resistance. | `poe2-keystone-overrides.test.ts` checks mixed hits and unknown overridden inputs. |
| Scoped overrides | PoB2 `ModParser.lua` and `CalcOffence.lua` distinguish spell base critical chance from increases. Equipped Body Armour MORE scales only the matching item. | `poe2-base-crit-armour-scope.test.ts` checks spell/attack separation and slot scaling. |
| Conditional equipment | Tree nodes 60913 and 34316. PoB2 `ModParser.lua` uses normal-rarity Body Armour and the UsingStaff condition respectively. | `passive-clause-integration.test.ts` checks normal, rare, active/inactive weapon sets and unknown inputs. |
| Spirit source flags | PoB2 `CalcSetup.lua` removes equipment BASE Spirit when prohibited. A no-Spirit override sets capacity to zero. | `poe2-spirit-source-flags.test.ts` checks equipment suppression and override. |
| Accuracy range penalty | Tree nodes 4709 and 35477 and PoB2 `CalcOffence.lua` scale the maximum distance penalty before interpolation. | `poe2-accuracy-penalty.test.ts` checks range boundaries and unknown distance. |
| Normal Body Armour bonuses | PoB2 `ModParser.lua` applies the Body Armour grants prefix to a normal-rarity body armour. | `poe2-normal-body-armour-bonuses.test.ts` and adapter tests cover mapping and rarity. |
| Socketed support and augment counts | Tree nodes 32151, 36728 and 56489 use the selected socket or equipment context. Unknown counts remain unresolved. | `poe2-socketed-support-resistances.test.ts`, `poe2-equipment-augment-count.test.ts` and adapter integration tests. |
| Passive gem levels | Allocated gem-level effects apply to matching selected and persistent skills before source-level lookup. | `poe2-passive-gem-levels.test.ts` and adapter integration tests. |
| Ring and amulet bonus scaling | PoB2 `ModParser.lua` assigns the same increase to each ring slot and the amulet. Ring application uses the equivalent amulet `ScaleAddMod` rounding from `CalcSetup.lua` and `ModStore.lua`. The pinned calculator lacks a ring application loop, so this extension follows the shared source semantics. | `poe2-jewellery-bonus-effect.test.ts` checks independent ring and amulet scaling and unsupported modifier gating. |
| Attribute contributions | Tree nodes 58591 and 32349 and `CalcPerform.lua` distinguish doubled inherent contributions and the Strength Life penalty. | `poe2-inherent-attribute-bonuses.test.ts` checks the combined rules. |
| Gem requirements | Tree node 53108 and `CalcPerform.lua` use the highest attribute for active gems. Support and equipment requirements retain their own rules. | `poe2-highest-gem-requirement-attribute.test.ts` checks eligibility. |
| Resistance transformations | Tree nodes 57959, 59759 and 48537 and `CalcDefence.lua` distinguish specific fire modifiers from combined resistance modifiers. | `poe2-resistance-passive-transforms.test.ts` and the adapter test check provenance and transformations. |
| Defence application | Tree nodes 63254, 32637, 13772, 64962 and 65173 use slot scaling, effective Armour and typed mitigation. | `poe2-slot-defence-multipliers.test.ts` and `poe2-body-armour-application.test.ts` check the corresponding rules. |
| Small passive effects | Tree node 30115 and `CalcSetup.lua` scale ordinary non-attribute, non-ascendancy nodes. | `poe2-small-passive-effect.test.ts` and the adapter integration test check scope and truncation. |
| Excess hit chance | Tree node 9294 grants critical chance from excess attack hit chance before critical increases. | `poe2-excess-hit-critical-chance.test.ts` checks the cap and critical calculation. |
| Bow projectile speed | Tree node 60764 and `CalcOffence.lua` copy increased or reduced projectile speed to bow hit damage. | `poe2-bow-projectile-speed.test.ts` checks matching and nonmatching weapons. |
| Shield skill damage | Tree node 10500 uses complete intervals of attack block chance. `CalcDefence.lua` resolves local shield block before global modifiers and caps. | `poe2-shield-block-scaling.test.ts` checks local, global and maximum values. |
| Runeforging Ward | Tree node 15622 uses local Body Armour ratings. The combined Armour and Evasion interpretation follows the tree wording and existing per-defence rules. | `poe2-runeforging-scaling.test.ts` checks complete units and excludes global rating increases. |
| Attribute alternatives | Tree node 46454 unlocks replacement choices on attribute passives. `PassiveSpec.lua` identifies Damage, Defences and Cost Efficiency options. | `attribute-alternatives.test.ts` checks allocation and weapon-set scope. |
| Wildsurge | Tree node 49363 applies more damage to Storm or Plant spells. Cost and duration remain separate. | `poe2-wildsurge-incantation.test.ts` checks both skill types and unrelated skills. |
| Critical scope | Tree nodes 11526 and 13724 require explicit Arrow or Ambushing source flags. The current skill catalog does not establish those flags, so offence is gated. | `poe2-scoped-critical-travel.test.ts` checks explicit flags and the distance ramp. |
| Socketed jewels | Tree node 17788 requires a socketed jewel identity and its modifiers. The current tree save contract contains socket IDs without jewel assignments. Arbitrary bonus scaling is gated. | `poe2-deferred-source-mechanics.test.ts` checks unknown-scope handling. |

The added focused numerical expectations are derived from the pinned source rules.
They do not constitute new PoB capture files. The existing equipment, hybrid and
scoped captures remain independently checked by the focused command.

Run `pnpm run poe2:verify-phase33-item-passive` from the app directory for the
source sweep, focused tests and reference captures. The command exits nonzero
while any source or family remains unresolved. The current matrix records the
measured status and the full strict verifier retains all independent gates.

## Numerical and legality examples

The pinned `phase33-equipment-modifiers-0-0` and `0-2` fixtures use the same
Warrior class and level. Their hybrid body-armour rolls change from 20% to 50%
increased Armour and Evasion, and their allocations and ring rolls also change.
The captured Armour values are 49 and 102, and Evasion values are 26 and 31.
`verify-poe2-phase33-equipment-modifiers.mjs` checks both values against the
pinned capture and requires eligible results. These are compound changes, so the
delta cannot be attributed to the body-armour roll alone.

For a focused rule example, node 30115 scales ordinary small passives by 50%.
With a base Accuracy of 100, node 15301's 8% reduction produces 92 without that
scaling and 88 with it. `passive-clause-integration.test.ts` verifies the source
lines and calculation. This focused synthetic allocation does not establish tree
legality. The captured fixture checks above separately verify legal eligibility.

The same integration suite also constructs a connected Warrior allocation to
Resolute Technique, node 44017, using the captured equipment fixture as a base.
At level 15 the verified allocation budget permits the path. The engine returns
126 Accuracy before the keystone and 252 after it, with critical chance reduced
to zero. Both Accuracy results pass the build eligibility check. This is a
rule-derived test using pinned tree data, without a new PoB capture.

Node 39552 grants rune tattoo sockets whose contents are unavailable in the
current save model. The adapter retains an unknown-scope issue for those clauses
and blocks dependent results until the socket contents can be represented.
