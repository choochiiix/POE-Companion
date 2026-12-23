# Skills granted by items

[Source links and exact IDs](POE2-WORKSHOP-GRANTS.json) come from the pinned base item's
`skills_granted`, modifier `grants_skill_gems`, and current Unique lines. Regenerate with
`node scripts/poe2-workshop-grants.mjs` after generating items, before the Chance pool.
The script resolves 141 distinct skills on 56 ordinary equipment bases and 55 Uniques.
Fourteen other Unique rows have ambiguous or incomplete grants. Their text is reference
material and cannot authorize upgrades. The report lists each one and also identifies 39
Heist, unused or DNT equipment records removed from new Workshop sessions.

## Starting a copy

Use a level 16 Pyrophyte Staff. Its level 5 skill starts with two support sockets.
The [item-level table](https://www.poe2wiki.net/wiki/Gem_socket) has overlapping intervals
from item level 62 onward. We sample uniformly between eligible levels, including 19 and
20 at item level 85. This overrepresents rare level 20 drops. Level 10, 15 and 20 skills
start with three, four and five sockets respectively. These are simulated maximum levels.
The Workshop does not apply a character's downscaling or grant a character a skill.

[Lament, Portent and Absent Amulets](https://www.poe2wiki.net/wiki/Amulet) roll a single
buff from their lists with equal assumed weights. A fixed multi-skill Unique such as The
Coming Calamity instead grants all three listed Heralds. The model shares one generated
level and one support count across them.

## Applying currency

The [0.5.0 notes](https://www.pathofexile.com/forum/view-thread/3932540) and
[Jeweller rules](https://www.poe2wiki.net/wiki/Perfect_Jeweller%27s_Orb) allow a
Jeweller's Orb on a gem or item skills. Choose any higher tier directly. A Lesser,
Greater or Perfect Orb sets three, four or five supports across the item's grants.
Augment slots never count as support sockets. Perfect Flux upgrades all recorded grants
below 20, keeping their existing support count, consistent with this
[observed result](https://www.reddit.com/r/PathOfExile2/comments/1x384m0/til_you_can_use_jewellers_orb_on_an_item_to/).
That observation is community evidence. The chosen IDs, original level, socket count,
Jeweller ID and Flux override are checked independently. Existing equipment with no grant
record keeps its previous state. Exact item copies can preserve the grant record. A Flux
override blocks handoff because the character consumer cannot guarantee its effect.

Run `node --experimental-strip-types --test crafting-engine/test/poe2-workshop-grants.test.ts`
to check every linked source, overlapping levels, illegal overrides, spending and replay.
