# Discovery benchmarks · 26 December 2026

Run `npm run poe2:discovery:benchmarks -- --check` from the app directory. The
[full report](theorycrafting-benchmarks.json) records seeds, constraints, the first five
candidates, scores, cuts, ordered rule references, prerequisites, rejected edges and trial
outcomes. Look up each rule under `effects`, then follow its owner to `sources` for the
artifact and revision. [Catalog coverage](theorycrafting-catalog-audit.json) distinguishes
the game patch, source datasets and imported versions. The search has no fixture input.

## Results

Numbers give the one-based position of the first candidate satisfying each check. Each
row begins with only the stated input. The bounded search can miss other valid routes.

| Start and question | Retrieved result | Position |
| --- | --- | ---: |
| Voltaxic Rift, discover | Beyond Reach and Yoke of Suffering | 1 |
| Yoke, several ailments from one type | Voltaxic Rift and Beyond Reach | 1 |
| Bow and amulet, connect with one more piece | Beyond Reach | 1 |
| Same two endpoints, independent alternative | Xoph's Pyre | 3 |
| Boss, exclude Freeze and Electrocute | Xoph's Pyre | 1 |
| Infernal Step, address self-damage | Normal chest, Smith's Masterwork and Flowing Metal | 4 |
| Armour first, find a relevant downside | Infernal Step with the Normal chest route | 3 |
| Missing Normal body armour path | Rusted Cuirass and supporting requirements | 1 |
| Cyclone, trigger a Fire spell | Heat of the Forge, Fire Spell on Hit and Fireball | 1 |
| Cyclone, trigger an eruption | Volcanic Eruption and Radiant Grief | 1 |
| Ice Strike, find a quarterstaff | Pillar of the Caged God and Yoke | 1 |
| Ice Strike, alternate Cold permission | Pillar, Maraketh Artefacts and Yoke | 2 |
| Pillar, share attribute scaling | Gathering Storm and Hand of Wisdom and Action | 1 |
| Sand of the Dunes, find a Heavy Stun source | Formative Years and Boneshatter | 1 |
| Same start, extend to Wind Blade | Add Maraketh Artefacts to that route | 2 |
| Combat Frenzy, spend the charge | Barrage | 4 |
| Sanguine Diviner, produce a Physical spell hit | Bone Blast | 1 |
| Necromantic Conduit, address a Mana loss | Soulless Form | 1 |

There are 18 retrieval checks, 23 independent verification records, 24 rejection
cases and 21 trial cases. The retrieved proofs have 125 ordered steps. The report
cites 90 distinct effects across 74 sources. A successful retrieval can describe an
unfinished plan. Replay and legal staging have their own checks.

Of 17 staged build selections, 13 resolve the requested choices in the fixture and
four keep explicit setup warnings. The other four cases cover two rejected plans,
a conditional trigger preview and two alternative mastery assignments. None of
the 17 before-and-after comparisons establishes a whole-skill DPS improvement.

Trial fixtures start at level 90 with 240 of each attribute, 99 ordinary and 8 ascendancy
points declared, no weapon points, and weapon set 1. These are explicit test inputs.
They do not imply a real character has these resources. New travel assignments use
Dexterity, new gems use the first exact source level at zero quality and explicit socket
positions. A position alone leaves unlocked capacity unknown. The Lightning Arrow
pair and Cyclone with Volcanic Eruption are stageable with warnings for two and one
free support sockets respectively. Both remain partial selections. Standard staged
cases compare with the original, undo and redo, and check the original bytes. The
trigger payload and mastery alternatives have separate trial records.
Each whole-skill DPS comparison remains ineligible. The boss check with missing target
defences withholds offensive comparisons on both sides.

## A · Why Chaos hits can matter to Yoke

### Protecting this interaction

The generated report records this chain as `protectedInteractions`. It cites the
Voltaxic Shock rule, Beyond Reach Freeze and Electrocute rules, Yoke payoff, and
Xoph's Pyre alternate Ignite support. Removing the quiver loses the two buildup
permissions while Shock and the Pyre path remain. A legal Elemental Focus link is
recorded as a conflict. Restoring the source restores its rules. Application, threshold
and boss overlap remain unconfirmed. These checks do not claim a DPS gain.
`InteractionChecks` evaluates the selected skill and active equipment in the workspace,
build comparisons, imports, milestones and patch previews.

Protected selections use `poe-companion.poe2.protected-interactions.v1` with this
shape: `{ "version": 1, "interactions": [{ "id": "voltaxic-multi-ailment",
"buildId": "<build id>", "title": "Voltaxic Rift · multiple ailment types",
"protectedAt": 0 }] }`. The store is independent of concept, build and board saves.
Malformed entries are ignored; if browser storage is denied, protection stays in
session memory and the UI says so.

Current Voltaxic Rift (`unique:345@variant-2`) converts 100% of Lightning damage
to Chaos and allows Chaos hits to contribute to Shock chance. Beyond Reach (`unique:254`)
adds Freeze and Electrocute buildup at the cost of the quiver slot and 10–15% reduced
attack speed. The current Yoke (`unique:270@variant-2`) makes the enemy take 15–20%
increased damage per distinct elemental ailment type among **your** ailments on it.
The sentence spans two adjacent records. Its older 5–10% variant is kept separate.

Shock, Chill, Freeze, Ignite and Electrocute are distinct. Flammability, buildup, a
second source of Shock and other players' effects cannot supply extra types. Yoke
also reduces Ignite, Shock and Chill duration by 30–40%. There is no proof of an
application threshold, successful roll or overlap on a boss. Removing the quiver loses
Freeze and Electrocute on this route. Xoph's Pyre can independently open Ignite.
Removing or disabling the support loses that permission. An unsocketable link, a
second version of the same bow or a prevention effect blocks the conflicting plan.

Hand of Wisdom and Action adds 1–10 Lightning damage to **attacks** per 20 Intelligence
and gives 1% increased attack speed per 20 Dexterity. The check gives the player 40
Intelligence and follows the added attack damage through conversion. Stormbreaker
(`43139`) and Harness the Elements (`12611`) each say 20% increased player damage per
type on the enemy. That modifier applies at a different stage from Yoke's enemy damage
taken. From the tested Ranger, Stormbreaker costs 27 ordinary points or 15 ordinary
plus 2 ascendancy points via Pathfinder's Sorceress start (`16433@12795`). Harness
costs 11 ordinary from Ranger. Choosing the Warrior start (`16433@57253`) still costs
11 ordinary plus 2 ascendancy points. The two starts are alternative choices.

### Same Lightning Arrow, different reason to link

The original balanced Advisor led with Efficiency I, Rapid Attacks I and Life Leech I
for the bow, quiver and amulet. Its profile still contained Physical and Lightning.
The initial blank preview could even show Tremors and Aftershock III without the bow.
It dropped useful permissions when their separate damage clause missed a component.
Cost, provenance and tier could then dominate the ordering. Chain I leads the pinned
skill's separate source list.

The regression holds `LightningArrowPlayer`, level 1, quality 0 and set 1 fixed.
With Widowhail and a direct Lightning goal, Elemental Focus leads on its 25% more
Elemental Damage clause. With the converted hit and multi-ailment payoff, Elemental
Focus prevents the whole strategy. Xoph's Pyre leads even with no Fire component for
its extra Chaos clause. Its other clause allows Chaos to contribute to Flammability and
Ignite magnitude. Eternal Flame I can amplify the newly possible Ignite. Each link
lists a 120% cost multiplier. Two sockets, affordability and actual overlap still
need checking. Esh's Radiance can add damage, but repeats Voltaxic's Shock permission.
See [support evidence](THEORYCRAFTING-SUPPORT.md).

The benchmark `--check` remains strict. On mismatch it prints each changed JSON
path with its saved and regenerated values. The December 26 source review updates
four numerical summaries: both Yoke variants now include their distinct 5–10% and
15–20% ranges, and Stormbreaker and Harness the Elements state their source-defined
20% per distinct ailment modifier. The regenerated report also cites the Shock
keyword definition used by Voltaxic's rule. These are source summaries, not a
whole-build damage calculation.

## B · How far can armour take Infernal Step?

A use gains one Sacrificial Flame **before** dealing 400 Fire damage per stack to the
player. Maximum 3, expiry after 12 seconds without a gain. The skill strikes twice
plus three times per stack. Additional strikes have 113% more attack speed and the
skill has 15% more damage per stack. Those extra strikes do not establish extra skill
uses. No assumed use rate is converted into incoming damage per second.

Smith's Masterwork (`9988`) allows only Normal body armour and grants 200 Armour per
connected allocated notable. Flowing Metal (`13772`) supplies 50% applicability to
Elemental damage. Heatproof (`372`) separately supplies 30% for Fire. The pinned
self-damage line does not classify delivery as a hit. Both Armour paths are conditional.
The program does not add the percentages into an asserted mitigation rate. Tantalum
Alloy offers 75% Fire Resistance and Leather Bindings offers 3% maximum Life regeneration.
Check resistance caps, recovery restrictions and repetition before judging survival.

The Rusted Cuirass and Flowing Metal setup used one ascendancy point. The wider fixture
with Heatproof, Tantalum Alloy and Leather Bindings used 16 ordinary and 3 ascendancy
points. Removing Flowing Metal removes its potential contribution. A Unique chest,
an affix on the required Normal chest, a damage-over-time or cost classification, and
insufficient ascendancy points all break the relevant branch. Heatproofing protects
against damaging ailments and supplies no proof here. Oro's Sacrifice (`unique:449`)
has no recoverable Infernal Step grant in these inputs. The trial stages a separate
skill definition with unconfirmed acquisition. [Defence evidence](THEORYCRAFTING-DEFENCE.md)

## C · Two independent Cyclone triggers

The current Cyclone definition allows a self-used melee Strike. Use a compatible
two-handed sword or two compatible one-handed swords. One one-handed sword alone
failed staging. A triggered hit cannot supply the initial player attack.

* **Fire spell.** Heat of the Forge (`22541`) grants Fire Spell on Hit. Its active
  mechanism gains 3 Energy per enemy Power on a melee attack hit, modified by the
  hit's share of the target's ailment threshold. It triggers its socketed spells and
  loses all Energy on reaching maximum. The test supplies one socket and level 1
  Fireball (`FireballPlayer`). Its 1,200 ms base cast time yields a maximum of 120
  at 10 per 0.1 seconds. The listed 10 Mana becomes zero for the supported payload
  under this specific source. That does not make the delivery attack free. The trial
  checks a proposed socket configuration in memory. Activation, real stored Energy,
  hit cadence, target Power and sustained casts remain unknown. Comet, zero sockets
  and a demand to fire with no Energy fail independently.
* **Eruption.** Volcanic Eruption requires an eligible self-used Strike that hits an
  **already Ignited** enemy. Radiant Grief can provide the prior condition in Presence.
  An Ignite first inflicted by this hit is too late. The eruption has a 400 ms cooldown
  and one stored use. A non-Strike fails. No loop or guaranteed rate follows.

The two-handed Smith trial spent 2 ascendancy points. Other skill and sword selections
are separate trials. Oro's missing grant cannot prove either route.
[Trigger evidence](THEORYCRAFTING-TRIGGERS.md) · [Payload trial](THEORYCRAFTING-TRIGGER-PLANS.md)

## D · Attribute thresholds, mastery choices and Sand Disks

Pillar (`unique:203@variant-2`) is a quarterstaff. Each 10 Strength gives 10% increased
weapon damage, each 10 Dexterity gives 1% increased attack speed, and each 10
Intelligence gives 1% increased attack area. Ice Strike converts 80% of Physical damage
to Cold. Maraketh Artefacts (`37`) lists 15% increased Strength, Cold hit contribution
to Flammability and Ignite magnitude, and a Wind Blade from a Sand Disk hit. Each
branch has separate prerequisites. A staff hit does not by itself create a disk.

The Duelist, Master at Arms trial required an explicit intermediate Formative Years
choice and spent 7 ascendancy points with Manifold Master and Conviction. The third
quick use that enables a Final Strike is conditional. Assuming that use keeps the
repeat conditional on the declaration. Conviction permits two Final Strikes in
succession. Ruin gives splash. The test assigns them to different weapon sets.
Taking both on one set or combining incompatible artefacts fails.

Reverse discovery found `30726@52303` granting the relevant Sand of the Dunes skill
and a separate Boneshatter on a target Primed for Stun. The disk **Cannot Stun**.
Only an external event can start this route. A generic Sand Disk tag does not prove
the required hit. Removing Boneshatter loses this event source. The Felled Greatclub
fixture spent 5 ascendancy points and left its damage component unresolved. It
cannot be silently combined with the quarterstaff branch.
[Mastery evidence](THEORYCRAFTING-MASTERY.md)

## Independent checks

Combat Frenzy into Barrage still requires an actual charge-producing event, Spirit
and activation. The Sanguine Diviner wand trial resolves the specific Bone Blast
grant. Comet supplies Cold permissions while its threshold test stays an assumption.
The Witch, Lich route spends 4 ascendancy points. Necromantic Conduit drains 5%
of maximum Mana per second. Soulless Form recovers Mana using 6% of maximum Life
per second. It also changes regeneration and bypass behavior. The pools, restrictions
and costs determine whether this helps. A resource loss is kept separate from damage.
