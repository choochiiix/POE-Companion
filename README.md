# POE Companion

POE Companion is a local-first workspace for Path of Exile 2 builds, crafting, passive trees,
skills, item reference and market tools. It uses a React frontend, a local Node server and offline
data. Your builds and notes stay local. Market sync is optional.

Start with the [desktop workspace guide](Path%20of%20Exile%20App/docs/INNOVATION-LAB.md)
for Build Studio, linked Notes, Canvas, crafting experiments and build guides.
The guide includes a Spark walkthrough and keyboard shortcuts.

The app and contributor instructions are in [`Path of Exile App/`](Path%20of%20Exile%20App/README.md).
See the [PoE2 project roadmap](POE2-PROJECT-ROADMAP.md) for calculation milestones and current
readiness. Dated implementation and validation records remain in the app documentation.

Start it with `Path of Exile App/Start Crafting.cmd` or `npm start` from that folder, then open
**http://127.0.0.1:4317/**. Keep using this origin for existing browser saves.

Before making changes, read the app [README](Path%20of%20Exile%20App/README.md),
[start guide](Path%20of%20Exile%20App/START-HERE.md) and
[current handoff](Path%20of%20Exile%20App/docs/HANDOFF.md). Do not commit or push unless the user
asks.

## Windows worktrees

On the E: drive, open the folder for the task in T3 Code. Each folder has its own checked-out
files and branch. Run `git worktree list` from any of them to see the current paths and branches.

| Workspace | Folder | Branch |
| --- | --- | --- |
| Primary | `E:\GitHub\POE Companion` | Run `git branch --show-current` to check |
| Frontend | `E:\GitHub\Worktrees\POE Companion\Frontend` | `team/frontend` |
| Backend | `E:\GitHub\Worktrees\POE Companion\Backend` | `team/backend` |
| Experimental | `E:\GitHub\Worktrees\POE Companion\Experimental` | `team/experimental` |

Run app commands inside `Path of Exile App` in the chosen folder. For example, to check the
Frontend branch in PowerShell, run

```powershell
Set-Location -LiteralPath 'E:\GitHub\Worktrees\POE Companion\Frontend\Path of Exile App'
git status --short --branch
```

Uncommitted edits stay in the folder where you make them. Updating `main` leaves the three
team branches at their own commits until you bring the changes into each branch.
