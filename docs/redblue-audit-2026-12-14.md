# Red/blue team audit, 14 December 2026

Drafter's third adversarial audit. Five red-team attackers each took one part of Drafter and tried to break it. Each had read the [red/blue audit of 23 November](redblue-audit-2026-11-23.md), so each looked for what it had missed and checked that its fixes still hold. Each had to prove a weakness by running it where it could, and say plainly where it could not. A blue team then:

- checked each finding against the code;
- fixed what was real, with a test that fails without the fix wherever the fix is in code a test can reach;
- changed the repository's settings where the maintainer asked for that, and left the rest for the maintainer.

**Date:** 2026-12-14
**Red team:** five AI agents (Claude), working read-only on the code but for throwaway proof-of-concept tests they deleted. No pushes and no publishing. Requests only to a local copy of the built site, plain reads of drafter.dev's public files, read-only queries of this repository's public settings, and the registry's advisory list.
**Blue team:** an AI agent (Claude), who checked and fixed.
**Code audited:** `feat/paper-shades` at `cf8a9484`: everything since the last audit's `433eb449` (126 commits: v0.28.0, Threads, Color by and pacing, Definitions) and the work then waiting for `staging` (the Electric typewriter sound, more whites for the page, paper for a Markdown preview, two new tour steps, a sitemap).
**Overall result:** **PASS WITH FINDINGS.**

- **No attack ran code from a script, a file, an export, or the downloaded dictionary**, made file content into markup, got past the security policy, or reached the network from a page.
- **In five recorded writing sessions (more than 1,500 requests) nothing left the origin**, and no request carried the script, a file's name, a thread's name, or a word looked up.
- **One finding changed a script wrongly:** removing or renaming a thread could run two scenes into one (B2).
- **One finding was a privacy statement that the code did not keep:** Drafter for Claude handed over a scene's threads without being asked (E1). Threads have not been published to npm, so no installed copy did this.
- **What else broke was denial of service:** small hostile files that froze the Lanes, the Outline, the Markdown preview, or a lookup.
- **The two highest findings were repository settings**, one of them open since 3 November. Both are closed.

## The five areas

| Area | Attacker's brief | Findings |
|---|---|---|
| **A** This audit's own new work | The Electric sound and its recordings, the page whites and Preview paper, the settings store, the status bar's button, the tour, the sitemap and dates, the licences | 2 (2 low) |
| **B** The web app and its formats | Threads, Color by, Pacing, the Story Atlas, through hostile files and every export; the 23 November fixes | 11 (4 medium, 6 low, 1 info) |
| **C** Definitions and the desktop app | The dictionary download, its storage and parsing, the word looked up; the bridge, the menu, the earlier desktop fixes | 4 (3 low, 1 info) |
| **D** The supply chain and release | Workflows, the lockfile, the micromark patch, vendored sounds and dictionary, repository settings | 7 (2 high, 1 low, 4 info) |
| **E** Privacy | Every network path, a recorded session, what exports and Drafter for Claude carry, the claims | 4 (1 medium, 1 low, 2 info) |

## Findings and mitigations

"Fixed" means changed in the code or the documents with this audit. A fix in code has a test that fails without it, and each was run both ways. A fix in a workflow, the workspace file, or a help page has none, and is marked so. Severity is the red team's.

### High and medium

| ID | Finding | What an attacker gained | Outcome |
|---|---|---|---|
| D1 (high, conditional) | A third-party code-review app was installed on the repository, registered with write access to code, workflows, and Actions | Through that vendor: a push to `main` or a release tag | **Fixed by the maintainer**, who uninstalled it the same day |
| D2 (high, conditional; open since 3 November as S2) | No rule required a pull request or passing checks on `main`; a `v*` tag could be moved or deleted; a published release's files could be swapped; the publish job needed no approval | With one stolen credential: a release to every desktop user | **Fixed in settings**, at the maintainer's request: a ruleset on `main` (pull request, the `checks`, `e2e`, and `docker` checks, merge commits only, no force push or deletion, no bypass), a ruleset on `v*` tags (no update or deletion), immutable releases, a `release` environment that needs the maintainer's approval and runs only for a `v*` tag (named by the publish job; no test), and actions required to be pinned to a commit. What is left is in [Left for the maintainer](#left-for-the-maintainer) |
| B1 | The Lanes named every thread of a scene in each of that scene's blocks, and a file may hold more threads in one note than Drafter writes | A 23 KB file with 4,000 labels in one note: 1.1 GB of memory and a four-second freeze on showing the Lanes; 47 KB stopped the page | **Fixed.** A scene's notes are read for 48 threads at most, and a block's name says twelve and counts the rest |
| B2 | Removing or renaming a thread was worked out on the scene's text alone, so its checks could not see the next scene. A Thread note on a scene's last line, right above the next heading, went with the blank line above it | The next heading became action and two scenes became one, and the app said it was done | **Fixed.** The edit is checked against the text that follows the scene, and a last check refuses any change after which the scene is not in the threads asked for or a heading has come or gone |
| B3 | The 23 November check that refuses quadratic Markdown read each link's destination to the end of its line | A one-line Markdown document of `[a](` repeated, 256 KB: 30 seconds in the check itself, in the Preview, every Markdown export, and the command line | **Fixed.** A destination is followed 1,000 characters, as a title is. The four shapes are in the scaling tests (unfixed, three of them ran 70 to 225 seconds) |
| B4 | Every Outline row made a new list and a new map for its thread chips on each pause in typing, and the list of threads was replaced whether or not it had changed | A 214 KB script of 8,000 short scenes with the Outline open: 10 to 14 seconds after each key | **Fixed:** one empty list for every row with no thread, the threads keyed once, the list kept when nothing about it changed, and no chips component on a row with no thread. Timed again in Chromium with the Outline shown and one key typed: 8,000 scenes with no threads, 0.14 seconds (it was 9.4 to 10.1); 8,000 with a thread each, 0.21 (it was 14.0). The unit test checks the shared list, not the timing |
| E1 (and B7, the same) | Drafter for Claude returned each scene's thread labels, and the name kept for a thread in Drafter's block at the end of the script, without being asked. The privacy page and the package's README say notes come only when asked for and that block is never handed over | The text of every `[[Thread: …]]` note and each thread's name, to the AI app the writer connected | **Fixed.** A scene's threads come only with `include: ["notes"]`, as every other note does. The help pages and the README say so, and say that a thread's name is the one thing read from that block |

### Low

| ID | Finding | Outcome |
|---|---|---|
| A1 | A settings row whose key is a one-item list (`['pageColor']`) passed as a setting, was held only to "true or false", and sorted after the real row, so it overrode any setting on every load whatever Settings saved. Needs something that can already write the site's storage | **Fixed.** A key is a string |
| A2 | With Typewriter sounds on, every script opened made its own sound makers and so its own audio context, none ever closed: 30 opened, 30 running | **Fixed.** One pair for the app |
| B5 | Rewriting a scene's threads took each Thread note out in a pass of its own: 4,000 notes in one scene, 17 seconds; 8,000, 81 | **Fixed.** A scene with more than 64 Thread notes is refused at once |
| B6 | A Thread note over two lines at the head of a paragraph, or a heading with a stray `[[`, lost the scene's threads on a rename, and the app said it was done | **Fixed**, by B2's last check: done as asked, or not at all |
| B8 | Color by Thread looked each thread up with a search of the whole list: 0.9 seconds at 16,000 scenes | **Fixed.** Looked up by key; the bands are cut to the few drawn before they are made (no test of its own) |
| B9 | A novel's thread rename costs the square of its passages: 9 seconds at 8,000 | **Deferred**, as it already was |
| B10 | The act finder and the Pacing bars spread a list into `Math.min` and `Math.max`: 130,000 act headings overflowed the call stack, and Drafter for Claude answered that it couldn't read the file | **Fixed.** A loop (the act finder has a test; the bars have none of their own) |
| C1 | Trimming what isn't a letter from "a", 120,000 figures, "a" took the square of its length: three seconds on Shift+F7, and in the desktop app on any right-click over it | **Fixed.** Text over 200 characters is refused before any pattern reads it. Unfixed, the test ran 150 seconds |
| C2 | `w1913` 0.2.0 reads "constructor" (a real headword) off JavaScript's own object and throws, and the pane then told the writer to remove and download a dictionary that was fine | **Fixed in Drafter:** that word's failure says so, and the next lookup works. The cause is in `w1913` (in DEFERRED) |
| C3 | The 23 November rule that a module may not be named "Drafter" listed the unseen characters it refused, and missed eight (tag characters, the Mongolian vowel separator, and others) | **Fixed.** Every format character, private-use and unassigned code point, and the blank Braille pattern |
| D3 | 62 advisories in build-time tools, one critical (`cross-spawn`); none ships to a writer | **Partly fixed** (no test): `cross-spawn`, `terser`, `node-forge`, `tar`'s 7.x line, and `minimatch` 11 held at patched versions. 29 remain, none critical, all needing a major version of `tar`, `glob`, or `minimatch` that the tools bringing them in don't yet ask for (in DEFERRED) |
| E2 | The Threads help said threads don't appear in exports; with Include notes on, Markdown and Final Draft exports carry them as notes | **Fixed** (a help page; no test) |

### Informational

| ID | Finding | Outcome |
|---|---|---|
| B11 | The Markdown budgets still admit shapes that take one to three seconds at their largest | Recorded: bounded as designed |
| C4 | Four dictionary phrase links have anchors over the 64 characters the desktop app trusts, so it asks before opening them | Left: it fails closed |
| D4 | The desktop workflow has failed on `main` twice running, in the shell's end-to-end tests | **Open**, to be looked into next; it blocks a release, not the site |
| D5 | The site's HSTS header has no `includeSubDomains` | Left: every `.dev` address is HTTPS-only in browsers' own lists |
| D6 | `w1913` is exempt from the week's wait before a new release is installed | Left: the maintainer's choice of 27 November; it is pinned exactly |
| D7 | The sound recordings' checksums pin the WAV files as clackety's sound pack holds them; kbsim itself holds MP3s | Recorded; the README beside them says where they came from |
| E3 | Two help pages said the desktop app makes no request with updates off, and left out the dictionary download | **Fixed** (help pages) |
| E4 | The privacy page's list of what is in localStorage left out the storage notice's flag | **Fixed** (a help page) |

## Attacks that failed, and the defence that held

- **The dictionary download.** One flipped byte, a truncated file, an HTML body, and a 40 MB body were each refused by the size cap and the SHA-256, with nothing stored; a stored row overwritten was read as missing. No dictionary text can become markup, and across eleven lookups no word left the device.
- **File content as markup or style.** A thread's color is one of nine words, never a value; eleven hostile strings through the Story Atlas's lists, table, and pictures came out escaped; names that try to close the settings block or a note are written safely.
- **Settings.** Hostile strings, objects, numbers, and `__proto__` as stored values: all refused by each setting's own list (A1's list-shaped key was the one way through).
- **The recordings.** All twelve files and the licence match their checksums and the pack they came from; the module the app loads is byte for byte what its generator writes; nothing is fetched from anywhere else.
- **The micromark patch.** Its hash is the lockfile's, and patched against unpatched on 82,504 inputs gave no difference.
- **The supply chain.** `vite` is 8.3.8 everywhere (patched for GHSA-p4f5-76q4-ffq7); every action is pinned to a commit that still matches its tag; no secret, write token, or cache reaches a fork's pull request; the 23 November cache fix was seen working in the v0.28.0 release run.
- **Privacy.** Notes never print, Thread notes included; an image address in a Markdown document was never requested; Remove from this browser left no row; the analytics filter still drops everything but a page view; every outside link sends no referrer.
- **The 23 November fixes.** The cast counting, the Markdown budgets (but for B3), the trusted addresses, the drop grant, and the hooks all held.

## Left for the maintainer

1. **A day-to-day GitHub token without admin or `workflow` scope.** The rulesets bind a stolen token only as long as it cannot delete them.
2. **Netlify's environment** (from 23 November): confirm the report function's keys are secret and limited to production. The red team could not see these settings.
3. **npm** (from 23 November): deprecate `drafter-mcp@0.0.0-stage`; consider provenance.
4. **`w1913`:** look "constructor" up there (C2), and whether 0.3.0 already does.

## Changed with this audit

The fixes are on `feat/paper-shades`. Tests added: 15, with cases added to five more, in the web app, the desktop app, and three packages. Each fix in code but two (B8, and the Pacing bars' half of B10) has one that fails without it.

Run on the branch with the fixes: Biome; the packages', the web app's, and the desktop app's type checks; every unit test; a build of the site; the whole browser suite in Chromium, and the files for the parts the fixes touch in Firefox, WebKit, and two phones. The numbers are in the changelog.

Not run with this audit:

- the desktop app itself, so C1's right-click, C3's dialogs, and the 23 November D2 and D5 are still read from code;
- a browser on B3, B5, B8, B9, and B10 (B4 was timed in one, before and after), which were timed in Node on the functions the page calls;
- a release from a tag, so the `release` environment's approval has never been asked for;
- Firefox and WebKit on the privacy sessions, which were Chromium's.

## Compared with the earlier audits

The figures for the earlier audits are their own records' ([3 November](redblue-audit-2026-11-03.md), [23 November](redblue-audit-2026-11-23.md)).

| | 3 November | 23 November | 14 December |
|---|---|---|---|
| Attackers, one area each | 4 | 5 | 5 |
| Ran code from a file, or reached the network from a page | No | No | No |
| Findings in all | not totalled | 64 | 28 |
| High | 2 | 2 | 2 (both repository settings, both closed) |
| Medium | 5 | 13 | 5 |
| Left open for the maintainer | Repository settings (S2) | Repository settings (S2) | A token's scope |
