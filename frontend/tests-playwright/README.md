

# Playwright suite — admindash4

Browser tests for the three viewer roles (admin / editor / public),
alongside the cargo tests and the node harnesses in `frontend/tests/`.
The node harnesses stay: they cover jsdom-level and timing-sensitive
cases (paste focus, SSE, drag edge cases) that Playwright does not
replace. This suite covers the user-visible flows end to end in a
real Chromium.

## How to run

```sh
cd frontend
npm run build            # rebuild dist first if you changed frontend/src
npm run test:playwright  # headless, self-contained (default)
```

Other ways:

```sh
npm run test:playwright:headed        # headed (needs a display; uses the full Chrome below)
npx playwright test specs/admin/board.spec.ts   # one file
npx playwright test --grep "login modal"        # one area
npx playwright test --project=public            # one role
npx playwright test --reporter=html             # HTML report
```

## How it works

- **Self-contained server.** The suite starts its own server per run
  (`tests-playwright/start-server.mjs`, wired as the config's
  `webServer`): a renamed copy of
  `backend/target/debug/admindash4` on a random port, with a fresh
  temp `DATA_DIR` seeded from `backend/seed/admindash4.json`, and
  `AD4_CLEANER_FAKE_WINRM=1` so the cleaner steps run without a real
  DC/DHCP server. It is killed afterwards. Run `cargo build` first
  if you changed backend code — the start script warns when the
  binary is older than `backend/src` (it never rebuilds, so it
  cannot collide with another build). The port is fixed at 10099:
  Playwright evaluates the config twice per run and a random port
  diverges between the two evaluations (measured: server on 10780,
  tests on 10535). The start script probes the port first and kills
  an orphaned suite server on it, or fails loudly if anything else
  holds it — a stale server must never silently serve the wrong
  data. Set `AD4_TEST_PORT` to run two suites at once.
- **Roles.** `global.setup.ts` logs in as admin/admin and
  editor/editor through the real POST /login and saves storage
  states to `tests-playwright/.auth/` (gitignored, regenerated per
  run). The config has three projects — `admin`, `editor`,
  `public` — each running the specs under `specs/<role>/`. A test
  that needs a different role than its project uses the
  `adminRequest` / `editorRequest` / `anonRequest` fixtures in
  `fixtures.ts`.
- **One worker.** Every test shares one server and one data dir,
  and several tests toggle GLOBAL switches (cleaner master / AD /
  own switches, apps visibility). Parallel workers would race
  those toggles, so `workers: 1`. Tests that mutate global state
  restore it in `afterEach`/`afterAll` (seed defaults: master OFF,
  cleaner apps row on for logged-in only, AD switch on, own
  switch on).
- **Browser binary.** `npx playwright install chromium` cannot
  reach the Playwright CDN from this VM (npm works, the browser
  download fails), so the config reuses the real Chrome from the
  puppeteer cache
  (`~/.cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome`,
  the same binary the node harnesses launch), falling back to the
  cached Playwright headless shell
  (`~/.cache/ms-playwright/chromium_headless_shell-1255/...` —
  headless only). On a machine where `npx playwright install` ran,
  delete the `executablePath` line and the default browser is used.
  Headed mode needs the full Chrome (the headless shell cannot do
  headed).

## Pointing at an existing server

```sh
AD4_BASE_URL=http://127.0.0.1:9999 npm run test:playwright
```

The webServer is skipped and the suite uses that server. Only do
this against a SCRATCH server: the tests create posts, nodes,
shortcuts and toggle global switches.

## Known pending work (tripwires)

Some tests assert behavior whose implementation has not landed
yet. They are marked `test.fail(true, "...")`: Playwright RUNS
them, expects them to fail, and reports an **unexpected pass**
the day the dependency lands — that is the signal to remove the
`test.fail` line. They are not skipped, and they are not green
by accident:

- **New-tab back-nav text selection** (app bug, v0.0.27 §4 gap):
  the same-tab return selects the query text, but the new-tab
  return restores it with the cursor at the end instead —
  `specs/public/search.spec.ts` ("back-nav (new-tab result):
  query text fully selected"). The listbox + selection restore
  are asserted live in the sibling test.

(The W6 cleaner JS and the W1 rail-login toggle have both landed
since the suite was first written — the UI click-throughs in
`specs/admin/cleaner-flow.spec.ts` and the collapsed-rail login
toggle in `specs/public/nav-modes.spec.ts` are live now, not
tripwires. Same for W1's `handleDeniedRedirect` — the hidden-app
toast + modal tests are live.)

`specs/admin/buttonboard-stale-state.spec.ts` was `test.skip`ped
until the W5 fix landed; it is enabled now (the two tests pass —
the sketch's pencil selector was corrected to
`#bb-modal-body .bb-modal-row button[title='Edit']`, matching the
node harness).

## Rules the suite learned the hard way

- **Never log out on the shared page.** Logging out deletes the
  session token server-side, and every admin test reuses the one
  token from the storage state — one logout killed the admin
  session for the whole project (Manage + top-mode menu tests
  failed after it). A test that must log out runs in its own
  context with its own session (see `login-menu.spec.ts`).
- **The board and CopyPasta lists are shared by the whole run.**
  Assert presence ("Welcome!" is there), never an exact count.
  CopyPasta cards match by `data-cp-title`, not visible text —
  the visible name is truncated to 25 chars (see `cpCard` in
  `fixtures.ts`).
- **Manage forms round-trip whole.** `parseManageForm` re-POSTs
  the full live form; a present-but-empty value is real (the
  navbar-position radio's `""` = "same as visitors") and must
  never be defaulted to `"1"`. Cleaner restores turn the master
  switch ON first — the config API and `/admin/ad` are gated on
  it and answer 404 while it is off.
- **Board drags need slow steps.** 20 × 100ms (the node harness
  parameters); at 50ms the drop never registers. And a drop ASKS
  FIRST (v0.0.24 confirm modal) — the test must click
  #confirm-ok, or the order never changes. The drop point is the
  target row's top +5px ("before") or bottom −5px ("after"), not
  the target grip's center.
- **Admin-project pages are logged in.** An "anonymous" assertion
  in an admin spec needs a fresh context with
  `storageState: undefined` — a bare `browser.newContext()`
  INHERITS the project's storage state (measured: user-menu=1).
  The ButtonBoard anon test once "saw" 17 edit pencils and a
  plaintext secret that were the admin's, not a leak.
- **The denied redirect strips its own query.**
  `handleDeniedRedirect` calls `history.replaceState` FIRST, so
  after `goto("/remoteshell")` the URL is the bare `/` — assert
  the toast + modal, not the `?denied=…` query (the 303 +
  Location are asserted in the sibling API test).

## The ¥ key

Playwright cannot press ¥ through the real keyboard path in this
VM (the Linux Chrome layout is US — `keyboard.press("¥")` and
`keyboard.press("IntlYen")` both throw "Unknown key"). The ¥ tests
in `specs/public/yen-login.spec.ts` therefore dispatch the DOM
keydown a Japanese Mac produces (`{key: "¥", code: "IntlYen"}`)
on the element a real keypress would target
(`document.activeElement`). The app only reads `e.key`, so this
is the meaningful level. A physical Japanese-Mac keyboard check
is still untested — see the suite report for the full list.

## Layout

```
frontend/playwright.config.ts     projects (admin/editor/public), webServer, browser binary
frontend/tests-playwright/
  README.md                       this file
  start-server.mjs                webServer command: copy binary, spawn server, clean up
  global.setup.ts                 logs in admin+editor, writes .auth/*.json
  fixtures.ts                     role API fixtures + seed/toggle/cleaner helpers
  specs/public/                   anonymous: login modal, ¥, search, nav, board, copypasta, redirects, cleaner gates
  specs/admin/                    admin: board, buttonboard (+W5 placeholder), copypasta, manage, cleaner flow+gates, hidden-app, login menu
  specs/editor/                   editor role
```




