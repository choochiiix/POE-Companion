# Theorycrafting support advice

## Scope and current behavior

`renderer/src/features/poe2/advisor/ConceptAdvice.tsx` renders support roles against a selected
concept and the current character build. It accepts raw local item, active skill, and passive IDs in
`pieces`, then also checks equipped unique identities from the non-weapon equipment and the active
weapon set only. Passive variants use the exact selected effect ID. A passive node with unresolved
variants is not treated as though its base lines were selected. Item variants must match the exact
catalog variant identity. An equipped versioned unique with no saved variant identity does not
inherit the catalog's current clauses. Stored explicit and implicit lines remain available and the
missing variant identity is shown in the concept warnings. Unknown IDs remain visible as unresolved inputs. Selected passive clauses
participate in the concept context, while other skills cannot contribute effects to the exact active
group. Linked support facts use the saved level, stat set, enabled state and quality lines.
`ConceptAdvice` is embedded in Theorycrafting Supports, concept discovery, Link Studio and the
Experiment Advisor view. Existing `Advisor` recommendations and the all-support browser remain available.

**Skill first → Source picks** shows the source's own list alphabetically.
**Compare with advice** opens the contextual evaluation beside the list on wide
screens or above it on narrow screens. The source list retains its independent
eligibility checks and explicit Skills handoff. Dismissing the comparison leaves
the current build and the list unchanged.

The adviser checks each support with the existing `checkLink` boundary for the selected skill
grant and stat set, link group, current support metadata and slot availability. Disabled and
already-linked supports are labeled separately. It keeps unavailable source records and
unverified support checks visible. A candidate that supplies an evidenced concept prerequisite
can receive the `enabler` role without a current numeric damage delta. A single-link
button passes one ID to `onTry`. A pair passes two IDs after sequential and final
link checks. The Advisor sequence planner also accepts three-link plans. Changing
the group or socket invalidates the prior choice. Each destination rechecks
the full group.

The package section checks a bounded, role-diverse set of two-support candidates. Multi-ailment and
control goals can pair missing contribution routes with a complementary support. The damage goal can
also show an evidenced added-hit component paired with a support that needs that hit type. Each
candidate is replayed through `checkLink`, which resolves the full enabled group and rechecks all
existing supports after the second addition. A full five-support group cannot accept a two-support
package through a single replacement. The UI shows net socket use, the two clauses, source
multipliers, condition warnings, and the exact source lines lost when replacing an existing support.
The five-link limit caps the group. With no declared socket budget, a pair asks the
player to check that two sockets are free, or one if replacing a support. The trial
lists that requirement until the player sets **Open support sockets** in **Goals &
limits**. Replacing one existing link with one new link consumes no extra socket.
Trial staging remains a separate action. Only the independent comparison engine
can verify numerical changes.

The existing Advisor no longer gives source-listed picks an ordering bonus. It keeps their badge
as source provenance. The paired test also checks Elemental Focus's explicit ailment prohibition
against the Yoke route and retains that source line as a concept conflict. The existing package
builder replays each pick and checks the entire final group before staging. The local Xoph's Pyre
support remains link-eligible for a Chaos hit setup with no Fire component. Its Chaos contribution
to Flammability and Ignite magnitude is shown as an active source role. Its separate Fire-as-extra-
Chaos clause is conditional when Fire is not evidenced.

## Contributions and goals

The inferred goal uses the selected part and available damage, alternate contributions
and applicable per-type rewards. A Chaos hit plus such a reward or a verified alternate
Chaos contribution points to multi-ailment advice. Other goals include a direct Lightning
hit, general damage, trigger delivery and sustain. The goal picker overrides inference.
The selected concept, encounter, active set, group, exclusions and proposed changes are
part of the advice context.

The proposed row uses its exact level-one, zero-quality clauses. Saved links use their
own levels and quality. Global conversion removes a fully converted component. Gain as
extra still reads its pre-conversion input. Distinguish **which damage type** can
contribute from **how many unique ailment types** can occur. For example, a Lightning
hit can already Shock, but supplying a Chaos route to the same Shock still matters to
a one-type goal. The resulting Shock can only count once.

## Same skill, different supports

For Lightning Arrow with Voltaxic Rift, Beyond Reach and Yoke of Suffering, balanced
advice originally led with Efficiency I, Rapid Attacks I and Life Leech I. Its profile
still described Physical and Lightning. The initial preview could even suggest Tremors
or Aftershock III for a character without the proposed bow. The earlier evidence
filter missed alternate permissions and the sort favored source picks and lower
cost or tier. Chain I is still the first listed source recommendation.

The [paired check](theorycrafting-benchmarks.json) uses the same level 1 projectile
on set 1. With Widowhail and direct Lightning, Elemental Focus leads with 25% more
Elemental Damage. With the Chaos conversion and per-type reward it directly
conflicts. Xoph's Pyre takes the lead even with no Fire damage. Its independent Chaos
permission can enable Ignite. Eternal Flame I can then improve that route. Both links
have a listed 120% cost multiplier. Upfront cost is unavailable for this exact group.

With Voltaxic, Esh's Radiance repeats an existing Chaos-to-Shock permission.
Its extra damage can still matter. In contrast, the isolated Arc fixture starts
without Chaos. Esh's Radiance supplies extra Chaos from Lightning and allows it to
contribute to Shock. The panel explains that both inputs still count as one type.
Electrocute's Lightning-only permission remains available for a general ailment goal.

## Verification

Run these commands from the app directory after rebuilding the renderer.

```powershell
node --experimental-strip-types --test "renderer/src/features/poe2/advisor/*.test.ts" "renderer/src/features/poe2/link-studio/*.test.ts"
node scripts/test-poe2-discovery.mjs --advice
```

The browser case checks goal selection, link sequence invalidation, current, pinned
and session-only draft sources, explicit full-socket replacement and disabled links.
It verifies that exploring does not write the character. See [the QA record](THEORYCRAFTING-QA.md)
for the integrated results. Advice alone establishes neither an application threshold
nor a numerical improvement. The independent calculation gates still apply.
