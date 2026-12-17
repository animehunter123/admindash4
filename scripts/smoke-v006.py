

#!/usr/bin/env python3
"""admindash4 v0.0.6 smoke test — run against a temp data dir on PORT 9999.
Covers every v0.0.6 item that is checkable over HTTP (see notes/TODO.md).
Usage: python3 scripts/smoke-v006.py   (from the project root)
Exits non-zero on any failure. The server is started and killed here.
"""
import hashlib, json, re, shutil, subprocess, sys, tempfile, threading, time, urllib.request, urllib.parse, http.cookiejar, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 9999
BASE = f"http://127.0.0.1:{PORT}"
BIN = os.path.join(ROOT, "backend/target/debug/admindash4")
DATA = tempfile.mkdtemp(prefix="ad4-smoke-v006-")
shutil.copy(os.path.join(ROOT, "backend/seed/admindash4.json"), os.path.join(DATA, "admindash4.json"))

failures = []
def check(name, cond, extra=""):
    print(f"{'PASS' if cond else 'FAIL'}  {name}" + (f" — {extra}" if extra else ""))
    if not cond:
        failures.append(name)

cj = http.cookiejar.CookieJar()
class NoRedirect(urllib.request.HTTPRedirectHandler):
    # Do not follow redirects: the smoke test asserts the 303 and its
    # Location (urllib would otherwise follow them and report 200).
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None
opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPCookieProcessor(cj))
def req(method, path, data=None, headers=None, raw=False):
    url = BASE + path
    body = None
    hdrs = dict(headers or {})
    if data is not None:
        if raw:
            body = data if isinstance(data, bytes) else data.encode()
        elif isinstance(data, dict):
            body = urllib.parse.urlencode(data).encode()
            hdrs.setdefault("Content-Type", "application/x-www-form-urlencoded")
        else:
            body = data.encode()
            hdrs.setdefault("Content-Type", "application/json")
    r = urllib.request.Request(url, data=body, method=method, headers=hdrs)
    try:
        with opener.open(r, timeout=10) as resp:
            return resp.status, dict(resp.headers), resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read().decode("utf-8", "replace")

def data_file():
    with open(os.path.join(DATA, "admindash4.json")) as f:
        return json.load(f)

def sha():
    h = hashlib.sha256()
    h.update(open(os.path.join(DATA, "admindash4.json"), "rb").read())
    return h.hexdigest()

def active_links(html):
    """Distinct hrefs carrying aria-current="page". Both navigations
    are in the DOM (top bar + sidebar, one hidden by CSS), so each
    active href appears twice — once per nav — and the distinct set
    is what identifies the page."""
    found = re.findall(r'<a[^>]*href="([^"]+)"[^>]*aria-current="page"|<a[^>]*aria-current="page"[^>]*href="([^"]+)"', html)
    return sorted({a or b for a, b in found})

def active_count(html, href):
    return len(re.findall(r'aria-current="page"', html))

def start_server():
    env = dict(os.environ, PORT=str(PORT), DATA_DIR=DATA, STATIC_DIR=os.path.join(ROOT, "frontend/dist"), DEV="1")
    p = subprocess.Popen([BIN], cwd=os.path.join(ROOT, "backend"), env=env,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try:
            s, _, _ = req("GET", "/healthz")
            if s == 200:
                return p
        except Exception:
            pass
        time.sleep(0.2)
    raise RuntimeError("server did not come up")

def stop_server(p):
    p.terminate()
    try:
        p.wait(timeout=5)
    except subprocess.TimeoutExpired:
        p.kill()

# ---------------------------------------------------------------- top mode
srv = start_server()
try:
    s, _, home = req("GET", "/")
    check("GET / 200", s == 200, f"status={s}")
    check("home placeholder is Search…", 'placeholder="Search…"' in home)
    check("topbar search served collapsed", "search-collapsed" in home and "search-expandable" in home)
    check("no search flash: pill hidden before JS (html.js collapse rule in built CSS)",
          "html.js" in open(os.path.join(ROOT, "frontend/dist/app.css")).read() and "search-collapsed" in open(os.path.join(ROOT, "frontend/dist/app.css")).read())
    hrefs = active_links(home)
    check("home: one active href, the brand (/), in both navs",
          hrefs == ["/"] and home.count('aria-current="page"') == 2, f"active={hrefs}")
    check("home page size", True, f"{len(home.encode())} bytes")

    for path, want in [("/board", "/board"), ("/kanban", "/kanban"), ("/copypasta", "/copypasta")]:
        s, _, html = req("GET", path)
        hrefs = active_links(html)
        check(f"GET {path} 200 + active link {want} (both navs)", s == 200 and hrefs == [want] and html.count('aria-current="page"') == 2, f"status={s} active={hrefs}")
    # /widgets and /links are homepage-only by default (no navbar
    # visibility), so they have no nav link at all — nothing can be
    # active, and that is the correct state, not a missing highlight.
    for path in ["/widgets", "/links"]:
        s, _, html = req("GET", path)
        check(f"GET {path} 200 + no nav link (homepage-only app)", s == 200 and active_links(html) == [], f"status={s} active={active_links(html)}")
    s, _, html = req("GET", "/help")
    check("GET /help 200 + no nav link active", s == 200 and active_links(html) == [], f"status={s} active={active_links(html)}")
    s, _, html = req("GET", "/login")
    check("GET /login 200 + no nav link active", s == 200 and active_links(html) == [], f"status={s} active={active_links(html)}")
    s, _, _ = req("GET", "/remoteshell")
    check("anon /remoteshell 404 (hidden by default)", s == 404, f"status={s}")

    # ---- login as admin
    s, _, _ = req("POST", "/login", {"username": "admin", "password": "admin"})
    check("login admin/admin 303", s in (303, 302), f"status={s}")
    s, _, who = req("GET", "/auth/whoami")
    check("whoami logged in as admin", '"logged_in":true' in who and '"admin"' in who, who[:120])

    s, _, html = req("GET", "/remoteshell")
    hrefs = active_links(html)
    check("logged-in /remoteshell 200 + active link", s == 200 and hrefs == ["/remoteshell"] and html.count('aria-current="page"') == 2, f"status={s} active={hrefs}")

    # ---- CopyPasta: live badge, star gold, SSE
    s, _, cp = req("GET", "/copypasta")
    check("GET /copypasta 200 + live badge", s == 200 and 'id="cp-live-badge"' in cp, f"status={s}")
    pages_css = open(os.path.join(ROOT, "frontend/dist/pages.css")).read()
    check("star gold rules in built CSS (#d6a72c light / #c7a34b dark)",
          "#d6a72c" in pages_css and "#c7a34b" in pages_css)
    check("filter All button: merged class attr once, no duplicate",
          cp.count('class="cp-filter-option active"') == 1 and 'class="active"' not in cp,
          f"merged={cp.count(chr(34) + 'cp-filter-option active' + chr(34))} standalone={'class=chr(34)active' in cp}")
    check("new-card Text tab: merged class attr once, no duplicate",
          cp.count('class="cp-tab active"') == 1 and 'class="active"' not in cp)

    # SSE: open the stream in a thread, create a note, expect a created event.
    events = []
    def read_stream():
        try:
            r = urllib.request.Request(BASE + "/api/copypasta/events", headers={"Accept": "text/event-stream"})
            with opener.open(r, timeout=8) as resp:
                events.append(("ctype", resp.headers.get("Content-Type", "")))
                for line in resp:
                    txt = line.decode("utf-8", "replace").strip()
                    if txt.startswith("data:"):
                        events.append(("data", txt[5:].strip()))
                        if len([e for e in events if e[0] == "data"]) >= 1:
                            return
        except Exception as e:
            events.append(("err", str(e)))
    t = threading.Thread(target=read_stream, daemon=True)
    t.start()
    time.sleep(0.5)
    s, _, _ = req("POST", "/copypasta/notes", {"title": "SSE smoke note", "content": "hello sse", "language": "text", "expires_hours": "0"})
    check("create note for SSE 303", s in (303, 302), f"status={s}")
    t.join(timeout=8)
    ctype = [v for k, v in events if k == "ctype"]
    datas = [v for k, v in events if k == "data"]
    check("SSE content-type is text/event-stream", ctype and "text/event-stream" in ctype[0], str(ctype))
    check("SSE streams a created event after the create", any('"type":"created"' in d or '"type": "created"' in d for d in datas), str(datas[:1]))
    check("SSE event names the note", any("SSE smoke note" in d for d in datas), str(datas[:1]))

    # star toggle: favourite the note via POST, re-fetch, check classes
    d = data_file()
    note = [n for n in d["copypasta"]["items"] if n.get("title") == "SSE smoke note"]
    check("SSE note is in the file", len(note) == 1)
    nid = note[0]["id"]
    s, _, _ = req("POST", f"/copypasta/{nid}/favorite")
    check("POST favorite 303", s in (303, 302), f"status={s}")
    s, _, cp2 = req("GET", "/copypasta")
    check("favourited card carries favorite-card + is-favorite star",
          "favorite-card" in cp2 and "cp-card-btn is-favorite" in cp2)
    check("FAVORITE foot line present", "FAVORITE" in cp2 and "Protected from automatic 14-day cleanup" in cp2)

    # ---- Manage: single Theme section, search icon, floating bar
    s, _, mg = req("GET", "/admin/tree")
    check("GET /admin/tree 200", s == 200, f"status={s}")
    check("single Theme section (one <h2>Theme</h2>)",
          mg.count("<h2>Theme</h2>") == 1, f"count={mg.count('<h2>Theme</h2>')}")
    check("Theme section names the site-wide default for new visitors",
          "default theme for new visitors" in mg)
    check("single theme form (#theme-form once)", mg.count('id="theme-form"') == 1, f"count={mg.count('id=\"theme-form\"')}")
    check("Theme section explains the combined control",
          "Allow a saved theme" in mg and "applies to this browser" in mg)
    check("Manage search is an icon in the subnav (#manage-search-toggle)",
          'id="manage-search-toggle"' in mg and 'id="manage-search-wrap"' in mg)
    check("floating Save/Revert bar present (#manage-floating-bar)",
          'id="manage-floating-bar"' in mg and 'id="manage-floating-save"' in mg and 'id="manage-floating-revert"' in mg)
    hrefs = active_links(mg)
    check("Manage page highlights Manage (both navs)", hrefs == ["/admin/tree"] and mg.count('aria-current="page"') == 2, f"active={hrefs}")
    check("Manage search icon CSS present (.manage-search-collapsed)",
          ".manage-search-collapsed" in open(os.path.join(ROOT, "frontend/dist/panels.css")).read())
    check("sticky left-mode CSS present (body.nav-left .manage-nav)",
          "body.nav-left .manage-nav" in open(os.path.join(ROOT, "frontend/dist/panels.css")).read())
    check("sticky left-mode CSS present (body.nav-left .cp-subnav)",
          "body.nav-left .cp-subnav" in open(os.path.join(ROOT, "frontend/dist/pages.css")).read())

    # ---- shortcut duplicate key: 400 plain-text reason, no navigation
    s, _, body = req("POST", "/admin/shortcuts", {"key": "/", "action": "focus-search", "label": "dup", "enabled": "on"})
    check("duplicate shortcut key -> 400 with a reason (not a navigation)",
          s == 400 and len(body) > 0, f"status={s} body={body[:120]}")

    # ---- theme: change the default as admin, the served page follows
    s, _, body = req("POST", "/admin/theme", {"theme": "dark"})
    check("POST /admin/theme dark -> JSON ok", s == 200 and '"ok":true' in body.replace(" ", ""), f"status={s} body={body[:120]}")
    s, _, home2 = req("GET", "/")
    check("served page data-default-theme is dark", 'data-default-theme="dark"' in home2)
    s, _, _ = req("POST", "/prefs/theme", {"theme": "dark"})
    s, _, home3 = req("GET", "/")
    check("saved theme dark renders data-theme=dark", 'data-theme="dark"' in home3)
    # put the default back to system for the rest of the smoke
    req("POST", "/admin/theme", {"theme": "system"})
    req("POST", "/prefs/theme", {"theme": "system"})

    # ---- backup / restore byte-identical
    s, hdrs, _ = req("POST", "/admin/backups/now")
    loc = next((v for k, v in hdrs.items() if k.lower() == "location"), "")
    m = re.search(r"backed_up=([\w\-\.]+)", loc)
    check("POST /admin/backups/now 303 with a backup name", s in (303, 302) and bool(m), f"status={s} loc={loc}")
    bname = m.group(1) if m else ""
    pre = sha()
    s, _, _ = req("POST", "/copypasta/notes", {"title": "RestoreSmokeNote", "content": "x", "language": "text", "expires_hours": "0"})
    check("mutate 1: copypasta note created", s in (303, 302), f"status={s}")
    s, _, body = req("POST", "/api/remoteshell/hosts", json.dumps({"name": "RestoreSmokeHost", "hostname": "smoke.example", "method": "bash", "username": "", "tags": ""}), headers={"Content-Type": "application/json"})
    check("mutate 2: remoteshell host created", s == 200, f"status={s} body={body[:120]}")
    # flip kanban navbar_anon off via the apps form (send every key except nav_anon_kanban)
    d = data_file()
    form = {}
    for a in d["apps"]:
        if a["visibility"]["homepage"]: form[f"home_{a['id']}"] = "on"
        if a["visibility"]["navbar_anon"] and a["id"] != "kanban": form[f"nav_anon_{a['id']}"] = "on"
        if a["visibility"]["navbar_logged_in"]: form[f"nav_loggedin_{a['id']}"] = "on"
    s, _, _ = req("POST", "/admin/apps", form)
    check("mutate 3: apps visibility posted", s in (303, 302), f"status={s}")
    d2 = data_file()
    kanban_vis = [a for a in d2["apps"] if a["id"] == "kanban"][0]["visibility"]
    check("kanban navbar_anon flipped off", kanban_vis["navbar_anon"] is False, str(kanban_vis))
    check("mutations changed the file", sha() != pre)
    s, _, _ = req("POST", f"/admin/backups/{bname}/restore")
    check("POST restore 303", s in (303, 302), f"status={s}")
    check("restore is byte-identical to pre-mutation", sha() == pre, f"pre={pre[:12]} post={sha()[:12]}")
    s, _, cp3 = req("GET", "/copypasta")
    check("server still serves after restore (/copypasta 200, note gone)",
          s == 200 and "RestoreSmokeNote" not in cp3, f"status={s}")
    s, _, hosts = req("GET", "/api/remoteshell/hosts")
    check("restore removed the smoke host", s == 200 and "RestoreSmokeHost" not in hosts, f"status={s}")
    d3 = data_file()
    kv = [a for a in d3["apps"] if a["id"] == "kanban"][0]["visibility"]
    check("restore put kanban navbar_anon back", kv["navbar_anon"] is True, str(kv))
    check("schema is v7 after boot", d3.get("schema_version") == 7, f"schema={d3.get('schema_version')}")
    check("seed placeholder is Search… in the live file",
          d3.get("site", {}).get("search_placeholder") == "Search…")

    # ---- counts
    tree = d3["tree"]["nodes"]
    def count_nodes(nodes):
        n = len(nodes)
        for x in nodes:
            n += count_nodes(x.get("children", []))
        return n
    bb = d3["buttonboard"]
    groups = len(bb.get("groups", []))
    entries = sum(len(g.get("entries", [])) for g in bb.get("groups", []))
    print(f"COUNTS  tree_nodes={count_nodes(tree)} admin_bookmarks={len(d3['admin_bookmarks'])} "
          f"buttonboard_groups={groups} buttonboard_entries={entries} schema={d3.get('schema_version')} "
          f"top_keys={len(d3)} home_bytes={len(home.encode())}")
    for f in ["app.js", "copypasta.js", "remoteshell.js", "kanban.js", "manage.js", "search.js"]:
        p = os.path.join(ROOT, "frontend/dist", f)
        print(f"BUNDLE  {f} {os.path.getsize(p)} bytes")
finally:
    stop_server(srv)

# ---------------------------------------------------------------- left mode
d = data_file()
d["site"]["navbar_position"] = "left"
with open(os.path.join(DATA, "admindash4.json"), "w") as f:
    json.dump(d, f)
srv = start_server()
try:
    s, _, _ = req("POST", "/login", {"username": "admin", "password": "admin"})
    check("left mode: re-login after restart 303", s in (303, 302), f"status={s}")
    s, _, home = req("GET", "/")
    check("left mode: GET / 200 + body nav-left", s == 200 and 'class="nav-left"' in home, f"status={s}")
    check("left mode: NO live topbar (only the template copy)",
          home.count('<header class="topbar"') == 1 and '<template id="topbar-template">' in home,
          f"topbar_count={home.count('<header class=\"topbar\"')}")
    check("left mode: System auto-expanded <details open>",
          '<details class="side-bookmarks" open>' in home)
    check("left mode: System list has the top-level items indented",
          "side-bookmarks-list" in home and "Virtualization" in home)
    check("left mode: hero search present on home (v0.0.8, no sidebar slot)",
          'id="hero-search-home"' in home and 'id="sidebar-search-slot"' not in home
          and 'id="sidebar-search-btn"' in home)
    check("left mode: Manage side-link present for editors",
          'href="/admin/tree"' in home and "side-link" in home)
    hrefs = active_links(home)
    check("left mode home: one active href, the brand (/)", hrefs == ["/"] and home.count('aria-current="page"') == 2, f"active={hrefs}")
    s, _, board = req("GET", "/board")
    check("left mode: GET /board 200", s == 200, f"status={s}")
    check("left mode: NO search slot/divider on /board (no gap above Login)",
          'id="sidebar-search-slot"' not in board and '<div class="side-search"' not in board
          and 'id="sidebar-search-btn"' not in board and 'id="search-wrap"' not in board)
    hrefs = active_links(board)
    check("left mode /board: active link /board", hrefs == ["/board"] and board.count('aria-current="page"') == 2, f"active={hrefs}")
    s, _, mg = req("GET", "/admin/tree")
    hrefs = active_links(mg)
    check("left mode /admin/tree: Manage side-link active", s == 200 and hrefs == ["/admin/tree"] and mg.count('aria-current="page"') == 2, f"status={s} active={hrefs}")
    s, _, bk = req("GET", "/admin/backups")
    check("left mode: /admin/backups highlights Manage", s == 200 and active_links(bk) == ["/admin/tree"], f"status={s} active={active_links(bk)}")
    s, _, hi = req("GET", "/admin/history")
    check("left mode: /admin/history highlights Manage", s == 200 and active_links(hi) == ["/admin/tree"], f"status={s} active={active_links(hi)}")
finally:
    stop_server(srv)

print(f"\n{'ALL SMOKE CHECKS PASSED' if not failures else f'{len(failures)} FAILURES: {failures}'}")
sys.exit(1 if failures else 0)








