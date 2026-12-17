

// Tiptap WYSIWYG editor island. Only downloaded when someone opens the "New post" form.
// Pasting (Ctrl+V), dropping or picking a file uploads it to /api/uploads: images go
// inline, other allowed files become a download link.
//
// THE PASTE BUG (v3.1 §10 — diagnosed, not guessed): the paste/drop
// handlers existed in this file AND in the served bundle (the shipped
// editor.js contains the handler and the "Insert image" strings), and
// the upload endpoint itself works — so neither "the handler was lost
// on re-mount" nor "the wiring broke" was the cause. The real cause is
// what the handlers READ: they only looked at `clipboardData.files` /
// `dataTransfer.files`. When an image is copied from a browser, a
// screenshot tool or the file manager, several sources put the file
// ONLY in `clipboardData.items` (via `item.getAsFile()`) and leave
// `.files` empty — so the handler found no files, returned false,
// ProseMirror's default paste ran, and a pasted file inserted nothing
// at all, with no error anywhere. The paste silently did nothing,
// which is exactly what was reported. The fix reads BOTH `.files`
// and `.items` (deduped), so either source works.
import { t } from "./i18n";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Underline from "@tiptap/extension-underline";
// v0.0.30: text colour for the kanban Contents editor ONLY (the
// board composer does not get it — see mount()). Same Tiptap
// 2.11 line as the rest of the editor, no new rich-text
// dependency: TextStyle is the mark, Color is the command that
// sets its `color` attribute. Both were already in node_modules
// (TextStyle as a StarterKit transitive dep); they are now direct
// dependencies in package.json.
import TextStyle from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";

// The ONE shared toast lives in app.ts (v0.0.4 §3) — this file used
// to carry its own copy (same markup, same 2600 ms timing). Upload
// errors below call window.Ad4Toast?.(...) directly; the `?.` means
// a missing app.js degrades to silence, never a throw. app.js
// loads before this lazy island, so it is there in practice.
declare global {
  interface Window {
    Ad4Toast?: (message: string, type?: "success" | "error") => void;
  }
}

interface Uploaded {
  url: string;
  name: string;
  kind: string;
}

async function upload(url: string, file: File): Promise<Uploaded> {
  const fd = new FormData();
  fd.append("file", file);
  const r = await fetch(url, { method: "POST", body: fd });
  if (!r.ok) throw new Error((await r.text()) || t("editor.upload_failed_status", { status: String(r.status) }));
  const data = (await r.json()) as Uploaded;
  return { url: data.url, name: data.name || file.name, kind: data.kind || "file" };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Link dialog (v3.2 §5a). The Link button used to open the
 *  browser's built-in text dialog for the URL; it now opens a real
 *  dialog built here, in editor.ts (the shell in layout.rs is owned
 *  by another phase, so the dialog is built dynamically instead).
 *
 *  One <dialog> per page, built lazily and reused by every editor
 *  instance — only one composer is ever open at a time. It follows
 *  the shell's modal rules for free: the title carries .modal-title
 *  (drag by title / double-click maximize, app.ts), the delegated
 *  backdrop-click handler in app.ts closes it, and Esc closes it
 *  (native dialog behaviour).
 *
 *  Fields: URL (required) and Link text (optional — defaults to the
 *  selected text, or to the URL when nothing is selected). Save
 *  creates the link on the current selection, or edits the link the
 *  cursor is in; "Remove link" drops the link mark and keeps the
 *  text. The editor selection is captured when the dialog OPENS —
 *  showing the dialog moves focus away from the editor, but the
 *  ProseMirror selection survives in editor.state, so the saved
 *  link lands exactly where the user had selected.
 *
 *  Read-mode note: this dialog is only for EDITING. A link in a
 *  SAVED post is a plain <a> in the stored HTML (board.rs renders
 *  it straight into .post-body), and it is clickable when not
 *  editing — the editor's `openOnClick: false` below only affects
 *  clicks inside the ProseMirror editor itself, never the rendered
 *  post. No click handler anywhere intercepts .post-body links. */
interface LinkCtx {
  editor: Editor;
  from: number;
  to: number;
  selectedText: string;
}
let linkCtx: LinkCtx | null = null;
let linkDlg: HTMLDialogElement | null = null;

function buildLinkDialog(): HTMLDialogElement {
  const dlg = document.createElement("dialog");
  dlg.className = "link-dialog";
  // v0.0.16: every dialog gets the ✕ (this one is built in code,
  // so it missed the shell's). It cancels, like the Cancel button.
  const x = document.createElement("button");
  x.type = "button";
  x.className = "modal-x";
  x.setAttribute("aria-label", t("editor.close_link_dialog"));
  x.textContent = "✕";
  x.addEventListener("click", () => dlg.close());
  dlg.append(x);
  const form = document.createElement("form");
  form.className = "stack";
  const title = document.createElement("h2");
  title.className = "modal-title";
  title.textContent = t("editor.link");
  const urlLabel = document.createElement("label");
  urlLabel.textContent = "URL";
  const urlInput = document.createElement("input");
  urlInput.name = "url";
  urlInput.type = "text";
  urlInput.inputMode = "url";
  urlInput.placeholder = "https://…";
  urlInput.required = true;
  urlLabel.append(urlInput);
  const textLabel = document.createElement("label");
  textLabel.textContent = t("editor.link_text_label");
  const textInput = document.createElement("input");
  textInput.name = "text";
  textInput.type = "text";
  textInput.placeholder = t("editor.link_text");
  textLabel.append(textInput);
  const actions = document.createElement("div");
  actions.className = "actions";
  // v3.7 audit: the footer is two groups — Remove on the left,
  // Save/Cancel on the right (see app.css `.actions`).
  const left = document.createElement("span");
  left.className = "actions-left";
  const right = document.createElement("span");
  right.className = "actions-right";
  const save = document.createElement("button");
  save.type = "submit";
  save.className = "btn primary";
  save.textContent = t("editor.save_link");
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "btn";
  remove.setAttribute("data-link-remove", "");
  remove.textContent = t("editor.remove_link");
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "btn";
  cancel.setAttribute("data-link-cancel", "");
  cancel.textContent = t("ui.cancel");
  left.append(remove);
  right.append(save, cancel);
  actions.append(left, right);
  form.append(title, urlLabel, textLabel, actions);
  dlg.append(form);

  const closeAndFocusEditor = () => {
    if (dlg.open) dlg.close();
    linkCtx?.editor.commands.focus();
  };
  cancel.addEventListener("click", () => {
    // A user dismiss, not a save: go through the dirty-modal guard
    // (§7, app.ts requestClose) so typed text isn't lost silently.
    // If the guard isn't available, fall back to closing directly.
    const ask = window.EURequestClose;
    if (ask) {
      void ask(dlg).then((closed) => {
        if (closed) linkCtx?.editor.commands.focus();
      });
    } else {
      closeAndFocusEditor();
    }
  });
  remove.addEventListener("click", () => {
    const ctx = linkCtx;
    if (dlg.open) dlg.close();
    if (!ctx) return;
    ctx.editor.chain().focus().extendMarkRange("link").unsetLink().run();
    ctx.editor.commands.focus();
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const ctx = linkCtx;
    if (!ctx) return;
    const url = urlInput.value.trim();
    const text = textInput.value.trim();
    if (dlg.open) dlg.close();
    if (url === "") {
      ctx.editor.chain().focus().extendMarkRange("link").unsetLink().run();
    } else if (text !== "" && text !== ctx.selectedText) {
      // Custom link text: replace the selection (or insert at the
      // cursor when nothing is selected) with the new text carrying
      // the link mark, as HTML the editor parses.
      const chain = ctx.editor.chain().focus();
      if (ctx.to > ctx.from) chain.deleteSelection();
      chain.insertContent(`<a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`).run();
    } else {
      // Same text as selected (or none typed): put the link on the
      // selection, or on the link the cursor is already in.
      ctx.editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    }
    ctx.editor.commands.focus();
  });
  dlg.addEventListener("close", () => {
    // Esc / backdrop click also land here: hand focus back to the
    // editor so typing continues where the user left off.
    linkCtx?.editor.commands.focus();
  });
  document.body.append(dlg);
  return dlg;
}

/** Open the link dialog for `editor`, prefilled from the current
 *  selection / link. The "Remove link" button only shows when the
 *  cursor is in (or the selection covers) an existing link. */
function openLinkDialog(editor: Editor): void {
  if (!linkDlg) linkDlg = buildLinkDialog();
  const { from, to } = editor.state.selection;
  const selectedText = editor.state.doc.textBetween(from, to, " ");
  const prev = editor.getAttributes("link").href as string | undefined;
  linkCtx = { editor, from, to, selectedText };
  const urlInput = linkDlg.querySelector<HTMLInputElement>('input[name="url"]')!;
  const textInput = linkDlg.querySelector<HTMLInputElement>('input[name="text"]')!;
  const removeBtn = linkDlg.querySelector<HTMLButtonElement>("[data-link-remove]")!;
  urlInput.value = prev || "https://";
  textInput.value = selectedText;
  textInput.placeholder = selectedText || prev || t("editor.link_text");
  removeBtn.hidden = !prev;
  if (linkDlg.open) linkDlg.close();
  linkDlg.showModal();
  urlInput.focus();
  urlInput.select();
}

// ------------------------------------------------------------------
// v0.0.15 — THE SUBMIT GATE (the paste-then-save fix).
//
// The composer form posts the hidden input[name=html], which
// onUpdate keeps in sync — USUALLY. The hole: a pasted image is
// inserted by an ASYNC upload continuation, and any path where
// the form is serialized before that continuation's update has
// been flushed (a fast Save click, an htmx submit racing the
// upload) posts a body WITHOUT the image — while pressing Enter
// first "fixed" it, because the keystroke forced another sync.
// The gate removes the whole class instead of the symptom:
//
//   1. On submit (capture phase on document — it runs BEFORE
//      htmx's own submit handling serializes the form), the
//      hidden field is re-synced from the live editor instance.
//      What you see in the editor is what gets posted, always.
//   2. If uploads are still in flight, the submit is held (with
//      a toast) and re-fired the moment they settle, so the
//      pasted image is IN the post — no extra keystroke, ever.
//
// Installed once per page (the island can mount many times as
// the composer is swapped in and out); the handler finds the
// editor through the form it was submitted from.
// ------------------------------------------------------------------
let submitGateInstalled = false;
function installSubmitGate() {
  if (submitGateInstalled) return;
  submitGateInstalled = true;
  document.addEventListener("submit", (e) => {
    const form = e.target as HTMLFormElement | null;
    const host = form?.querySelector?.(".editor[data-editor]") as unknown as {
      __euSync?: () => void;
      __euPending?: () => number;
      __euResubmit?: boolean;
    } | null;
    if (!host?.__euSync) return;
    host.__euSync();
    if ((host.__euPending?.() ?? 0) > 0 && !host.__euResubmit) {
      e.preventDefault();
      e.stopPropagation();
      window.Ad4Toast?.(t("editor.still_uploading"));
      host.__euResubmit = true;
      const iv = setInterval(() => {
        if ((host.__euPending?.() ?? 0) <= 0) {
          clearInterval(iv);
          host.__euResubmit = false;
          form?.requestSubmit();
        }
      }, 150);
    }
  }, true);
}

function mount(host: HTMLElement) {
  const uploadUrl = host.dataset.uploadUrl || "/api/uploads";
  const form = host.closest("form")!;
  // v0.0.30: the hidden field the editor syncs into is "html"
  // for the board composer; the kanban card form calls it
  // "contents" (data-hidden-name="contents" on the host). The
  // board's submit gate (installSubmitGate) finds the editor
  // through the same host, so it follows the rename for free.
  const hiddenName = host.dataset.hiddenName || "html";
  const hidden = form.querySelector<HTMLInputElement>(`input[name="${hiddenName}"]`)!;
  // v0.0.30: kanban Contents gets text colour (TextStyle + Color
  // extensions + a colour control in the toolbar, below). The
  // board composer keeps the old extension set — its server
  // sanitiser strips span styles, so a colour button there would
  // silently lose the colour on save; kanban's sanitiser keeps
  // exactly `color:` (kanban/mod.rs `sanitize_html`).
  const isKanban = host.dataset.kanban === "1";
  host.textContent = "";
  const bar = document.createElement("div");
  bar.className = "tt-bar";
  const area = document.createElement("div");
  area.className = "tt-area";
  host.append(bar, area);

  // Files the server accepts besides images (see uploads.rs): the
  // client mirrors that allow-list so a paste/drop of anything else
  // falls through to the default paste instead of failing loudly.
  // (v0.0.14: the office/archive/data types joined the list.)
  const ALLOWED_EXTS = ["pdf", "txt", "md", "csv", "zip", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "json", "log", "gz", "tar", "7z"];
  const IMAGE_EXTS = ["png", "jpg", "jpeg", "gif", "webp", "ico"];
  // v0.0.14: at most 5 FILE attachments per post (the server
  // enforces the same cap — board.rs MAX_FILE_ATTACHMENTS). A file
  // attachment is a link to a non-image upload in the content.
  const MAX_FILE_ATTACHMENTS = 5;
  const countFileAttachments = () => {
    const urls = new Set<string>();
    const doc = new DOMParser().parseFromString(editor.getHTML(), "text/html");
    doc.querySelectorAll('a[href^="/uploads/"]').forEach((a) => {
      const href = a.getAttribute("href") || "";
      const ext = href.split(".").pop()?.toLowerCase() || "";
      if (!IMAGE_EXTS.includes(ext)) urls.add(href);
    });
    return urls.size;
  };
  const isAllowed = (f: File) =>
    f.type.startsWith("image/") ||
    ALLOWED_EXTS.some((ext) => f.name.toLowerCase().endsWith(`.${ext}`));
  const isImage = (f: File) => f.type.startsWith("image/");

  // v0.0.15: the server's upload cap is 50 MB (uploads.rs) — refuse
  // an oversized file HERE, before a single byte is sent, with a
  // message that says why. (Before, the fetch itself died against
  // the server's body limit and the toast could only say "Failed
  // to fetch".)
  const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

  // v0.0.15 — uploads in flight for THIS editor. The submit gate
  // below waits for them: a paste starts an async upload, and a
  // Save clicked before it lands would post the form WITHOUT the
  // image (the "paste, see it, save, it's gone — unless I press
  // Enter first" bug: any later keystroke re-synced the hidden
  // field, which masked the race). The gate syncs the hidden
  // field from the live editor at submit time AND holds the
  // submit until every pending upload has settled.
  let pendingUploads = 0;

  /** Upload each file, then insert it: images inline, anything else
   *  as a link with the original filename as its text. Failures are
   *  toasted per file; the other files still go through. */
  const insertFiles = (files: File[]) => {
    let attached = countFileAttachments();
    for (const f of files) {
      if (f.size > MAX_UPLOAD_BYTES) {
        window.Ad4Toast?.(t("editor.file_too_big", { name: f.name }), "error");
        continue;
      }
      // v0.0.14: enforce the 5-file cap before uploading, so the
      // user hears about it here instead of at Save time. Images
      // do not count toward the cap.
      if (!isImage(f)) {
        if (attached >= MAX_FILE_ATTACHMENTS) {
          window.Ad4Toast?.(t("editor.attachment_cap", { max: String(MAX_FILE_ATTACHMENTS), name: f.name }), "error");
          continue;
        }
        attached++;
      }
      pendingUploads++;
      upload(uploadUrl, f)
        .then((up) => {
          if (up.kind === "image" || isImage(f)) {
            editor.chain().focus().setImage({ src: up.url }).run();
          } else {
            editor.chain().focus().insertContent(`<a href="${up.url}">${escapeHtml(up.name)}</a>`).run();
          }
        })
        .catch((err) => window.Ad4Toast?.(t("editor.upload_failed_for", { name: f.name, error: String(err.message || err) }), "error"))
        .finally(() => { pendingUploads--; });
    }
  };
  const insertImages = (files: File[]) => insertFiles(files.filter(isImage));

  /** Files from a paste / drop / picker, from BOTH sources: `.files`
   *  and `.items` (getAsFile). Some paste sources only populate
   *  `.items` — reading `.files` alone is what silently dropped
   *  pastes (see the header note). Deduped on name + size +
   *  lastModified, and only allowed types are kept. */
  const collectFiles = (list?: FileList | null, items?: DataTransferItemList | null): File[] => {
    const out: File[] = [];
    const seen = new Set<string>();
    const push = (f: File | null) => {
      if (!f || !isAllowed(f)) return;
      const key = `${f.name}|${f.size}|${f.lastModified}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(f);
    };
    Array.from(list || []).forEach(push);
    Array.from(items || []).forEach((it) => {
      if (it.kind === "file") push(it.getAsFile());
    });
    return out;
  };
  const imagesIn = (list?: FileList | null) => Array.from(list || []).filter(isImage);

  // Editing an existing post: data-initial-html holds its saved HTML
  // (set by the server in the composer form). New posts start empty.
  const initial = host.dataset.initialHtml || "";
  const editor = new Editor({
    element: area,
    extensions: [StarterKit, Underline, Link.configure({ openOnClick: false }), Image, ...(isKanban ? [TextStyle, Color] : [])],
    content: initial,
    editorProps: {
      attributes: { class: "tt-content" },
      handlePaste: (_v, ev) => {
        const files = collectFiles(ev.clipboardData?.files, ev.clipboardData?.items);
        if (!files.length) return false; // no files: let text paste through
        ev.preventDefault();
        insertFiles(files);
        return true;
      },
      handleDrop: (_v, ev) => {
        const dt = (ev as DragEvent).dataTransfer;
        const files = collectFiles(dt?.files, dt?.items);
        if (!files.length) return false;
        ev.preventDefault();
        insertFiles(files);
        return true;
      },
    },
    onUpdate: ({ editor }) => { hidden.value = editor.isEmpty ? "" : editor.getHTML(); },
  });
  // The hidden <input name="html"> must already hold the initial HTML:
  // if the user saves without typing, onUpdate never fires.
  hidden.value = initial;

  // v0.0.15 — the submit gate's hooks on this editor instance:
  // sync the hidden field from the LIVE editor (not from whatever
  // the last onUpdate happened to write), and report uploads
  // still in flight. See installSubmitGate below.
  const hostHooks = host as unknown as {
    __euSync?: () => void;
    __euPending?: () => number;
    __euResubmit?: boolean;
  };
  hostHooks.__euSync = () => { hidden.value = editor.isEmpty ? "" : editor.getHTML(); };
  hostHooks.__euPending = () => pendingUploads;
  installSubmitGate();

  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = "image/png,image/jpeg,image/gif,image/webp";
  picker.hidden = true;
  picker.onchange = () => { insertImages(imagesIn(picker.files)); picker.value = ""; };
  bar.append(picker);

  // "Attach" (v3.1 §10): a second picker for any allowed file, not
  // just images — picked files upload the same way as pasted ones
  // (images inline, documents as links).
  const attachPicker = document.createElement("input");
  attachPicker.type = "file";
  attachPicker.accept = "image/png,image/jpeg,image/gif,image/webp,application/pdf,.txt,.md,.csv,.zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.json,.log,.gz,.tar,.7z";
  attachPicker.hidden = true;
  attachPicker.onchange = () => { insertFiles(collectFiles(attachPicker.files, null)); attachPicker.value = ""; };
  bar.append(attachPicker);

  type Btn = [label: string, title: string, run: () => void, active?: () => boolean];
  // StarterKit's input rules ARE the markdown shortcuts: typing
  // `- ` or `* ` + SPACE turns the line into a bullet list, `1. `
  // into a numbered list, `# ` into a heading, `> ` into a quote and
  // ``` into a code block. The trigger is the SPACE — `*blah` with
  // no space is not a shortcut in any editor. The composer shows
  // this as a hint (see board.rs `md-hint`); the toolbar buttons
  // below do the same things without typing anything.
  const buttons: Btn[] = [
    ["B", t("editor.bold"), () => editor.chain().focus().toggleBold().run(), () => editor.isActive("bold")],
    ["I", t("editor.italic"), () => editor.chain().focus().toggleItalic().run(), () => editor.isActive("italic")],
    ["U", t("editor.underline"), () => editor.chain().focus().toggleUnderline().run(), () => editor.isActive("underline")],
    ["S", t("editor.strikethrough"), () => editor.chain().focus().toggleStrike().run(), () => editor.isActive("strike")],
    ["H2", t("editor.heading"), () => editor.chain().focus().toggleHeading({ level: 2 }).run(), () => editor.isActive("heading")],
    ["• List", t("editor.bullet_list"), () => editor.chain().focus().toggleBulletList().run(), () => editor.isActive("bulletList")],
    ["1. List", t("editor.numbered_list"), () => editor.chain().focus().toggleOrderedList().run(), () => editor.isActive("orderedList")],
    ["❝", t("editor.quote"), () => editor.chain().focus().toggleBlockquote().run(), () => editor.isActive("blockquote")],
    ["</>", t("editor.code_block"), () => editor.chain().focus().toggleCodeBlock().run(), () => editor.isActive("codeBlock")],
    [t("editor.link"), t("editor.link"), () => openLinkDialog(editor), () => editor.isActive("link")],
    [t("editor.img_label"), t("editor.insert_image"), () => picker.click()],
    [t("editor.attach_label"), t("editor.attach_file"), () => attachPicker.click()],
    ["↶", t("editor.undo"), () => editor.chain().focus().undo().run()],
    ["↷", t("editor.redo"), () => editor.chain().focus().redo().run()],
  ];
  const els: [HTMLButtonElement, (() => boolean) | undefined][] = buttons.map(([label, title, run, active]) => {
    const b = document.createElement("button");
    b.type = "button";
    // v0.0.6 §6 — the toolbar is OUT of the Tab order: Tab goes
    // Author -> Title -> message field -> Save, and the fourteen
    // icon buttons must not each eat a Tab stop. They stay clickable
    // with a mouse, and keyboard users reach them deliberately with
    // Alt+T (app.ts focuses the first one, below); once inside,
    // ←/→ move between them (roving tabindex) and Tab leaves the
    // toolbar for the next field. The `onmousedown` preventDefault
    // below is unrelated — it keeps the editor's selection.
    b.tabIndex = -1;
    b.textContent = label;
    b.title = title;
    b.onmousedown = (e) => e.preventDefault(); // keep editor focus / selection
    b.onclick = run;
    bar.append(b);
    return [b, active];
  });
  // Roving tabindex inside the toolbar (v0.0.6 §6): ←/→ move focus
  // between the buttons, keeping exactly one tabbable; leaving the
  // bar (Tab, or a click elsewhere) resets them all to -1, so the
  // next Tab from the message field still goes straight to Save.
  bar.addEventListener("keydown", (e) => {
    const btn = (e.target as HTMLElement).closest("button");
    if (!btn || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    const btns = els.map(([b]) => b);
    const i = btns.indexOf(btn as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const next = btns[(i + (e.key === "ArrowRight" ? 1 : btns.length - 1)) % btns.length];
    btns.forEach((b) => { b.tabIndex = b === next ? 0 : -1; });
    next.focus();
  });
  bar.addEventListener("focusout", (e) => {
    if (!bar.contains((e as FocusEvent).relatedTarget as Node | null)) {
      els.forEach(([b]) => { b.tabIndex = -1; });
    }
  });
  const refresh = () => els.forEach(([b, active]) => b.classList.toggle("on", !!active && active()));
  // v0.0.30: text colour, kanban Contents only (see mount()).
  // A native colour input — the same control as the card-colour
  // picker, but for the SELECTED TEXT — plus a "Clear colour"
  // button. The input's mousedown is NOT prevented (unlike the
  // buttons above): the picker needs the click, and
  // chain().focus() restores the editor selection anyway.
  if (isKanban) {
    const colorInput = document.createElement("input");
    colorInput.type = "color";
    colorInput.value = "#e5484d";
    colorInput.title = t("editor.text_color");
    colorInput.setAttribute("data-kanban-text-color", "");
    colorInput.addEventListener("input", () => {
      editor.chain().focus().setColor(colorInput.value).run();
      refresh();
    });
    bar.append(colorInput);
    const clearColor = document.createElement("button");
    clearColor.type = "button";
    clearColor.tabIndex = -1;
    clearColor.textContent = t("editor.clear_color");
    clearColor.title = t("editor.clear_color_title");
    clearColor.setAttribute("data-kanban-clear-color", "");
    clearColor.onmousedown = (e) => e.preventDefault();
    clearColor.onclick = () => {
      editor.chain().focus().unsetColor().run();
      refresh();
    };
    bar.append(clearColor);
  }
  editor.on("selectionUpdate", refresh);
  editor.on("transaction", refresh);
  // v3.10 §1: do NOT focus the editor on mount. The board composer
  // owns focus — Author for a new post, Title when editing — and
  // app.ts focuses it after the swap; this mount runs asynchronously
  // (editor.js loads lazily), so a focus() here would steal it back
  // a moment later and land the cursor in the editor instead.
  // Clicking / tabbing into the editor still focuses it normally.
}

window.EUEditor = { mount };
declare global { interface Window { EUEditor?: { mount(el: HTMLElement): void } } }
export {};








