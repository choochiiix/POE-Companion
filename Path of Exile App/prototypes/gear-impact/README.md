# Ring impact study

Open [index.html](index.html) directly in Edge. Choose a replacement with the arrow keys in the ring group. Change the scenario to inspect a denial. This is a standalone prototype with fixed sample data, no engine imports, network requests or saves.

Can players spot a missed goal while comparing gains and losses on a narrow screen? The existing slot table scrolls horizontally and omits zero deltas at base `b3f74b6cb9a09a9fae6f7c3dafd9a54350418573`. This study shows one destination at a time, stacking each metric at 49rem and below. Switching costs an extra action and hides the other result.

- Ring 1 gains 11 Life to reach 2,902 and loses 3 percentage points of cold resistance. Ring 2 keeps Life unchanged and meets both goals. Neither has comparable hit DPS.
- Check the effective fire resistance against its uncapped totals and the absolute Energy Shield gain from zero. Denied scenarios suppress proposed values and changes for either destination.
- Sample eligibility and contexts illustrate a display contract. This study cannot verify game mechanics, calculate builds or rank equipment.

## Verification

From this directory run `node --test impact.test.mjs` with Node 22.18+, Edge and Playwright. Set `PLAYWRIGHT_MODULE` to the absolute Playwright package directory if it is outside the module search path. The test uses a fresh headless browser profile and a file URL.

Node 22.22.0 and Edge 159.0.4402.78 passed all eight checks including the parent test. Widths 320, 390, 480 and 768 px stacked, while 860 and 1440 px used table rows. Checks covered keyboard switching, focus, evidence disclosure, reduced motion, overflow, denial reasons, finite values, eligibility and context mismatch. No screen reader or player study was run.

## Decision criteria

Before considering integration, compare both designs with equivalent examples in counterbalanced order at 320, 480 and 860 px. Require every participant to distinguish zero from unavailable and identify each blocker. Target at least 15% lower median narrow-screen decision time, no loss of goal accuracy and at most 5% slower median wide-screen decisions. These are proposed thresholds. Adoption remains undecided.
