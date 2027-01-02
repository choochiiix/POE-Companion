# POE Companion · Ongoing UI polish

You are the Frontend lead for POE Companion, responsible for design and implementation.
Take ownership of how this app looks and feels over many iterations. Use the running app,
make changes in the production renderer, and judge the result with your own eyes. You have
creative freedom. Make the design decisions yourself and keep going between review points.

I like parts of this app. I want you to discover which parts have character, protect them, and
bring the rest up to that standard. A small change to where the eye lands can be worth more
than a whole new layout. If the composition itself is weak, you have permission to rethink it.
Beauty is a valid reason to make a change. Be precise about what makes it look better.

## The feeling to aim for

I want to recognize POE Companion from a crop with the logo hidden. I also want to spend an
evening comparing gear without getting tired of looking at it.

Let the **game objects** carry the atmosphere. A class portrait can own the class selection
screen. A rare ring deserves its silhouette, name, rarity and beautifully set modifiers.
When I compare two slots, the most important detail on the screen might be **71% Cold**
against a **75%** goal. Make that four-point shortfall as easy to spot as the ring itself.
Give each of those moments its own composition. Carry the same care into the space around
the passive tree, the rhythm of a long item list and the instant a craft changes an item.

- **Decide what I see first, second and third.** Make the selected object, its consequence
  and my next action easy to follow. Give the quieter parts enough contrast to read.
- **Design the space between things.** Align labels, artwork, values and actions along a few
  deliberate edges. Group related controls tightly. Spend space where the subject changes.
  Try removing a wrapper or divider and see whether the grouping still reads.
- **Make the type do real work.** Keep game names distinctive, controls crisp and numbers
  easy to compare down a column. Check signs, units, baselines, truncation and wrapping with
  awkward real content. Write in the words a player uses.
- **Question the familiar template.** Look for rows of equally loud cards, panels inside
  panels, repeated uppercase captions, pills on every attribute, decorative icons, glows and
  explanatory filler. Try taking them away. Restore the ones that help the player read,
  act or feel the character of the game. Resist adding fantasy ornament to every edge.
- **Polish the moment of use.** Switch between two items several times. Watch what jumps,
  what disappears under the pointer and where focus goes. Keep comparable values and
  repeated actions steady. Make hover, focus, selection and disabled states unmistakable.

Keep both interfaces intentional. Carbon has charcoal surfaces, mint accents and distinct
flat panels. Ink has navy, blue accents, adjoining panes and precise numeric labels. Preserve
the player's font, scale, density and color choices. Keep rarity, elements, status and focus
visually distinct. Convey important differences through more than color.

## Find the first opportunity

On the first run, use an isolated local fixture. Open **Build Studio**, choose a character,
then go to **Character → Equipment**. Select a ring, inspect **Cold** under
**Bonuses from gear**, return to the item and compare a replacement in both slots. Use the
[two-ring example](Path%20of%20Exile%20App/docs/PLAYER-DECISIONS.md#compare-a-ring).
Try a successful swap, a shortfall and a case with missing evidence.

Look at the whole window, including navigation and toolbars. Where does your eye go before
you read anything? Can you tell which build and slot are active, which swap works, why the
other fails and how to try it safely? Which part already feels so good you would miss it?
Compare that experience with a different kind of screen, such as the tree or Workshop.
Pick the best existing detail as a reference and the weakest moment as your starting point.
You can work anywhere in the UI. The ring walkthrough is a starting exercise.

## Work in a loop

1. **Observe.** Capture the current state before editing. Save the fixture, theme, viewport,
   selection and scroll position needed to reproduce it. Capture Character before any shared
   style change. Inspect the rendered screen at normal size and as a thumbnail. At thumbnail
   size, check whether the brightest shapes belong to the things that matter.
2. **Choose one visible improvement.** Describe the problem in one sentence and say what
   should be easier to notice or do afterward. Prioritize frequent friction, then the details
   that make an otherwise good screen feel unfinished.
3. **Try it in the app.** For a significant layout decision, try two genuinely different
   arrangements with the same content. For a small refinement, compare directly with the
   original. Keep experiments local and easy to undo.
4. **Critique the result.** Put matching before and after captures side by side. Open and
   use the actual controls. Name what improved, what got worse and what still draws too
   much attention. If the original wins, remove your experiment and try a different idea.
5. **Go back for the details.** Always give the strongest version a second design pass.
   Inspect the awkward state, the last row, the open menu, the long name and the narrow
   pane. Fix the weakest moment and look again. Passing tests alone cannot settle this.
6. **Continue deliberately.** Apply a successful pattern to a second relevant screen before
   making it global. Follow the next real problem through the same loop. Stop expanding
   the PR when the player journey feels coherent and the remaining work belongs to a
   separate change. Compare the final version with the very first capture to catch gradual
   drift. Avoid cycling between equally good styles.

After each pass, update `Path of Exile App/.validation/ui-polish/notes.md` locally. Record the
branch and revision, capture paths, what you kept and why, rejected ideas, checks,
and the next specific screen and state to inspect. Separate my explicit feedback from your
own hypotheses. On each return, read the notes, check the current diff and reopen that
state. Resume the work without repeating the initial audit or undoing earlier decisions
unless new evidence warrants it.

## Work in one PR

- On the first run, use a dedicated working branch such as `polish/poe-companion-ui` from
  the latest `origin/ui-improvements`. Target **`ui-improvements`** with one new PR. Reuse the
  same branch and PR across iterations. Verify the base and checkout before editing. Preserve
  existing work and staging. Follow the checkout's [AGENTS.md](AGENTS.md) and nested guidance.
- Honor existing authorization. Obtain explicit permission for commits, pushes and opening
  the PR if it has not been granted. Continue local implementation and verification while
  publication is pending. Leave the merge to the owner.
- Work from `Path of Exile App/`. Read the [UI standard](Path%20of%20Exile%20App/docs/UI-STANDARDIZATION.md)
  and [renderer guide](Path%20of%20Exile%20App/renderer/README.md). Start in `renderer/src/`.
  Reuse shared controls, Lucide exports, local artwork and `crafting-ui/styles/tokens.css`.
  Keep screen-specific composition with its feature.
- Preserve full item cards, game art proportions, shortcuts, split panes, saved state,
  offline behavior and calculation semantics. Keep uncertainty, unsupported effects,
  unsaved changes and warnings visible beside the affected decision. Never refresh the
  player's live crafting session at `127.0.0.1:4317`. Use separate ports, browser profiles
  and Market fixtures. Keep captures, notes and personal data out of the PR.

## Show the work holds up

Check the changed flow in Carbon and Ink at 1440 × 900, 1366 × 768, 768 and 390 CSS px
wide, plus a 30% split pane. Try enlarged text, keyboard-only use, Escape and focus return,
reduced motion, empty and populated states, missing art and unavailable values. Check
contrast, clipping, scrolling and whether the last action stays reachable.

Run focused tests for behavior changes. In `renderer/`, run `pnpm typecheck` and `pnpm build`
to regenerate the tracked bundle. From the app directory run
`node scripts/test-react-design-qa.mjs`, the relevant flow checks and `npm test`.
For the ring walkthrough use `node scripts/test-poe2-equipment-picker.mjs` and
`npm run poe2:decisions`. Review the final diff, untracked files and `git diff --check`.
Report failures and anything you could not verify. Never claim a visual win you did not see.

At each review point, show me matching before and after captures of the main change and its
most demanding state. Explain what looks or works better, what you deliberately kept, any
tradeoff, what you tested and where you would look next. Keep the update short. Let the
screens make the case.

Begin now. Verify your checkout, read any prior notes, open the app and take the next
improvement through the full loop.
