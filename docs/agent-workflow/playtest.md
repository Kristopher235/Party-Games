# Party Games playtest

Use the local app and actual TV/phone URLs. A good review artifact shows the same game, theme, phase, viewport, and browser for before and after; real play beats a static mockup. Keep review comparisons on the owner's separate private clickable site. A text page can track releases and backlog, not replace visual review.

## Setup and run

In an isolated checkout, run from the repo root (PowerShell or a POSIX shell):

```text
npm ci
npm --prefix tools/playtest ci --ignore-scripts
npm --prefix tools/playtest run browser:install
npm --prefix tools/playtest test -- --game codenames --tv-width 1280
npm --prefix tools/playtest test -- --game codenames --tv-width 1920
```

The optional browser harness is a separate package pinned to Microsoft Playwright. The root app's dependencies and startup are unchanged. On Linux, use an environment with Chromium's system dependencies already installed or the corresponding tested Playwright container. The command starts an ephemeral app and opens a loopback URL, uses distinct browser contexts for TV and every phone, opens the real home and player join flows, starts a game, verifies the same seat token after reload without logging it, and saves screenshot evidence in the printed temporary output folder. The same command is safe to use on a baseline and a candidate: each starts its own app. Nothing accesses production. If the official browser download is blocked, `PARTY_PLAYTEST_CHROMIUM` can point to a vetted installed Chromium executable; use the same executable for both candidate and baseline and label the fallback in evidence.

The default is Codenames at 1280×720. Use `--game <registered-id>` for supported starting paths, `--tv-width 1920` and `--out <path>` to set output. Phone contexts alternate 320×568 and 390×844; they emulate touch but are not physical Safari. If a game requires a specific setup or action after Start, extend the focused scenario or test that step interactively; this runner is not a universal full-game replayer.

## Acceptance evidence

1. Record base SHA, exact requested behavior, theme, role, phase, sizes, and how to reproduce. Use the requested actual before/after view. For a visual choice, use matched captures and do not change unrelated defaults. For a code defect, exercise the failing interaction rather than comparing only appearances.
2. Run `npm test` and `node test/<game>.js` or the relevant shared suite. Use `npm run test:complete` before a broad release. A browser run doesn't replace socket role/privacy tests or the complete gate.
3. Play the changed turn or phase, inspect 1280/1920 TV and 320/390 phone surfaces when relevant. Main actions should be reachable. Verify small labels, wrapping, TV-distance legibility, private roles/tiles not exposed, keyboard/remote navigation or sound cues only as applicable. Include an unauthorized viewer in tests of private information.
4. For matched visuals, hold fixtures, browser/font environment, device scale, phase and timer state constant; mask ephemeral codes when comparing pixels. Never expose a private key or a real room code in the public review. Mark real iPhone Safari, physical remote, camera QR and audio listening separately, not inferred from automation.
5. Handoff: one release owner, exact commit/diff, commands/results, staged or live, user-facing review URL, and only remaining decisions or device checks. If approved for release, verify current remote base, rooms, deployed SHA and real health independently.


## UI quality check

- Give the scene one clear focal point and one primary action in the active player role. Remove ornamental microcopy, gradients, nested cards, and filler unless they clarify state or sustain the approved themed treatment.
- Preserve the approved palette and existing looks. Distinguish options by silhouette, spacing, tone or labels as needed; color alone should never carry rules or status.
- Test the longest real content, not only glossary examples. Letter descenders and labels fit their circles and counters at target dimensions, with no clipped glyphs or card edges. For board games compare the side labels and icons against the real 3D board in the corresponding scene.
- If installed, use Anthropic Frontend Design for exploration or Microsoft Playwright CLI for interactive diagnosis. Keep them opt-in to the task; don't auto-enable new hooks, install another browser stack, or override the approved direction.

## Looks contract

The in-game Styles are Clean and Themed. Clean offers only Light and Dark;
Themed keeps authored editions, aesthetic game themes and card-table looks.
Changing appearance never changes game rules, selected board or the stored
Themed selection. Old Party links may still be accepted at the room boundary;
they never create a third Style. The home palette is a separate preference.

Use the approved Codenames dark stage as the visual reference: slate surfaces,
strong separation for team colors and restrained glow on selected colored or
light elements, never on dark text. Compare at the phone's actual scale as well
as TV distance. Keep existing light defaults and authored themes unless the
owner explicitly selects a replacement. Use Playwright or Playwright CLI for
the shared picker and attached TV/phone state; exercise the real /test.html
launcher as well as the regular entry point, including migrating old saved
preferences. Use the installed frontend-design skill when designing new
variants rather than mistaking a shared palette for a finished themed design.

## Close the feedback loop

Before handing work to parallel lanes, the release owner records each decision and defect from the source feedback, including removals. Keep the one checklist through integration: a delegated or privately reviewed change is not live. For a removed look, verify it is absent from the server's public game settings and from the actual host picker, and test an old saved setting falling back to a supported look. Record the exact combined commit, the observed player path, and its deployed state. Only close a live issue after verifying it against the live build.

For a color, contrast, or theme issue spanning devices, check the matching
TV and joined phone in the lobby **and** in the reported gameplay phase.
Inspect interactive controls, not just the panel behind them. Run the same
transition through Test Mode if that is how the issue was reported. Check
the old saved preference when a look is renamed or removed. Record which
device sizes, themes, and phases were actually exercised; list anything
left unchanged or out of scope instead of treating it as shipped.
