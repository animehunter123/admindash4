
import { t } from "../i18n";

// Sync page scripts (v0.0.66 — moved from manage.ts when Sync
// became its own page at /sync). Loads ONLY on /sync (sync.rs).
// Small browser conveniences over the server-rendered page:
// generate a token, add a peer row, clear a blank peer row,
// test a peer address without saving first, and confirm the
// actions that deserve a pause (removing a peer, resolving a
// conflict, new identity). Every control degrades to the plain
// form without JS: the token can be typed, blank peer rows are
// server-rendered, Remove posts its own form, and the forms
// POST normally. While sync is disabled the whole settings
// area is a disabled <fieldset>, so none of this can fire.

interface SyncWindow {
  Ad4Toast?: (message: string, type?: "success" | "error") => void;
  EUConfirm?: (
    title: string,
    message: string,
    okLabel?: string,
    cancelLabel?: string,
  ) => Promise<boolean>;
}

(() => {
  const page = document.getElementById("sync-page");
  if (!page) return;
  const w = window as unknown as SyncWindow;

  // v0.0.69 (item 1): keep the floating subnav flush under
  // the sticky top bar — the same placeSubnav CopyPasta and
  // RemoteShell run (measure the bar, don't guess its height;
  // in left-nav mode there is no live top bar, so pin to 8px;
  // a live top<->left switch fires no resize, so watch the
  // body class). Without this the bar keeps the CSS first-
  // paint guess (top: 52px from pages.css) in top mode.
  const subnav = document.getElementById("sync-subnav");
  const placeSubnav = () => {
    if (!subnav) return;
    const bar = document.querySelector(".topbar") as HTMLElement | null;
    subnav.style.top = bar ? `${bar.offsetHeight + 8}px` : "8px";
  };
  placeSubnav();
  window.addEventListener("resize", placeSubnav);
  if (typeof MutationObserver !== "undefined") {
    const navObserver = new MutationObserver((mutations) => {
      if (mutations.some((m) => m.attributeName === "class")) placeSubnav();
    });
    navObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  }

  // v0.0.68 (item 1): the badge-row on/off checkbox submits
  // its form the moment it changes — it is the same switch as
  // Manage → Site settings → Enable Sync (one flag server
  // side), so the page reloads showing the new state, exactly
  // like saving it in Manage. Without JS the noscript button
  // next to it does the same POST.
  page.querySelector<HTMLInputElement>("input[data-sync-toggle]")?.addEventListener("change", (e) => {
    (e.currentTarget as HTMLInputElement).form?.submit();
  });

  // v0.0.68 (item 1): the force-sync icon spins and disables
  // itself while its check runs (the form POSTs to the same
  // /admin/sync/now as "Check peers now"; the redirect back
  // shows the result in the banner and the badge). Disabling
  // on submit also stops a double click queueing a second
  // cycle — the server would refuse it anyway ("already
  // running"), this just says so visually first.
  page.querySelector<HTMLFormElement>("form.sync-force-form")?.addEventListener("submit", (e) => {
    const btn = (e.currentTarget as HTMLFormElement).querySelector<HTMLButtonElement>("button[data-sync-force]");
    if (btn) {
      btn.classList.add("spinning");
      btn.disabled = true;
    }
  });

  const tokenInput = document.getElementById("sync-token") as HTMLInputElement | null;
  document.getElementById("sync-generate-token")?.addEventListener("click", () => {
    if (!tokenInput) return;
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    tokenInput.value = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    tokenInput.dispatchEvent(new Event("input", { bubbles: true }));
    tokenInput.select();
  });

  document.getElementById("sync-add-peer")?.addEventListener("click", () => {
    const body = document.getElementById("sync-peer-rows");
    const first = body?.querySelector("tr.sync-peer-row");
    if (!body || !first) return;
    const row = first.cloneNode(true) as HTMLElement;
    row.querySelectorAll("input").forEach((input) => { input.value = ""; });
    // A cloned row's Remove button must clear the row, never
    // post a remove for the peer it was cloned from.
    row.querySelectorAll("button[data-sync-remove]").forEach((btn) => {
      btn.removeAttribute("form");
      btn.removeAttribute("data-sync-remove");
      btn.setAttribute("type", "button");
      btn.setAttribute("data-sync-clear-row", "1");
      btn.classList.remove("danger");
    });
    body.appendChild(row);
    wireRow(row);
    row.querySelector<HTMLInputElement>('input[name="peer_url"]')?.focus();
  });

  const confirmSubmit = (form: HTMLFormElement, title: string, message: string) => {
    form.addEventListener("submit", (e) => {
      if (form.dataset.syncConfirmed === "1") return;
      e.preventDefault();
      const ask = w.EUConfirm;
      if (typeof ask !== "function") {
        form.dataset.syncConfirmed = "1";
        form.submit();
        return;
      }
      void ask(title, message).then((go) => {
        if (go) {
          form.dataset.syncConfirmed = "1";
          form.submit();
        }
      });
    });
  };

  function wireRow(row: Element): void {
    // Test one peer row with the token currently in the form
    // (saved or not). The endpoint redirects back to /sync with
    // a banner; fetch follows the redirect and we navigate to
    // where it landed, so the banner is the result display.
    row.querySelectorAll<HTMLButtonElement>("button[data-sync-test]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const url = row.querySelector<HTMLInputElement>('input[name="peer_url"]')?.value.trim() ?? "";
        if (!url) {
          w.Ad4Toast?.(t("sync.test_needs_url"), "error");
          return;
        }
        btn.disabled = true;
        const body = new URLSearchParams({ peer_url: url, token: tokenInput?.value ?? "" });
        fetch("/admin/sync/test", { method: "POST", body, credentials: "same-origin" })
          .then((res) => { window.location.href = res.url; })
          .catch(() => {
            btn.disabled = false;
            w.Ad4Toast?.(t("sync.test_failed"), "error");
          });
      });
    });
    // Remove on a blank/unsaved row just clears it.
    row.querySelectorAll<HTMLButtonElement>("button[data-sync-clear-row]").forEach((btn) => {
      btn.addEventListener("click", () => {
        row.querySelectorAll("input").forEach((input) => { input.value = ""; });
      });
    });
  }
  page.querySelectorAll("tr.sync-peer-row").forEach(wireRow);

  // Remove a saved peer: confirm first, naming the address and
  // what stays (data already received). The button posts the
  // row's own remove form via its `form` attribute.
  page.querySelectorAll<HTMLFormElement>("form[data-sync-remove-form]").forEach((form) => {
    const url = form.dataset.syncRemoveForm ?? "";
    confirmSubmit(
      form,
      t("sync.remove_peer_confirm_title"),
      t("sync.remove_peer_confirm").replace("{url}", url),
    );
  });
  page.querySelectorAll<HTMLFormElement>("form[data-sync-resolve]").forEach((form) => {
    confirmSubmit(form, t("sync.resolve_confirm_title"), t("sync.resolve_confirm"));
  });
  page.querySelectorAll<HTMLFormElement>("form[data-sync-new-identity]").forEach((form) => {
    confirmSubmit(form, t("sync.new_identity_confirm_title"), t("sync.new_identity_confirm"));
  });
})();
