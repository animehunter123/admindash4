

// v0.0.15 — search.ts behaviours Lock asked for, in jsdom:
//   1. the hover pencil on tree entries (data-can-edit=1) — clicking
//      it calls app.ts's EUEditNode with the node id + tree mark and
//      closes the list instead of following the link;
//   2. no pencil without edit rights, and none on id-less entries
//      (user bookmarks);
//   3. admindash3 #hashtag parity: `#dioxus`, `##dioxus` and a
//      #-word that only matches a TITLE all find their entries;
//   4. Administrative scope: re-focusing the box re-runs the search
//      (the list comes back without retyping).
// Run: cd frontend && npm run build && node tests/v015-search.test.mjs
import { JSDOM } from "jsdom";
import fs from "node:fs";

let failures = 0;
const check = (name, cond, extra = "") => {
  if (cond) console.log(`ok - ${name}`);
  else { failures++; console.log(`FAIL - ${name} ${extra}`); }
};

const INDEX = JSON.stringify([
  { t: "Dioxus Docs", u: "https://dioxuslabs.com", p: "Administrative › Dioxus Framework", g: ["dioxus", "docs"], id: "n1", tr: "a" },
  { t: "Proxmox", u: "https://pve.local", p: "Bookmarks", id: "n2" },
  { t: "My NAS", u: "https://nas.local", p: "My Bookmark" },
]);

function boot(canEdit, scope) {
  const dom = new JSDOM(`<!doctype html><body>
    <div id="search-wrap">
      <form role="search"><input id="q" type="search" data-history-limit="10"
        data-search-label="1" data-search-url="1" data-search-tags="1"
        data-can-edit="${canEdit}" data-search-scope="${scope}"></form>
      <ul id="results" role="listbox" hidden></ul>
    </div>
    <script id="search-index" type="application/json">${INDEX}</script>
  </body>`, { url: "http://localhost/", pretendToBeVisual: true, runScripts: "outside-only" });
  const { window } = dom;
  const calls = [];
  window.EUEditNode = (id, tr) => calls.push([id, tr]);
  window.EUToggleLogin = () => calls.push(["login"]);
  window.eval(fs.readFileSync("dist/search.js", "utf8"));
  const input = window.document.getElementById("q");
  const box = window.document.getElementById("results");
  const type = (q) => {
    input.value = q;
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  };
  return { window, input, box, type, calls };
}

// --- 1+2: the pencil -------------------------------------------------
{
  const { window, box, type, calls } = boot("1", "administrative");
  type("diox");
  const li = box.querySelector("li");
  check("result renders", !!li && box.textContent.includes("Dioxus Docs"));
  const pencil = box.querySelector(".res-edit");
  check("pencil present for an editor on a tree entry", !!pencil);
  pencil.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  check("pencil click opens the editor for n1 in the admin tree",
    JSON.stringify(calls) === JSON.stringify([["n1", "a"]]), JSON.stringify(calls));
  check("list closes after the pencil click", box.hidden === true);
}
{
  const { box, type } = boot("0", "administrative");
  type("diox");
  check("no pencil for a non-editor viewer", !box.querySelector(".res-edit"));
}
{
  const { box, type } = boot("1", "administrative");
  type("nas");
  check("no pencil on a user bookmark (no node id)", !box.querySelector(".res-edit"));
}

// --- 3: #hashtag parity ----------------------------------------------
{
  const { box, type } = boot("1", "administrative");
  type("#dioxus");
  check("#dioxus finds the tagged entry", box.textContent.includes("Dioxus Docs"));
  type("##dioxus");
  check("##dioxus also finds it (all leading # stripped)", box.textContent.includes("Dioxus Docs"));
  type("#proxm");
  check("#proxm finds Proxmox by title (admindash3 searched the word everywhere)",
    box.textContent.includes("Proxmox"));
}

// --- 4: Administrative refocus re-search ------------------------------
{
  const { window, input, box, type } = boot("1", "administrative");
  type("diox");
  check("results open while typing", box.hidden === false);
  // click outside -> list closes (the document handler)
  window.document.body.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  check("click outside closes the list", box.hidden === true);
  input.dispatchEvent(new window.Event("focus", { bubbles: true }));
  check("refocus re-runs the search in Administrative scope", box.hidden === false && box.textContent.includes("Dioxus Docs"));
}
{
  const { window, input, box, type } = boot("1", "bookmarks");
  type("diox");
  window.document.body.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  input.dispatchEvent(new window.Event("focus", { bubbles: true }));
  check("v0.0.16: refocus re-opens in Bookmarks scope too (all scopes now)", box.hidden === false && box.textContent.includes("Dioxus Docs"));
}

console.log(failures === 0 ? "v015-search: all passed" : `${failures} failure(s)`);
process.exit(failures ? 1 : 0);








