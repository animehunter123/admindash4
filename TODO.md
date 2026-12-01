# My homework instructions (status after v0.0.28):

@@ DONE (v0.0.28) — full DNS/DHCP Cleaner page (`/dns-dhcp-cleaner`, logged-in only): the 11 PowerShell steps as a webpage, steps 1/2/4–10 read-only, step 3 the only writer (dry-run → type-the-scope + backup-checkbox confirm → one-by-one creation → one failover replication at the end), step 11 information-only. Gates: apps row (explicit `default_visibility` arm) + AD switch (`/admin/ad` "Enable DNS/DHCP Cleaner") + own switch (Settings "Enable cleaner") — the 404 names the blocker. Config all from the frontend in `admindash4.json` (`dns_dhcp` section, schema v16→v17, placeholders only: example.local / dc01.example.local / dhcp01.example.local / 10.0.0.0/16). Step 2 is a native WinRM ping sweep, NOT AngryIP. PS1 bugs fixed (step 5 never checked, step 9 missed a single wrong PTR, stub-MAC uniqueness one-scope only, scope guessed as /24, step-3 guard was "empty lists"). Fake-WinRM test executor (`AD4_CLEANER_FAKE_WINRM=1`, test-only) + harness `frontend/tests/dnsdhcp-cleaner.test.mjs` 32/32. Full guide: `notes/DNS-DHCP-CLEANER.md`. Version bumped to 0.0.28 everywhere (VERSION, Cargo.toml, package.json, README title, footers).

@@ LOCK TO TEST (v0.0.28) — the cleaner against his real Windows box (no Windows box in the VM, so only the fake-WinRM harness ran here). **Snapshot first: take a VMware snapshot of every domain controller (and a DHCP export) before step 3 or step 11's re-import.**
- [ ] Settings: fill in your real domain, sites, DNS/DHCP servers, scopes and scan ranges (they ship as placeholders). Keep "Use the AD service account from /admin/ad" on, or set the override.
- [ ] Test connection: click "Test connection" on each DNS and DHCP server — each must answer OK before you run a step.
- [ ] Step 1 (read-only): run it; the dead list should match what you expect — check a known-dead host appears and a known-live host does not.
- [ ] Steps 4–10 (read-only): run each and eyeball the findings against the DNS/DHCP consoles.
- [ ] Step-3 dry-run: run it and check EVERY planned row (IP, hostname, MAC, scope, failover target) before you even think about confirming. Confirm only with a snapshot in place — type the scope, check the backup box, and watch the per-item results.
- [ ] Run history: check the page's Run history (and the server log) after each run.
- [ ] Report back: which step, what you expected, what you got, and the run-history entry.

@@ DONE (v0.0.27) — "cp/" nginx reverse proxy test: still Lock's to test on the lab (see notes/TODO.md §0).
@@ DONE (v0.0.27) — Dockerfile_Build*.sh offline tar now includes Node/npm, not just Rust/cargo: the script copied npm's whole parent dir (broken for non-Debian layouts); it now copies npm's own package dir to lib/node_modules/npm, copies only Debian-style sibling packages named in npm's package.json, and smoke-tests the staged node/npm before tarring. Verified by simulation (stage → tar → fresh home → fresh shell gives cargo, rustc, node, npm). Full Docker build still untested here (no Docker in the VM).
@@ DONE (v0.0.27) — future webapps as pages: see notes/WEBAPP-AS-A-PAGE.md (five places) + notes/templates/webapp-as-a-page/ + the dns-dhcp-cleaner example page (live at /dns-dhcp-cleaner, logged-in only).
@@ DONE (v0.0.27) — renamed "rustenviron" to "rustnpmenviron" in the Dockerfile_Build script (every reference: script, README, notes).


- if the buttonboard is enabled for the full screen, i want it to default to "Open Full board", instead of having to click a icon to show it. Make sure the order of the buttons matches the same order shown in the navbar so it is easier to associate what to click. I dont want to click a button then navigate to the buttonboard page, but rather the behaviour of the buttonboard page to be when it is on the home screen. >> This is still not working, when i added it to my checkbox in manage to be on the front page of logged in or of, it still shows the full board, not sure if i want this functionlity ATM.


# Next prompt instructions (archived — delivered as v0.0.27 above; kept verbatim so the ask is on record):

Great work, ok lets work on the next full zip. I learned a lot!

Lets make a v0.0.37-full zip with the full code so I can study. I am learning so much!!!










