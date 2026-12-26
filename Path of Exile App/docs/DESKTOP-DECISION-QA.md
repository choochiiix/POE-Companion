# Packaged desktop decision QA

`test-poe2-desktop-decisions.mjs` runs the decision workflows in a dedicated Electron profile.
It exercises a built renderer with isolated user data and closes both Electron instances
after the transfer. The runner does not create an installer or publish artifacts.

## Run

From `Path of Exile App/`, with Node 22.18 or newer and the repository dependencies installed:

```powershell
node scripts/test-poe2-desktop-decisions.mjs --exe "C:\path\to\Exile Companion.exe"
```

The path must name the packaged application executable, not the setup installer. The app uses
its normal packaged loopback port, `127.0.0.1:4317`; close another Companion process first.
The runner creates a disposable profile in the operating system temporary directory and points
Electron `userData` and Market storage at it. It uses a synthetic build based on
`intelligence/doctor-supported-fixture.json`. It does not read, import, overwrite or delete a
personal profile. The profile and temporary fixture are removed at exit.

While features are in development, use the repository Electron target and a temporary server
port:

```powershell
node scripts/test-poe2-desktop-decisions.mjs --dev
```

Development mode uses the repository Electron target. The packaged check requires
`--exe`. Missing controls, external requests, uncaught renderer errors or failed assertions
fail the check. Keep the two temporary profiles with `--keep-profile` for diagnosis.
Use `--output "C:\path\to\qa-results"` to select the report directory. The report
omits build contents but contains local executable paths. Playwright can be resolved through `PLAYWRIGHT_MODULE` if it is not installed at the normal
repository resolution path.

```powershell
node scripts/test-poe2-desktop-decisions.mjs --help
```

The runner blocks renderer requests outside the local app origin and fails on attempted external
requests or uncaught renderer exceptions. It does not enable live pricing. Development mode
launches the repository Electron main process against the currently tracked renderer bundle; it
does not start Vite hot reload. The server and packaged app bind only to loopback.

## Coverage and measurements

| Phase | Evidence |
| --- | --- |
| Import | Opens Settings → Build transfer, selects the synthetic Monk build file, and creates a separate variant through the visible import review. |
| Cold and warm selection | Time from launching a fresh profile to class selection, from opening New build to class selection, and from choosing Monk with loaded data to the first skill button. |
| Native import | Review the level 100 Monk fixture through Settings, then save a separate variant. |
| Item comparison | Paste a complete ring, assert Ring 2 passes at zero penalty, change the penalty to −30, verify the four-point deficit and save the +35 cold plan. Record first-result and repeat-result times separately. |
| Workspace changes | Visit Character, Skills, Skill tree, Items and Build Studio. Sample memory after each transition. |
| Recovery | Seed linked records in the isolated source profile, download through Settings, close the app and launch a second empty profile. Restore with consent and verify the remapped character, paired guide, private note, Vault item, loadout, recipe, filter rule and +35 plan. |

For memory, the report records renderer JavaScript heap usage where Chromium exposes it, DOM
node count, and Electron `app.getAppMetrics()` working-set and private-byte values for each
process. Null values mean that Electron or Chromium did not expose that measurement. Compare
measurements from the same machine, executable, display configuration and fixture. They are
diagnostic observations, not a pass/fail memory budget or a claim about typical player sessions.

The [player decision record](PLAYER-DECISIONS.md) includes a local unpacked Windows run.
Keep temporary profiles and screenshots out of version control.
