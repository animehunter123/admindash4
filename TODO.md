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

- for the dns-dhcp-cleaner, can you make a mininavbar kind of like the one in the manage page, theres a lot of sections in this page, and it will make it easier to know what to do. Can you also reorder the page so that the required fields are in red, and as the user types them then the respective steps can be run. Make it easier for sysadmin beginners as you think best, visually and functionally. I want to test by adding a domain admin test and subnet to ping, then fetch dns, fetch dhcp, then start doing steps... if that makes sense?



# Next prompt instructions (archived — delivered as v0.0.27 above; kept verbatim so the ask is on record):

Great work, ok lets work on the next full zip. I learned a lot!

Lets make a v0.0.34-full zip with the full code so I can study. I am learning so much!!!

- the favicon.ico is missing, did we do soemthing wrong? I ran ./scripts/download-assets.sh again just in case, but then after restarting still dont see it. I do see a icon in the navbar but not in the browser tab for the favicon hmm... >> Ok i did more testing, and I see the favicon just fine in firefox, but in brave I dont, i tried another website in brave and it does show a favicon in the tab... maybe our implementation of favicon in the frontend has a bug? See the photo and rethink about it to fix it without breaking anything.

- i enabled the dns and dhcp, entered the info and saved and tested was ok. The spinner is now working very good. Then i started the ping test and it is doing 50 records at a time...

A bar started, and it started the first batch of 50 ip addresses, but then after waiting it failed with this error:

ping fetch failed (step 1 ping batch 2 of 10 (50 IPs)): WinRM command took longer than 15 seconds and was killed

Check the error handling so that for each ping it has a timeout and eventually is able to finish pinging the 400 ip addresses before the final fimeout is reached. Maybe umm... for each ping start a thread and a max timeout of ping for ip address to be 10 seconds or something? im not sure i will let you think it through and see what you can do.

Look over and think carefully how the timeouts are judged for all the steps to make sure every single step will work ok correctly too. I hope we can fix the ping timeout, it is getting better!

Also, i noticed you now added the "Download Excel backup (.xlsx)" before we run step 1! Cool! Lets make it have 2 buttons:
1. Phase 1: Before Starting, Download Excel backup (.xlsx)
2. Phase 2: After running, Download DNS/DHCP Reccomendations (.xlsx)

And lets make these buttons also appear in the floating navbar you made of "On this page:". Make phase 2 not clickable until at least 1 OR ALL of the tests were ran. If the user runs only the step 1 2 4 for example then clicks the phase2 excel it will only show those reccomendations, if he clicks run-all it will show that version. Also add the appropriate animation the navbar and dns-dhcp-cleaner page as well so that it sticks out to definitely run phase1 button, and then when a step is performed to click phase2 excel button (and if they decide to re run one or all of the steps the resulting phase2 excel button would be for that.).... does this make sense? We are almost there.

The phase 2 excel should have nice highlighting and coloring for various things that are reccomended or diff. Make it easy to follow so a admin can just open the dns gui or dhcp gui and go fromm top to bottom and fix the broken data *make sure the row for that has all the information for the record so they can just ctrl f in the excel and in the windowsdns or windowsdhcp gui. Does this make sense? I will let you think about it.

- The manage page also has this checkbox "Use the AD service account from /admin/ad (default)", but the checkbox is on another line, can you clean it up to look nice please. Same for the "Use the AD service account from /admin/ad (default)" field checkbox at the bottom too I think.

- The message below should say take a backup as it is not always on my vmware homelab but also on proxmox or my old physical dell server, for "TAKE A VMWARE SNAPSHOT OF ALL DOMAIN CONTROLLERS FIRST. This edits the directory directly — there is no undo without the snapshot.". Check the whole frontend for references of vmware and adjust appropriately.

- The copypasta >> new note >> should autofocus on the id="cp-new-content", so the user can quickly type a note then press control enter.

- The widgets page should allow pressing "n" so you can open up the New Widget section, and be ready to type.

- The kanban table should have a search filter to find a card containing text, and if you press enter or click the result it navigates to that card. The Widgets page needs something similar, The copypasta navbar needs something similar but just as a magnifying icon or filter icon? Idk I will let you think it thoroughly. Design for each of those carefully and place it in a way that keeps the existing interface clean and understandable for the admins. *the message board already has a searchbuttonfilter if you see and make something similar maybe?*

- The remoteshell page has a "filter by tags", and I want it to autocomplete when you click it and as you type. Check other pages and modals EVERYWHERE for filteriing tags and add autocomplete as you click and type for them, there are a few places. Do this CAREFULLY without breaking the app as it is working VERY NICELY so far. Thank you so much!

- When i logged in as a admin, then opened the link page, i am seeing this sentence then the h1 then this sentence again, fix it so that its just the h1 then the sentence of "Links are not shown in the navbar to visitors right now — only logged-in users see the link. Change it from “Pages & sections” on /admin/tree.
"

- The My Bookmarks seeded data has admindash3 and cp/ in it, please remove these defaults and leave y bookmarks empty by default.

- When I login as "admin", it expands the Administrative bookmarks tree in the navbar opened by default, keep this drawer closed please. Thanks!
