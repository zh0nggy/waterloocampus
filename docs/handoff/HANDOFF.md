# Handoff: campus verification A09–A12

## Final pass, 2026-12-25

This section is newer than the rest of this page and the four area files. A09–A12 were compared, repaired and swept again. They wait for the user's review. Nothing is committed, and the README rows are not ticked.

**Checks on the final source:** typecheck and build exit 0. All A09–A12 checks pass in this checkout. The full verify passes in a copy of the project with A14 switched off. In this checkout two verify groups fail, both on A14 ground that another session was still editing (lots `w309783312` and `w556547010`).

**Repairs in this pass**

- Map border: walks, drives and road lines now run to the edge with a straight cut. No round caps or short stops.
- Widths: gradual tapers where walks and drives changed width suddenly (`NARROWED` in `a10Site.ts`, `a12-taper-split` in `a12Site.ts`, `w145079003` in `a01Lots.ts`).
- LRT platform beside Seagram: the ramp now ends at the sidewalk's edge. Before, it covered 5.8 m² of the walk.
- Ambulance station: openings stay on their wall.
- Seven landscape stones moved off the park drive, and two bleachers and two light poles moved clear of paths and lots at the west diamonds.

**New regression checks:** openings past a wall end, stones on paving (`a11_checks.ts`); walks short of the border, sudden width steps, poles, fences and stands on paving (`a12_checks.ts`); platform ramp over a walk (`a10_checks.ts`).

**Not confirmed against live Hanzpo:** the rear and west side of the recreation complex, the side walls of the Luther Village residences, and the joint between the Servery wings. South of Westmount, Hanzpo has only generic buildings.

Snapshot taken 2026-12-23 at about 21:10 EST, with weekly usage at 97%. Four sessions were **still editing this checkout** at that time. Check `git status`, file times and any `docs/handoff/A09.md` to `A12.md` files first: those are written by the sessions themselves and are newer than this page.

Items marked *(from logs)* were read from the sessions' saved check output. Nothing here was re-run while writing this guide.

## The task

Run the `campus-hanzpo-verification` skill on A09, A10, A11 and A12: build each area from Street View, compare every facade and road with https://waterloo.hanzpo.com, repair the differences, and repeat until a full sweep is clean.

Read these before editing anything:

1. `.claude/skills/campus-hanzpo-verification/SKILL.md`: the workflow.
2. `.claude/skills/campus-hanzpo-verification/references/corrections.md`: the user's corrections. These win over the skill. Record any new correction here in the same turn.
3. `references/grading.md` and `references/paving.md` in the same folder.
4. `README.md`, "Campus Verification Areas": boundaries and start positions.

`.claude/` is ignored by git, so the skill exists only on this computer. An agent working elsewhere needs a copy of that folder.

## State of the repository

- Branch `main`, last commit `e64b72e`. A01–A08 are committed and ticked in the README.
- **All A09–A12 work is uncommitted**: 13 modified files and 26 new ones. Do not reset, stash, clean or check out over it.
- The user's rule: do not commit or push unless they explicitly ask.
- Tick an area in the README only after the user confirms they see no mistakes.

| Area | Layout and levels | Landmarks | Checks |
| --- | --- | --- | --- |
| A09 | `client/src/a09Site.ts` | `client/src/landmarks/a09Seagram.ts`, `a09Grounds.ts`, `a09Residence.ts` | `tools/a09_checks.ts` (`checkSeagramLots`) |
| A10 | `client/src/a10Site.ts`, `a10Grade.ts` | `client/src/landmarks/a10Seagram.ts`, `a10Grounds.ts`, `a10Buildings.ts` | `tools/a10_checks.ts` (`checkSeagramPark`) |
| A11 | `client/src/a11Site.ts`, `a11Grade.ts`, `a11Plans.ts` | `client/src/landmarks/a11Westmount.ts`, `a11Grounds.ts`, `a11Buildings.ts` | `tools/a11_checks.ts` (`checkWestmountBauer`) |
| A12 | `client/src/a12Site.ts`, `a12Grade.ts`, `a12Plans.ts` | `client/src/landmarks/a12Park.ts`, `a12Grounds.ts`, `a12Buildings.ts`, `a12Complex.ts` | `tools/a12_checks.ts` (`checkParkBauer`) |

All four areas are wired into the same shared files: `world.ts` (access, grading, lane paint), `terrain.ts` (area polygons, lots, footbridge decks), `districtPaving.ts`, `bounds.ts`, `landmarks/index.ts` and `tools/verify_scene.ts`. Older A09–A12 geometry was removed from `waterlooParkSouth.ts` and `seagramSouth.ts`. Make small edits in shared files and re-read them just before each edit.

## Where each area stands

### A10: finished, waiting for the user's review
- Its session has stopped. Details, review links and known gaps are in `docs/handoff/A10.md` (21:20).
- `checkSeagramPark` passed at 21:08, and typecheck and build at 20:57, by its session's account.
- The full `npm run verify` never completed as one command on the final code.
- It widened some limits in `tools/a10_checks.ts`: bend 6.5 cm on drives and footways, lean 6.5% on added paths, climb 10%.
- **Next:** the user's review.

### A11: finished, waiting for the user's review
- Its session has stopped. Details, review links and known gaps are in `docs/handoff/A11.md` (21:23).
- By its session's account, `checkWestmountBauer` passed at 21:18, typecheck and build at 21:22, and the final sweep found nothing new.
- The gazebo boulder was moved to `447.4,-643.4` after that sweep and nobody has looked at it yet.
- **Next:** look at the boulder, then the user's review.

### A09: two known faults
- `checkSeagramLots` failed at 21:04 with one fault: the Laurel Trail bends 6.7 cm at `322.9,125.1` *(from logs)*. This run may predate later edits.
- At a road junction, a stray curb crosses the road and one crossing is only half width. Hanzpo shows full-width crossings at both ends and no curb. The session was tracing the cause. Its notes do not give the coordinates.
- The four sides of the residence were reviewed, and the west door landing was smoothed.
- **Next:** fix both faults, rerun the A09 checks, then sweep again.

### A12: furthest from done
- **Update:** A10's run at 21:12 found 125 faults, starting at lot `w34732728` near `623,-517` and the sidewalk near `513..521,-666`. The final verify stage at 21:17 reported `w34732728` uneven by 12.9 cm near `669.2,-539.2` and no longer reported `w485033007`. The older 508 count below is out of date.
- `checkParkBauer` reported **508 faults** at 21:02 *(from logs)*. The ones I read are lots that tilt or bend:
  - `w485033007` is the worst of those, up to about 22% tilt and 23 cm of bend, between `812,-721` and `842,-779`.
  - `a12-southeast` and `a12-south` tilt 7–10%.
- The session found that many flagged spots are sloped grass beds beside the wall, not asphalt. It planned to exclude beds from the check and ease the paved lots into the building beside them.
- `a12Site.ts`, `a12Grade.ts`, `a12Plans.ts` and `a12_checks.ts` were saved at 21:07, after that run, so rerun before trusting the count.
- **Next:** rerun `checkParkBauer`, confirm any excluded spot really is a bed, fix the remaining lots, then start the visual sweeps.

## Shared failure: A01

The final verify stage failed at 21:17 on two things: A12's lot `w34732728` (see A12) and steep path triangles in A01. Those cover 0.115 m² against a limit of 0.05 m² (`steepA01Area` in `tools/verify_scene.ts`).

The cause of the A01 fault is known. Seven new triangles, about 0.084 m², sit at `576.34..576.46, -102.40..-101.92`, where A09's edge touched the shoulder of the Laurel Trail. A11 reports that the A09 session confirmed this and is moving its edge back. `a09Site.ts` was saved at 21:21, but no check has confirmed the fix. Rerun `final` to find out. Do not raise the limit to get a pass.

## How to resume

1. Make sure no other session is still editing: compare file times with the clock.
2. Run `npm run typecheck` and `npm run build`.
3. Run the checks in parallel groups. A copy of A09's helper is saved here. The arguments are the project folder, an existing output folder outside the project, how many groups run at once, and optionally which checks to run:

   ```powershell
   node docs/handoff/verify_parallel.mjs C:/Users/asian/waterloocampus <output-folder> 2 checkSeagramLots,checkSeagramPark,checkWestmountBauer,checkParkBauer,final
   ```

   Leave off the last argument to run everything. Keep it at 2 at a time: a full run took about 24 minutes with several sessions active, and the computer dropped to 234 MB of free memory at one point.
4. Fix in this order: A12's lots, A09's faults including the A01 one, then a look at A11's moved boulder.
5. After the last edit to any area, run the official `npm run verify`. It must exit 0 and end with `VERIFICATION PASSED`. Areas share terrain, so a pass from before another area's edit does not count.
6. Do a fresh visual sweep of each area against Hanzpo, including low views along the ground, then present it to the user for confirmation.

## Viewing the app

- Start the `client` server from `.claude/launch.json` and open `/?pos=E,N&yaw=R&pitch=R&fp=1&overlay=0`. Angles are in radians.
- Start positions: A09 `432,-256`, A10 `787,-266`, A11 `313,-682`, A12 `732,-671`.
- Every saved file reloads the page, which interrupts captures while other sessions are editing.
- Screenshots can time out while the browser pane is hidden. Show the pane first, and close the Hanzpo tab when it is not in use.

## Scratch files

These are temporary and can be cleared by a reboot. They sit under `C:\Users\asian\AppData\Local\Temp\claude\s\`:

| Area | Folder | Useful contents |
| --- | --- | --- |
| A09 | `176596810182\scratchpad` | `shardsF\` check logs, `A09-after.json` |
| A10 | `566852707373\scratchpad` | `logs\final-verify.txt`, `A10-before-after.jpg`, `A10-before.json` |
| A11 | `073482151959\scratchpad` | `par_a.txt` to `par_d.txt`, `A11-p3.json` |
| A12 | `991386982230\scratchpad` | `part-checkParkBauer.txt`, `w8\` captures |

The sessions are named `/campus-hanzpo-verification A09` to `A12` in the Claude desktop app. Their transcripts hold the detailed face-by-face findings that are not repeated here.
