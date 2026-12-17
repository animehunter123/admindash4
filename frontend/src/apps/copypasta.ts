

import { highlight } from "../highlight";
import { t } from "../i18n";

// The old Meteor CopyPasta used Material Symbols ligature strings.
// admindash4 already ships a local Lucide SVG sprite, so render those
// legacy names through it instead of depending on a separate WOFF2.
const CP_ICON_MAP: Record<string, string> = {
  expand_more: "chevron-down", help: "circle-question-mark",
  delete_forever: "trash-2", delete: "trash-2", grid_view: "layout-grid",
  view_list: "list", content_copy: "copy", file_copy: "copy", add: "plus",
  open_in_new: "external-link", link: "link", edit: "pencil",
  edit_note: "file-text", download: "download", verified: "shield-check",
  folder: "folder", schedule: "clock", close: "x", upload: "upload",
  upload_file: "upload", description: "file-text", info: "info", save: "save",
  star: "star", star_border: "star", lock: "lock", lock_open: "lock-open",
  check: "check", search: "search",
};
function cpIconHtml(name: string): string {
  const icon = CP_ICON_MAP[name] || "circle-question-mark";
  return `<svg class="ic" aria-hidden="true"><use href="/static/icons.svg#${icon}"></use></svg>`;
}
function cpIconSpanHtml(name: string): string {
  return `<span class="material-symbols-rounded" aria-hidden="true">${cpIconHtml(name)}</span>`;
}
function setCpIcon(el: Element, name: string): void {
  el.innerHTML = cpIconHtml(name);
}

// CopyPasta page script (loaded only on /copypasta — see
// backend/src/apps/copypasta/mod.rs, which includes copypasta.js + css).
//
// Rebuilt for v0.0.2 to match the Meteor original
// (old/copypasta2/app/imports/ui/App.jsx):
//   * `c` copies the SELECTED card if one is selected, otherwise
//     the MOST RECENT text note (Meteor `findMostRecentTextCard` —
//     never silently nothing; "No text card found" when there is
//     no text note at all). v0.0.1 only copied when a `selected`
//     item existed, so `c` did nothing on fresh navigation.
//   * `n` new item, `d` delete-all confirm, `?` CopyPasta help,
//     Esc closes the topmost CopyPasta modal, Alt+1/Alt+2 switch
//     the New modal's tabs, ArrowUp/Down (or j/k) move selection.
//   * The handler runs in the CAPTURE phase and calls
//     stopPropagation, and the page sets
//     document.body.dataset.page = 'copypasta' — otherwise the
//     global app.ts handler would open the shortcuts modal on '?'
//     (the nav agent's global handler ignores keys while
//     body.dataset.page === 'copypasta').
//   * Copy fetches content from GET /api/copypasta/{id}/content
//     (items.getNoteContent) instead of reading a data attribute:
//     v0.0.1 put full note text in data-cp-text, which breaks on
//     quotes/newlines.
//   * No Monaco: the Meteor editor was Monaco (megabytes of JS).
//     Editing here is a plain textarea with a live preview coloured
//     by the tiny regex highlighter in ../highlight.ts — the same
//     trade-off the widget workbench made (v3.11 §2/§4), and the
//     reason the page stays instant.
// Shared helpers owned by app.ts (v0.0.4 §2/§3): the ONE toast and
// the ONE modal drag/resize helper. app.js loads deferred, in
// document order, before this page script, so both exist by the
// time any handler below runs; every use is guarded (?.
// / `if (window.Ad4Modal)`) so a missing app.js degrades to
// silence instead of throwing.
declare global {
  interface Window {
    Ad4Toast?: (message: string, type?: "success" | "error") => void;
    Ad4Modal?: {
      makeDraggable(el: HTMLElement, handleSelector?: string): void;
      makeResizable(el: HTMLElement): void;
    };
  }
}

type CopyTarget = { id: string } | { toast: string };

interface CardRef {
  id: string;
  kind: string;
  createdAt: string;
}

/**
 * Which card does `c` copy? Selected first, else the most recent
 * text note (newest `createdAt`), else the "no text card" toast.
 * Pure — no DOM — so the node harness in
 * frontend/tests/copypasta-keys.test.mjs can prove the three cases
 * against the built bundle (also exposed as
 * window.__cpResolveCopyTarget for that harness).
 */
function resolveCopyTarget(selectedId: string | null, items: CardRef[]): CopyTarget {
  if (selectedId) return { id: selectedId };
  const notes = items
    .filter((i) => i.kind === "note")
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  if (notes.length > 0) return { id: notes[0].id };
  return { toast: t("copypasta.no_text_card") };
}

if (typeof window !== "undefined") {
  (window as unknown as { __cpResolveCopyTarget?: typeof resolveCopyTarget }).__cpResolveCopyTarget =
    resolveCopyTarget;
}

// ---------------------------------------------------------------------------
// v0.0.30 — "open note content in a new tab": what counts as a URL?
//
// The button opens the note's CONTENT as a URL — e.g. a note whose
// whole content is "google.com" opens a new tab to google.com —
// NOT the /api/copypasta/{id}/content JSON endpoint the old plain
// link pointed at. Pure, so the browser harness can prove the rule
// against the built bundle (also exposed as
// window.__cpResolveOpenUrl for that harness).
//
// The rule, in order:
//   * trim; empty, or anything with whitespace inside (multi-line
//     text, a sentence, "see google.com for details"), is NOT a URL.
//   * a scheme, when present, must be http:// or https:// —
//     javascript:, data:, file:, mailto: and friends are refused
//     outright (a note must never navigate a tab to one of those).
//   * no scheme: assume https:// — but only for a plausible host:
//     a bare domain with at least one dot (google.com, sub.ex.co),
//     localhost (optionally with a :port), or an IP address.
//     "hello", "v1.2" or "note.txt" have no dot and no port, so
//     they are not URLs either.
//   * anything with < > " ' ` or a backslash in it is refused
//     (never in a clean URL note), and over 2048 chars is refused.
// Returns the URL to open (normalised by the URL parser — a bare
// domain comes back as https://google.com/), or null.
function resolveOpenUrl(raw: string): string | null {
  const text = raw.trim();
  if (!text || text.length > 2048) return null;
  if (/[\s<>"'`\\]/.test(text)) return null;
  let candidate = text;
  const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):\/\//.exec(text);
  if (scheme) {
    const s = scheme[1].toLowerCase();
    if (s !== "http" && s !== "https") return null;
  } else if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(text)) {
    return null; // some other scheme (javascript:, mailto:, ftp: …)
  } else {
    candidate = `https://${text}`;
  }
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const host = url.hostname;
  if (!host) return null;
  const isLocalhost = host === "localhost" || host.endsWith(".localhost");
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":");
  const isDomain =
    /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(host) && host.includes(".");
  if (!isLocalhost && !isIp && !isDomain) return null;
  return url.href;
}

if (typeof window !== "undefined") {
  (window as unknown as { __cpResolveOpenUrl?: typeof resolveOpenUrl }).__cpResolveOpenUrl =
    resolveOpenUrl;
}

// v0.0.30 — copy flash: how long the highlight lasts. v0.0.32:
// 5 SECONDS, not 2.5s — Lock asked for a green glow for 5 seconds
// explicitly, on his third report of seeing only the toast (the
// 2.5s blue tint had faded to ~9 RGB units by ~2s, i.e. by the time
// he looked away from the toast and at the card it was gone).
// v0.0.33: 1 SECOND, not 5s — Lock says the green glow is good,
// just shorter ("make it 1 second instead of 5"). Same green glow,
// same reduced-motion behaviour, same toast; only the duration
// changes, in all three places that must agree (this constant, the
// CSS animation, and the reapply/expiry logic below, which all read
// this constant or the same 1s). The class is removed by a timer
// in flashCopyCard below; the CSS animation fades the glow out first.
const CP_COPY_FLASH_MS = 1000;

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_PREVIEW_CHARS = 500;

// Same order as the Rust LANGUAGES list (copypasta.rs): "plaintext"
// first (the default for a fresh note), the rest alphabetical.
const LANGS = [
  "plaintext", "bash", "cpp", "css", "go", "html", "java", "javascript", "json", "markdown",
  "php", "powershell", "python", "ruby", "rust", "sql", "typescript", "yaml",
];

/** Map a language name to highlight.ts's "js" | "html" | "css" (anything else is plain-escaped).
 *  highlight.ts has no tokenizer for Rust/Go/Java/C++/PHP, so those
 *  C-like languages reuse the JS tokenizer: it still colours
 *  comments, strings, numbers and the keywords the languages share
 *  (`let`, `return`, `if`, `for`, …) — `fn` itself is not a JS
 *  keyword, so it stays plain, which is an honest limitation, not a
 *  bug. Python/bash/yaml/sql/json/markdown stay plain-escaped: the
 *  JS tokenizer would mis-colour them (e.g. `#` comments are not
 *  JS comments), and wrong colours are worse than none. */
function highlightLang(lang: string): string {
  if (lang === "javascript" || lang === "typescript") return "js";
  if (lang === "html") return "html";
  if (lang === "css") return "css";
  if (lang === "rust" || lang === "go" || lang === "java" || lang === "cpp" || lang === "php") return "js";
  return "";
}

/** Highlight a card preview (v0.0.3 §f): escape FIRST, then
 *  highlight — highlight() escapes everything it does not wrap in
 *  a span, so user HTML (`<script>…`) can never run from a preview.
 *  The caller puts the result into a <code> inside the .cp-preview. */
function highlightCardPreview(text: string, lang: string): string {
  return highlight(text, highlightLang(lang));
}

// ---------------------------------------------------------------------------
// VSCode-like editor tricks (v0.0.3 §e).
//
// Why hand-rolled, in ~150 lines, instead of Monaco (or CodeMirror /
// highlight.js)? The dashboard's hard rule is instant first paint:
// Monaco is megabytes of JavaScript for a textarea that edits a few
// hundred lines at most. These tricks are line operations on a plain
// string — duplicate/move/delete a line, toggle a comment, indent —
// and each one is a pure function on {value, selectionStart,
// selectionEnd}, so the node harness can prove them without a
// browser. No library is added (nothing in download-assets.sh or
// npm); the only dependency is the textarea itself.
// ---------------------------------------------------------------------------

/** The whole editor state a trick needs: the text plus the selection. */
interface TextState {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

function splitLines(value: string): string[] {
  return value.split("\n");
}

/** Offset of the start of line `i` in `lines` (joined with "\n"). */
function offsetOfLine(lines: string[], i: number): number {
  let off = 0;
  for (let k = 0; k < i && k < lines.length; k++) off += lines[k].length + 1;
  return off;
}

/** First/last line touched by [start, end). A selection ending
 *  exactly at a line start does not include that line (so a cursor
 *  sitting at the start of line 3 with nothing selected is "line 2",
 *  not "lines 2–3"). */
function touchedLines(value: string, start: number, end: number): { first: number; last: number } {
  const lines = splitLines(value);
  // Start offset of every line.
  const starts: number[] = [0];
  for (let i = 1; i < lines.length; i++) starts.push(starts[i - 1] + lines[i - 1].length + 1);
  const lineAt = (pos: number): number => {
    let line = 0;
    for (let i = 0; i < starts.length; i++) {
      if (starts[i] <= pos) line = i;
      else break;
    }
    return line;
  };
  const first = lineAt(Math.min(start, value.length));
  let last = lineAt(Math.min(end, value.length));
  if (end > start && end <= value.length && starts.includes(end) && last > 0) last -= 1;
  return { first, last: Math.max(first, last) };
}

/** Alt+Shift+Up/Down: duplicate the touched lines above/below the
 *  original. The selection lands on the new copy (VSCode behaviour). */
function duplicateLine(state: TextState, dir: "up" | "down"): TextState {
  const lines = splitLines(state.value);
  const { first, last } = touchedLines(state.value, state.selectionStart, state.selectionEnd);
  const block = lines.slice(first, last + 1);
  if (dir === "up") {
    lines.splice(first, 0, ...block);
    const start = offsetOfLine(lines, first);
    return { value: lines.join("\n"), selectionStart: start, selectionEnd: start + block.join("\n").length };
  }
  lines.splice(last + 1, 0, ...block);
  const start = offsetOfLine(lines, last + 1);
  return { value: lines.join("\n"), selectionStart: start, selectionEnd: start + block.join("\n").length };
}

/** Alt+Up/Down: move the touched lines one line up/down. At the top
 *  (or bottom) edge there is nowhere to go, so nothing changes. */
function moveLine(state: TextState, dir: "up" | "down"): TextState {
  const lines = splitLines(state.value);
  const { first, last } = touchedLines(state.value, state.selectionStart, state.selectionEnd);
  if (dir === "up") {
    if (first === 0) return state;
    const block = lines.splice(first, last - first + 1);
    lines.splice(first - 1, 0, ...block);
    const start = offsetOfLine(lines, first - 1);
    return { value: lines.join("\n"), selectionStart: start, selectionEnd: start + block.join("\n").length };
  }
  if (last >= lines.length - 1) return state;
  const block = lines.splice(first, last - first + 1);
  lines.splice(first + 1, 0, ...block);
  const start = offsetOfLine(lines, first + 1);
  return { value: lines.join("\n"), selectionStart: start, selectionEnd: start + block.join("\n").length };
}

/** Ctrl+Shift+K: delete the touched lines. The cursor lands at the
 *  start of the line that followed (or at the end, when the last
 *  line was deleted). Deleting the only line leaves an empty box. */
function deleteLine(state: TextState): TextState {
  const lines = splitLines(state.value);
  const { first, last } = touchedLines(state.value, state.selectionStart, state.selectionEnd);
  lines.splice(first, last - first + 1);
  const value = lines.join("\n");
  const pos = Math.min(offsetOfLine(lines, first), value.length);
  return { value, selectionStart: pos, selectionEnd: pos };
}

/** The line-comment marker for a language (null = no line-comment
 *  form, so toggle is a no-op). Powershell uses `#`, like bash —
 *  the `--` marker belongs to SQL only. */
function commentMarker(lang: string): string | null {
  switch (lang) {
    case "javascript":
    case "typescript":
    case "rust":
    case "go":
    case "java":
    case "cpp":
    case "php":
    case "css":
      return "//";
    case "python":
    case "bash":
    case "yaml":
    case "powershell":
    case "ruby":
      return "#";
    case "sql":
      return "--";
    case "html":
    case "xml":
      return "<!-- -->";
    default:
      return null;
  }
}

function isCommented(line: string, marker: string): boolean {
  const t = line.trimStart();
  if (marker === "<!-- -->") return t.startsWith("<!--") && t.trimEnd().endsWith("-->");
  return t.startsWith(marker);
}

/** Ctrl+/: comment every touched non-empty line — or uncomment them
 *  all when every one is already commented. The indent is kept
 *  (the marker goes after it); a run of "    // x" uncomments back
 *  to "    x". HTML wraps each line in <!-- … --> instead. */
function toggleLineComment(state: TextState, lang: string): TextState {
  const marker = commentMarker(lang);
  if (marker === null) return state;
  const lines = splitLines(state.value);
  const { first, last } = touchedLines(state.value, state.selectionStart, state.selectionEnd);
  const target = lines.slice(first, last + 1).filter((l) => l.trim() !== "");
  if (target.length === 0) return state;
  const allCommented = target.every((l) => isCommented(l, marker));
  const deltas: number[] = [];
  for (let i = first; i <= last; i++) {
    const before = lines[i].length;
    const line = lines[i];
    if (line.trim() === "") {
      deltas.push(0);
      continue;
    }
    const indent = line.match(/^\s*/)?.[0] ?? "";
    const rest = line.slice(indent.length);
    if (allCommented) {
      if (marker === "<!-- -->") {
        lines[i] = indent + rest.replace(/^<!--\s?/, "").replace(/\s?-->$/, "");
      } else {
        const esc = marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        lines[i] = indent + rest.replace(new RegExp(`^${esc}\\s?`), "");
      }
    } else if (marker === "<!-- -->") {
      lines[i] = `${indent}<!-- ${rest} -->`;
    } else {
      lines[i] = `${indent}${marker} ${rest}`;
    }
    deltas.push(lines[i].length - before);
  }
  // Keep the cursor on the same line/column it was on: a marker
  // inserted before the cursor (after the indent) pushes it right
  // by the marker's length; one removed pulls it left. Lines
  // before the cursor shift it by their full delta.
  const mapPos = (pos: number): number => {
    const oldLines = splitLines(state.value);
    const starts: number[] = [0];
    for (let i = 1; i < oldLines.length; i++) starts.push(starts[i - 1] + oldLines[i - 1].length + 1);
    let line = 0;
    for (let i = 0; i < starts.length; i++) {
      if (starts[i] <= pos) line = i;
      else break;
    }
    let shift = 0;
    for (let i = first; i < Math.min(line, last + 1); i++) shift += deltas[i - first] ?? 0;
    if (line >= first && line <= last) {
      const indentLen = (oldLines[line].match(/^\s*/)?.[0] ?? "").length;
      if (pos - starts[line] > indentLen) shift += deltas[line - first] ?? 0;
    }
    return Math.max(0, pos + shift);
  };
  const value = lines.join("\n");
  return { value, selectionStart: mapPos(state.selectionStart), selectionEnd: mapPos(state.selectionEnd) };
}

/** Tab / Shift+Tab: indent or outdent the touched lines by two
 *  spaces. With no selection, Tab inserts two spaces at the cursor
 *  (the browser's default — moving focus — is prevented by the
 *  caller). Outdent removes up to two leading spaces per line, and
 *  the selection is shifted by exactly what each of its lines
 *  gained or lost, clamped to the line start. */
function indentSelection(state: TextState, outdent: boolean): TextState {
  const lines = splitLines(state.value);
  const { first, last } = touchedLines(state.value, state.selectionStart, state.selectionEnd);
  if (!outdent && state.selectionStart === state.selectionEnd) {
    const pos = state.selectionStart;
    return {
      value: state.value.slice(0, pos) + "  " + state.value.slice(pos),
      selectionStart: pos + 2,
      selectionEnd: pos + 2,
    };
  }
  const deltas: number[] = [];
  for (let i = first; i <= last; i++) {
    if (outdent) {
      const m = lines[i].match(/^ {1,2}/);
      const n = m ? m[0].length : 0;
      lines[i] = lines[i].slice(n);
      deltas.push(-n);
    } else {
      lines[i] = `  ${lines[i]}`;
      deltas.push(2);
    }
  }
  const mapPos = (pos: number): number => {
    const { first: lf } = touchedLines(state.value, pos, pos);
    const lineIdx = Math.min(Math.max(lf, first), last);
    const lineStart = offsetOfLine(splitLines(state.value), lineIdx);
    const col = pos - lineStart;
    const newCol = Math.max(0, col + (deltas[lineIdx - first] ?? 0));
    return offsetOfLine(lines, lineIdx) + newCol;
  };
  const value = lines.join("\n");
  return { value, selectionStart: mapPos(state.selectionStart), selectionEnd: mapPos(state.selectionEnd) };
}

// ---------------------------------------------------------------------------
// Paste-to-attach (v0.0.3 §g): the file-detection half, kept pure.
// The browser half lives in the IIFE below (handlePasteAttach):
// it reads BOTH clipboardData.files AND clipboardData.items
// (getAsFile) — several paste sources (browser image copy,
// screenshot tools, the file manager) only populate .items and leave
// .files empty, which is the exact bug editor.ts documents for the
// board composer (v3.1 §10). No file in the clipboard = return []
// and let the normal paste happen (the caller must NOT
// preventDefault then). Deduped on name + size + lastModified, like
// editor.ts collectFiles. Files are NOT filtered by type here: a
// pasted file of any kind attaches (the 50 MB check happens in
// pickFile); the caller only takes the first one.
// ---------------------------------------------------------------------------

interface PastedFileLike {
  name: string;
  size: number;
  lastModified: number;
  type: string;
}

interface PastedItemLike {
  kind: string;
  getAsFile(): PastedFileLike | null;
}

function extractPastedFiles(
  files: ArrayLike<PastedFileLike> | null | undefined,
  items: ArrayLike<PastedItemLike> | null | undefined,
): PastedFileLike[] {
  const out: PastedFileLike[] = [];
  const seen = new Set<string>();
  const push = (f: PastedFileLike | null | undefined) => {
    if (!f) return;
    const key = `${f.name}|${f.size}|${f.lastModified}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(f);
  };
  if (files) for (let i = 0; i < files.length; i++) push(files[i]);
  if (items) {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.kind === "file") push(it.getAsFile());
    }
  }
  return out;
}

if (typeof window !== "undefined") {
  (window as unknown as { __cpEditor?: unknown }).__cpEditor = {
    duplicateLine,
    moveLine,
    deleteLine,
    toggleLineComment,
    indentSelection,
    commentMarker,
    extractPastedFiles,
    highlightCardPreview,
  };
}

/** Auto-detect a language from content — a small port of the Meteor
 *  `detectLanguage` keyword scoring (≥2 keyword hits, or one very
 *  specific hit, wins; otherwise the plain-text fallbacks). */
function detectLanguage(content: string): string {
  if (!content) return "plaintext";
  const lower = content.toLowerCase();
  const patterns: Array<[string, string[]]> = [
    ["javascript", ["function", "const ", "let ", "var ", "=>", "console.log", "import ", "class ", "async ", "await ", "document.", "window.", ".then(", "module.exports"]],
    ["python", ["def ", "class ", "import ", "from ", "if __name__", "print(", "self.", "async def", "except:", "with ", "lambda ", "__init__"]],
    ["html", ["<html", "</html>", "<div", "<body", "<!doctype", "<script", "<style", "<head", "<title", "<a href", "<img"]],
    ["css", ["@media", "@import", "@keyframes", "margin:", "padding:", "display:", "color:", "background:", "font-", "border:", ":hover", "flex", "grid"]],
    ["rust", ["fn ", "pub ", "use ", "mod ", "impl ", "struct ", "enum ", "let mut", "match ", "option<", "result<", "-> "]],
    ["go", ["package ", "func ", "import (", "type ", "struct {", "interface {", "chan ", "defer "]],
    ["java", ["public class", "private ", "protected ", "package ", "import java", "extends ", "implements ", "@override", "system.out", "static "]],
    ["php", ["<?php", "<?=", "namespace ", "function", "$this->", "echo ", "require ", "include "]],
    ["ruby", ["def ", "require ", "module ", "attr_", "initialize", "puts ", "yield ", "super"]],
    ["sql", ["select ", "insert ", "update ", "delete ", "create table", "where ", "join ", "group by", "order by"]],
    ["markdown", ["# ", "## ", "### ", "```", "- [ ]", "> ", "](", "**", "__"]],
    ["json", ['":', "null", "true", "false"]],
    ["yaml", ["---", "apiversion:", "kind:", "- name:", "spec:", "metadata:", "containers:"]],
    ["bash", ["#!/bin/bash", "#!/bin/sh", "#!/usr/bin/env bash", "echo ", "chmod ", "sudo "]],
    ["powershell", ["get-", "set-", "write-host", "$", "param(", "foreach-object"]],
    ["cpp", ["#include", "int main", "std::", "cout", "cin", "template<", "namespace", "vector<"]],
  ];
  for (const [lang, keywords] of patterns) {
    const hits = keywords.filter((k) => lower.includes(k.toLowerCase()));
    if (hits.length >= 2 || keywords.some((k) => k.length > 10 && lower.includes(k.toLowerCase()))) {
      // JSON's keywords are too generic on their own — only claim it
      // when the text actually looks like JSON.
      if (lang === "json" && !(content.trim().startsWith("{") || content.trim().startsWith("["))) continue;
      return lang;
    }
  }
  if (lower.includes("console.log") || lower.includes("function") || lower.includes("=>")) return "javascript";
  if (lower.includes("def ") || lower.includes("print(")) return "python";
  if (content.startsWith("<") || content.includes("</")) return "html";
  if (content.includes("{") && content.includes(":")) return content.includes('"') ? "json" : "css";
  return "plaintext";
}

(function () {
  const list = document.getElementById("cp-list") as HTMLElement | null;
  if (!list) return;
  const subnav = document.getElementById("cp-subnav") as HTMLElement | null;
  const newBtn = document.getElementById("cp-new-btn") as HTMLButtonElement | null;
  const viewBtn = document.getElementById("cp-view-btn") as HTMLButtonElement | null;
  const copyRecentBtn = document.getElementById("cp-copy-recent-btn") as HTMLButtonElement | null;
  const helpBtn = document.getElementById("cp-help-btn") as HTMLButtonElement | null;
  const deleteAllBtn = document.getElementById("cp-delete-all-btn") as HTMLButtonElement | null;
  const filterBtn = document.getElementById("cp-filter-btn") as HTMLButtonElement | null;
  const filterMenu = document.getElementById("cp-filter-menu") as HTMLElement | null;
  const filterLabel = document.getElementById("cp-filter-label") as HTMLElement | null;
  const sizeBadge = document.getElementById("cp-size-badge") as HTMLElement | null;
  const diskBadge = document.getElementById("cp-disk-badge") as HTMLElement | null;
  const titleEl = document.getElementById("cp-title") as HTMLElement | null;

  // Tell the global app.ts shortcut handler this page owns its keys.
  document.body.dataset.page = "copypasta";
  window.addEventListener("pagehide", () => {
    delete document.body.dataset.page;
  });

  // Keep the sticky subnav flush under the sticky top bar (whose
  // height varies with theme/font size — measure, don't guess).
  // v0.0.6 §subnav: in LEFT nav mode there is no live top bar
  // (its markup rides in a <template> — querySelector cannot see
  // inside template content), so the old code, which only wrote
  // when a .topbar existed, left the subnav at its CSS `top:
  // 52px`, floating mid-viewport — and a live top→left switch
  // left the stale `bar.offsetHeight + 8` inline value in place.
  // With no live bar the subnav pins to the top instead (8px —
  // the same value as the body.nav-left .cp-subnav CSS rule,
  // which covers first paint; this is the live-switch half).
  // The switch itself fires no event and no resize (app.ts
  // applyNavPosition just swaps body classes + stashes the bar),
  // so a MutationObserver on the body class re-runs this
  // whenever the mode changes — resize alone would never see
  // the toggle.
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

  // ---------- toasts (v0.0.4 §3) ----------
  // The local showToast is GONE: every toast below calls the ONE
  // shared helper, window.Ad4Toast (app.ts), which renders in the
  // #toasts container top-right (2600 ms, .error red border /
  // .ok accent border) — the same toast the Manage
  // navigation-position toast uses. The old local one rendered into
  // #cp-toasts bottom-right with its own 3000 ms timing and a
  // Material icon; that container (copypasta.rs) is now unused.
  // Calls are `window.Ad4Toast?.(...)` so a missing app.js degrades
  // to silence, never a throw. Success maps to "success" (.ok),
  // failures to "error" (.error); calls with no type stay plain.

  const fmtBytes = (bytes: number): string => {
    if (!bytes) return "0 B";
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  // ---------- disk badges (system.getDiskSpace) ----------
  if (sizeBadge || diskBadge) {
    fetch("/api/copypasta/disk")
      .then((r) => r.json())
      .then((d) => {
        if (sizeBadge) sizeBadge.textContent = t("copypasta.total_size", { size: fmtBytes(d.totalSize ?? 0) });
        if (diskBadge) {
          const avail = d.diskSpace?.free_human;
          diskBadge.textContent = avail
            ? t("copypasta.disk_available", { avail, mount: d.diskSpace.mount ?? "?" })
            : t("copypasta.disk_unavailable");
        }
      })
      .catch(() => {
        if (diskBadge) diskBadge.textContent = t("copypasta.disk_unavailable");
      });
  }

  // ---------- clean expired: on mount + hourly (Meteor) ----------
  const cleanExpired = () => {
    fetch("/api/copypasta/clean-expired", { method: "POST" }).catch(() => undefined);
  };
  cleanExpired();
  window.setInterval(cleanExpired, 60 * 60 * 1000);

  // ---------- card selection ----------
  let selected: HTMLElement | null = null;
  const select = (el: HTMLElement | null, focusIt = false) => {
    selected?.classList.remove("cp-selected");
    selected = el;
    if (selected) {
      selected.classList.add("cp-selected");
      selected.scrollIntoView({ block: "nearest" });
      if (focusIt) selected.focus();
    }
  };
  const visibleCards = (): HTMLElement[] =>
    Array.from(list.querySelectorAll<HTMLElement>(".cp-item")).filter(
      (el) => el.style.display !== "none",
    );
  const cardRefs = (): CardRef[] =>
    visibleCards().map((el) => ({
      id: el.dataset.cpId || "",
      kind: el.dataset.cpKind || "note",
      createdAt: el.dataset.cpCreated || "",
    }));
  const moveSelection = (delta: number) => {
    const cards = visibleCards();
    if (!cards.length) return;
    const idx = selected ? cards.indexOf(selected) : -1;
    const next = cards[Math.min(cards.length - 1, Math.max(0, idx + delta))] ?? cards[0];
    select(next, true);
  };

  list.addEventListener("click", (ev) => {
    const item = (ev.target as HTMLElement).closest(".cp-item") as HTMLElement | null;
    if (item) select(item);
  });
  list.addEventListener("focusin", (ev) => {
    const item = (ev.target as HTMLElement).closest(".cp-item") as HTMLElement | null;
    if (item) select(item);
  });
  // Double-click a card (outside its buttons): a text card opens
  // the editor; an image card opens the lightbox; any other file
  // opens its download in a new tab. (v0.0.4 §image: file/image
  // cards used to do NOTHING here — the handler only fired for
  // kind === "note".) Whether a file is an image is read off the
  // card itself: image cards render a <img> preview, other files
  // don't — no extra data attribute to keep in sync.
  list.addEventListener("dblclick", (ev) => {
    if ((ev.target as HTMLElement).closest(".cp-actions")) return;
    const item = (ev.target as HTMLElement).closest(".cp-item") as HTMLElement | null;
    if (!item) return;
    const id = item.dataset.cpId || "";
    if (item.dataset.cpKind === "note") {
      void openEdit(id);
      return;
    }
    if (item.querySelector(".cp-file img")) {
      openLightbox(id, item.dataset.cpFilename || item.dataset.cpTitle || id);
    } else {
      window.open(`/copypasta/files/${encodeURIComponent(id)}`, "_blank", "noopener");
    }
  });

  // ---------- clipboard ----------
  async function writeClipboard(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard API unavailable (non-HTTPS / old browser): fall
      // back to a textarea + execCommand, the old reliable way.
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.append(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
  }

  /** Fetch a note's text (or a file's download link) and copy it. */
  async function copyById(id: string, recent: boolean): Promise<void> {
    if (!list) return;
    try {
      const r = await fetch(`/api/copypasta/${encodeURIComponent(id)}/content`);
      if (!r.ok) throw new Error("not found");
      let toCopy: string;
      if ((r.headers.get("content-type") || "").includes("application/json")) {
        const d = await r.json();
        toCopy = d.content ?? "";
      } else {
        // File item: copy its download link (there is no text).
        toCopy = `${location.origin}/copypasta/files/${id}`;
      }
      if (!toCopy) {
        window.Ad4Toast?.(t("copypasta.no_text_card"), "error");
        return;
      }
      await writeClipboard(toCopy);
      // v0.0.32 — copy glow: the card that was ACTUALLY copied
      // (selected, or the most recent text note — copyById only ever
      // runs with the resolved id) gets a GREEN glow for 1s (v0.0.33:
      // was 5s — Lock asked for 1 second instead). Green
      // is back by Lock's explicit request (third report); the
      // v0.0.30/v0.0.31 reasoning that green "read as an error
      // state" and "fought the favourite card" is superseded — the
      // glow is an OUTER box-shadow, so the gold border and the
      // selected outline are untouched.
      // v0.0.31: re-query the node HERE, after the fetch + clipboard
      // write, instead of flashing the node captured before them —
      // an SSE resync in between would have replaced it, and the
      // flash would have landed on a detached node nobody sees.
      flashCopyCard(list.querySelector<HTMLElement>(`.cp-item[data-cp-id="${CSS.escape(id)}"]`));
      window.Ad4Toast?.(recent ? t("copypasta.copied_recent") : t("copypasta.copied"), "success");
    } catch {
      window.Ad4Toast?.(t("copypasta.copy_failed"), "error");
    }
  }

  function copyRecent() {
    const t = resolveCopyTarget(null, cardRefs());
    if ("toast" in t) {
      window.Ad4Toast?.(t.toast, "error");
      return;
    }
    void copyById(t.id, true);
  }

  function copyKey() {
    const t = resolveCopyTarget(selected?.dataset.cpId ?? null, cardRefs());
    if ("toast" in t) {
      window.Ad4Toast?.(t.toast, "error");
      return;
    }
    void copyById(t.id, !selected);
  }

  // v0.0.30 — copy flash (see CP_COPY_FLASH_MS above). One timer
  // per card (WeakMap): a rapid second copy restarts the flash on
  // that card instead of the first timer cutting the new one short.
  //
  // v0.0.32 — reduced motion: the glow MUST still show. v0.0.30/
  // v0.0.31 skipped adding the class entirely under
  // prefers-reduced-motion — the toast was the only confirmation
  // then, which is exactly the "toast-only" Lock reported a third
  // time. The glow is reduced-motion-safe by construction: it lives
  // on the class's static styles and the animation only fades
  // colours (background + box-shadow alpha/blur — nothing moves,
  // nothing slides or shakes), so under reduced motion the CSS
  // sets `animation: none` and the static green glow shows at full
  // strength until the JS timer below removes the class at 1s
  // (v0.0.33: was 5s).
  // flashCopyCard and reapplyCopyFlash therefore NO LONGER check
  // matchMedia at all — do not re-add the skip.
  //
  // v0.0.31 — surviving a re-render: the flash is also remembered
  // by card id + expiry (lastCopyFlash), so a live resync or an
  // "updated" event that swaps the list's nodes mid-flash can put
  // it back on the fresh node (reapplyCopyFlash, called from
  // resyncLive and the "updated" branch). Copying itself emits no
  // SSE event, so on a quiet page this never fires — it only
  // covers the other-tab / other-user race. The removal timer is
  // restarted for the time left, so a re-applied flash still ends
  // at the original 1s, never longer.
  const copyFlashTimers = new WeakMap<HTMLElement, number>();
  let lastCopyFlash: { id: string; until: number } | null = null;
  function flashCopyCard(card: HTMLElement | null): void {
    if (!card) return;
    const prev = copyFlashTimers.get(card);
    if (prev !== undefined) window.clearTimeout(prev);
    card.classList.remove("cp-copy-flash");
    void card.offsetWidth; // reflow, so re-adding restarts the animation
    card.classList.add("cp-copy-flash");
    const id = card.dataset.cpId || "";
    lastCopyFlash = { id, until: Date.now() + CP_COPY_FLASH_MS };
    copyFlashTimers.set(
      card,
      window.setTimeout(() => {
        card.classList.remove("cp-copy-flash");
        copyFlashTimers.delete(card);
        if (lastCopyFlash?.id === id) lastCopyFlash = null;
      }, CP_COPY_FLASH_MS),
    );
  }
  function reapplyCopyFlash(): void {
    if (!lastCopyFlash || !list) return;
    if (Date.now() >= lastCopyFlash.until) {
      lastCopyFlash = null;
      return;
    }
    // v0.0.32: no reduced-motion skip here either — see
    // flashCopyCard above. A re-applied glow under reduced motion
    // is the same static glow, removed by the timer below.
    const card = list.querySelector<HTMLElement>(
      `.cp-item[data-cp-id="${CSS.escape(lastCopyFlash.id)}"]`,
    );
    if (!card || card.classList.contains("cp-copy-flash")) return;
    const remain = lastCopyFlash.until - Date.now();
    const id = lastCopyFlash.id;
    card.classList.add("cp-copy-flash");
    copyFlashTimers.set(
      card,
      window.setTimeout(() => {
        card.classList.remove("cp-copy-flash");
        copyFlashTimers.delete(card);
        if (lastCopyFlash?.id === id) lastCopyFlash = null;
      }, remain),
    );
  }

  // v0.0.30 — "open note content in a new tab". The button is a
  // plain link in the server markup (its href is still the content
  // endpoint, so no-JS still gets the JSON), but with JS this
  // intercepts the click and opens the note's CONTENT as a URL
  // instead (resolveOpenUrl above). File cards are NOT intercepted:
  // their href already opens/downloads the file, which is the
  // behaviour Lock wants to keep.
  //
  // The content comes from the card itself, synchronously: the
  // preview <pre> carries the FULL content in its title attribute
  // (server-rendered and live-built alike), so the URL check runs
  // inside the click and window.open stays within the user gesture
  // — no popup blocker, and no blank tab flashing open while a
  // fetch runs. Only when the card carries no preview text at all
  // (never for a note, but guarded anyway) is the content fetched,
  // and then a blocked tab is reported instead of failing silently.
  async function openNoteInNewTab(item: HTMLElement, id: string): Promise<void> {
    const preview = item.querySelector(".cp-preview");
    let text = (preview?.getAttribute("title") ?? preview?.textContent ?? "").trim();
    if (!text) {
      try {
        const r = await fetch(`/api/copypasta/${encodeURIComponent(id)}/content`);
        if (!r.ok) throw new Error("not found");
        const d = await r.json();
        text = ((d.content as string) ?? "").trim();
      } catch {
        window.Ad4Toast?.(t("copypasta.open_note_failed"), "error");
        return;
      }
    }
    const url = resolveOpenUrl(text);
    if (!url) {
      window.Ad4Toast?.(t("copypasta.not_a_url"), "error");
      return;
    }
    const tab = window.open(url, "_blank", "noopener");
    if (!tab) {
      window.Ad4Toast?.(t("copypasta.popup_blocked"), "error");
    }
  }

  // Per-card buttons (delegated — the list is server-rendered).
  list.addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement).closest("button, a") as HTMLElement | null;
    if (!btn) return;
    const item = btn.closest(".cp-item") as HTMLElement | null;
    if (!item) return;
    const id = item.dataset.cpId || "";
    if (btn.hasAttribute("data-cp-open")) {
      // v0.0.30 — notes: open the note's CONTENT as a URL in a new
      // tab (openNoteInNewTab). Files keep the plain link: their
      // href opens/downloads the file, unchanged.
      if (item.dataset.cpKind !== "file") {
        ev.preventDefault();
        void openNoteInNewTab(item, id);
      }
    } else if (btn.hasAttribute("data-cp-copy")) {
      ev.preventDefault();
      select(item);
      void copyById(id, false);
    } else if (btn.hasAttribute("data-cp-fav")) {
      ev.preventDefault();
      void toggleFavorite(item, btn);
    } else if (btn.hasAttribute("data-cp-edit")) {
      ev.preventDefault();
      void openEdit(id);
    } else if (btn.hasAttribute("data-cp-protect")) {
      ev.preventDefault();
      void postAction(`/copypasta/${id}/protect`, t("copypasta.protection_updated")).then(({ ok, finalUrl }) => {
        if (!ok) return;
        // v0.0.40: protect is undoable — land on the undo URL.
        if (finalUrl && finalUrl.includes("undo=")) location.assign(finalUrl);
        else location.reload();
      });
    } else if (btn.hasAttribute("data-cp-duplicate")) {
      ev.preventDefault();
      void postAction(`/copypasta/${id}/duplicate`, t("copypasta.item_duplicated")).then(({ ok, finalUrl }) => {
        if (!ok) return;
        // v0.0.40: duplicate is undoable — land on the undo URL.
        if (finalUrl && finalUrl.includes("undo=")) location.assign(finalUrl);
        else location.reload();
      });
    } else if (btn.hasAttribute("data-cp-download")) {
      ev.preventDefault();
      void downloadNote(id);
    } else if (btn.hasAttribute("data-cp-delete")) {
      ev.preventDefault();
      void openDelete(id);
    }
  });

  async function postAction(url: string, okMsg?: string): Promise<{ ok: boolean; finalUrl?: string }> {
    try {
      const r = await fetch(url, { method: "POST" });
      if (!r.ok) {
        window.Ad4Toast?.(t("copypasta.request_failed_status", { status: String(r.status) }), "error");
        return { ok: false };
      }
      if (okMsg) window.Ad4Toast?.(okMsg, "success");
      // v0.0.40: also return the landed URL (postDelete's shape)
      // so undoable actions can navigate to their `?undo=` URL.
      return { ok: true, finalUrl: r.url };
    } catch {
      window.Ad4Toast?.(t("copypasta.request_failed"), "error");
      return { ok: false };
    }
  }

  /** v0.0.40: show the Undo toast for a mutation whose response
   *  LANDED on a `?undo=` URL without navigating (the optimistic
   *  favourite toggle). Reads the token/label/action out of the
   *  final URL and hands them to the shared Ad4Undo renderer. */
  function showUndoFromLandedUrl(url: string, fallbackLabel: string): void {
    try {
      const u = new URL(url);
      const token = u.searchParams.get("undo");
      if (!token) return;
      const label = u.searchParams.get("undo_label") || fallbackLabel;
      const show = (window as unknown as {
        Ad4Undo?: { show: (t: string, l: string, e?: number, o?: { verb?: string }) => void };
      }).Ad4Undo?.show;
      show?.(token, label, undefined, { verb: "Edited" });
    } catch {
      /* a malformed URL must never break the toggle */
    }
  }

  /** v0.0.30 §undo-delete — the delete variant of postAction: it
   *  returns the FINAL url the fetch landed on (fetch follows the
   *  server's 303), so performDelete / performDeleteAll can
   *  navigate to the `?undo=` landing URL instead of a bare
   *  reload. On failure it toasts, exactly like postAction. */
  async function postDelete(url: string): Promise<{ ok: boolean; finalUrl?: string }> {
    try {
      const r = await fetch(url, { method: "POST" });
      if (!r.ok) {
        window.Ad4Toast?.(t("copypasta.request_failed_status", { status: String(r.status) }), "error");
        return { ok: false };
      }
      return { ok: true, finalUrl: r.url };
    } catch {
      window.Ad4Toast?.(t("copypasta.request_failed"), "error");
      return { ok: false };
    }
  }

  /** Apply a favourite state to a card's DOM (star button, card
   *  class, FAVORITE line) — shared by the optimistic toggle below
   *  and by live-update events (v0.0.6 §live), so both paths paint
   *  the same thing. `btn` may be null (a live-built card whose
   *  buttons the caller has not queried); the card class and the
   *  FAVORITE line still update. */
  function applyCardFavState(item: HTMLElement, btn: HTMLElement | null, fav: boolean) {
    const icon = btn?.querySelector(".material-symbols-rounded");
    btn?.classList.toggle("is-favorite", fav);
    btn?.setAttribute("aria-pressed", String(fav));
    btn?.setAttribute("aria-label", fav ? t("copypasta.remove_favorite") : t("copypasta.add_favorite"));
    if (btn) {
      btn.title = fav
        ? t("copypasta.unfavorite_title")
        : t("copypasta.favorite_title");
    }
    if (icon) setCpIcon(icon, fav ? "star" : "star_border");
    item.classList.toggle("favorite-card", fav);
    const head = item.querySelector(".cp-head");
    const existing = item.querySelector(":scope > .cp-fav-line");
    if (fav && !existing && head) {
      const line = document.createElement("div");
      line.className = "cp-fav-line";
      line.title = t("copypasta.fav_line_title");
      const check = document.createElement("span");
      check.className = "material-symbols-rounded";
      check.setAttribute("aria-hidden", "true");
      setCpIcon(check, "verified");
      const text = document.createElement("span");
      text.textContent = t("copypasta.fav_line");
      line.append(check, text);
      head.after(line);
    } else if (!fav && existing) {
      existing.remove();
    }
  }

  /** Apply a protected state to a card's DOM (lock button, card
   *  class, "🔒 protected" foot tag) — the live-update counterpart
   *  of applyCardFavState. The local protect button still reloads
   *  the page on success (existing behaviour, unchanged); this is
   *  what a REMOTE protect event paints. */
  function applyCardProtectState(item: HTMLElement, btn: HTMLElement | null, prot: boolean) {
    const icon = btn?.querySelector(".material-symbols-rounded");
    btn?.classList.toggle("is-protected", prot);
    btn?.setAttribute("aria-pressed", String(prot));
    btn?.setAttribute("aria-label", prot ? t("copypasta.unprotect_item") : t("copypasta.protect_item"));
    if (btn) {
      btn.title = prot
        ? t("copypasta.unprotect_title")
        : t("copypasta.protect_title");
    }
    if (icon) setCpIcon(icon, prot ? "lock" : "lock_open");
    item.classList.toggle("protected-card", prot);
    const foot = item.querySelector(".cp-foot");
    const tag = item.querySelector(".cp-protected-tag");
    if (prot && foot && !tag) {
      const s = document.createElement("span");
      s.className = "cp-info cp-protected-tag";
      s.textContent = t("copypasta.protected_tag");
      foot.append(s);
    } else if (!prot && tag) {
      tag.remove();
    }
  }

  /** Optimistic favourite toggle (v0.0.4 §favorite): the star, the
   *  gold card class and the FAVORITE line change IMMEDIATELY; the
   *  POST then confirms. On failure the UI is put back exactly as
   *  it was and the shared toast (window.Ad4Toast — the local
   *  showToast is gone, see the toasts note above) reports the
   *  error — the card never shows a state the server disagrees
   *  with. No reload on success (that was the old behaviour): the
   *  card's sort position (favourites first) only updates on the
   *  next navigation, and the footer's shield/timer icon likewise
   *  — the changelog says so outright rather than hiding it
   *  behind a reload. v0.0.6 §live: on success the mutation is
   *  marked local, so the server's echo of our own event is not
   *  applied twice. */
  async function toggleFavorite(item: HTMLElement, btn: HTMLElement) {
    const wasFav = btn.classList.contains("is-favorite");
    applyCardFavState(item, btn, !wasFav);
    try {
      const r = await fetch(`/copypasta/${encodeURIComponent(item.dataset.cpId || "")}/favorite`, {
        method: "POST",
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      markLocalLive("favorite", item.dataset.cpId || "");
      window.Ad4Toast?.(
        !wasFav
          ? t("copypasta.favorited")
          : t("copypasta.favorite_removed"),
        "success",
      );
      // v0.0.40: the toggle is undoable — the fetch landed on a
      // `?undo=` URL; surface its toast without navigating.
      showUndoFromLandedUrl(r.url, item.dataset.cpTitle || "item");
    } catch {
      applyCardFavState(item, btn, wasFav);
      window.Ad4Toast?.(t("copypasta.favorite_failed"), "error");
    }
  }

  async function downloadNote(id: string) {
    try {
      const r = await fetch(`/api/copypasta/${encodeURIComponent(id)}/content`);
      if (!r.ok) throw new Error("not found");
      const d = await r.json();
      const blob = new Blob([d.content ?? ""], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = (d.title as string) || "note.txt";
      document.body.append(a);
      a.click();
      URL.revokeObjectURL(url);
      a.remove();
      window.Ad4Toast?.(t("copypasta.download_started"), "success");
    } catch {
      window.Ad4Toast?.(t("copypasta.download_failed"), "error");
    }
  }

  // ---------- filter dropdown (All / Files / Notes, with counts) ----------
  // v0.0.36 §9 — the kind filter sticks per browser: the saved
  // value (if any) is restored below, next to the menu wiring,
  // and every pick saves it. The label on the filter button shows
  // the mode, so a restored value is visible, not silent.
  let filter = "all";
  try {
    const savedCpFilter = localStorage.getItem("cp_filter") || "";
    if (savedCpFilter === "files" || savedCpFilter === "notes") filter = savedCpFilter;
  } catch { /* private mode: no restore, the filter still works */ }
  // v0.0.34 §3c — the text search (magnifier button in the
  // subnav, below): the query composes with the kind filter —
  // a card shows only when BOTH pass. The search matches the
  // title + the visible preview text + the filename: the full
  // note body is NOT in the DOM (only a preview is), so a word
  // past the preview's cut cannot match — that is the honest
  // limit of an in-place filter, and the global search (#q)
  // still covers titles/URLs/tags across the site. There are no
  // tags on CopyPasta items, so title + contents is the whole
  // match surface.
  let cpSearchQuery = "";
  const cpSearchMatches = (item: HTMLElement): boolean => {
    const words = cpSearchQuery.split(/\s+/).filter(Boolean);
    if (!words.length) return true;
    const hay = [
      item.dataset.cpTitle || "",
      item.dataset.cpFilename || "",
      item.querySelector(".cp-preview")?.textContent || "",
      item.querySelector(".cp-name")?.textContent || "",
    ]
      .join(" ")
      .toLowerCase();
    return words.every((w) => hay.includes(w));
  };
  const applyFilter = () => {
    list.querySelectorAll<HTMLElement>(".cp-item").forEach((item) => {
      const kind = item.dataset.cpKind || "note";
      const kindOk = filter === "all" || (filter === "files" ? kind === "file" : kind === "note");
      item.style.display = kindOk && cpSearchMatches(item) ? "" : "none";
    });
    if (selected && selected.style.display === "none") select(null);
    const cpCount = document.getElementById("cp-search-count");
    if (cpCount) {
      const visible = visibleCards().length;
      const total = list.querySelectorAll(".cp-item").length;
      cpCount.textContent =
        cpSearchQuery === "" ? "" : visible === 0 ? t("copypasta.no_items_match", { q: cpSearchQuery }) : t("copypasta.items_shown", { visible: String(visible), total: String(total) });
    }
  };
  filterBtn?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const open = filterMenu?.hidden ?? true;
    if (filterMenu) filterMenu.hidden = !open;
    filterBtn.setAttribute("aria-expanded", String(open));
  });
  filterMenu?.addEventListener("click", (ev) => {
    const opt = (ev.target as HTMLElement).closest("[data-cp-filter]") as HTMLElement | null;
    if (!opt) return;
    filter = opt.dataset.cpFilter || "all";
    try {
      localStorage.setItem("cp_filter", filter);
    } catch { /* private mode: no save, the filter still works */ }
    if (filterLabel) filterLabel.textContent = filter === "all" ? t("copypasta.filter_all_label") : filter === "files" ? t("copypasta.filter_files_label") : t("copypasta.filter_notes_label");
    filterMenu.querySelectorAll("[data-cp-filter]").forEach((b) => b.classList.toggle("active", b === opt));
    filterMenu.hidden = true;
    filterBtn?.setAttribute("aria-expanded", "false");
    applyFilter();
  });
  document.addEventListener("mousedown", (ev) => {
    if (filterMenu && !filterMenu.hidden && !(ev.target as HTMLElement).closest("#cp-filter-dd")) {
      filterMenu.hidden = true;
      filterBtn?.setAttribute("aria-expanded", "false");
    }
  });
  // v0.0.36 §9 — apply the restored filter (if the saved value was
  // not "all"): the button label, the active menu option and the
  // list itself, so the page opens exactly as it was left.
  if (filter !== "all") {
    if (filterLabel) filterLabel.textContent = filter === "files" ? t("copypasta.filter_files_label") : t("copypasta.filter_notes_label");
    filterMenu?.querySelectorAll("[data-cp-filter]").forEach((b) =>
      b.classList.toggle("active", (b as HTMLElement).dataset.cpFilter === filter),
    );
    applyFilter();
  }

  // ---------- CopyPasta search (v0.0.34 §3c, popover v0.0.35) --
  // Lock's suggestion: a magnifying-glass icon in the subnav.
  // The button sits right after the trash icon and toggles a
  // search POPOVER anchored to the button's .cp-nav-group
  // (position: relative on the group, top calc(100% + 6px),
  // right: 0 — see app.css). The popover overlays the content
  // below and never pushes or wraps the subnav, so the subnav
  // stays exactly one row at desktop width; v0.0.34 put the wrap
  // in the subnav flow with `flex: 1 1 100%`, and author
  // `display: flex` beats the UA `[hidden] { display: none }`,
  // so it was ALWAYS a visible full-width second row even when
  // "closed". Typing filters in place through applyFilter above
  // (title + preview + filename, composed with the
  // All/Files/Notes filter). Enter jumps to the first match —
  // scrolls to it, selects it and highlights it for 2.5 s
  // (clicking the card itself opens it, as before); Esc clears
  // the query, restores the list, closes the panel and returns
  // focus to the icon button; clicking outside the panel closes
  // it (mousedown, like the filter dropdown above). NO `/`
  // shortcut: `/` is the global search.
  const cpSearchBtn = document.createElement("button");
  cpSearchBtn.id = "cp-search-btn";
  cpSearchBtn.type = "button";
  cpSearchBtn.className = "cp-icon-btn";
  cpSearchBtn.setAttribute("aria-label", t("copypasta.search_notes_files"));
  cpSearchBtn.title = t("copypasta.search_notes_files");
  cpSearchBtn.innerHTML = cpIconSpanHtml("search");
  // Right after the trash icon (#cp-delete-all-btn) in the
  // second .cp-nav-group — NOT first in the group (v0.0.34 put
  // it before the help button). insertBefore (not .after):
  // the older API, and the bundle is also eval'd by the
  // copypasta-keys/paste-focus/upload harnesses against a
  // minimal fake DOM whose elements have no .after — .after
  // threw there (v0.0.35 integration catch).
  if (deleteAllBtn?.parentElement) deleteAllBtn.parentElement.insertBefore(cpSearchBtn, deleteAllBtn.nextSibling);
  else helpBtn?.parentElement?.insertBefore(cpSearchBtn, helpBtn);
  const cpSearchWrap = document.createElement("div");
  cpSearchWrap.id = "cp-search-wrap";
  cpSearchWrap.hidden = true;
  const cpSearchInput = document.createElement("input");
  cpSearchInput.id = "cp-search-input";
  cpSearchInput.type = "search";
  cpSearchInput.placeholder = t("copypasta.search_placeholder");
  cpSearchInput.setAttribute("aria-label", t("copypasta.search_label"));
  cpSearchInput.autocomplete = "off";
  const cpSearchCount = document.createElement("span");
  cpSearchCount.id = "cp-search-count";
  cpSearchCount.className = "ad4-search-count muted";
  cpSearchWrap.append(cpSearchInput, cpSearchCount);
  // Inside the button's .cp-nav-group, NOT the subnav: the wrap
  // is absolutely positioned against that group (app.css), so it
  // is out of the subnav flow entirely.
  cpSearchBtn.parentElement?.appendChild(cpSearchWrap);
  const setCpSearchOpen = (open: boolean) => {
    cpSearchWrap.hidden = !open;
    cpSearchBtn.setAttribute("aria-expanded", String(open));
    if (open) cpSearchInput.focus();
    else {
      cpSearchQuery = "";
      cpSearchInput.value = "";
      applyFilter();
    }
  };
  cpSearchBtn.addEventListener("click", () => setCpSearchOpen(cpSearchWrap.hidden));
  // Clicking outside the panel closes it (and clears the query,
  // like Esc) — mousedown, like the filter dropdown above, so
  // the panel is gone before the click lands elsewhere. The
  // icon button itself is excluded: its click toggles.
  document.addEventListener("mousedown", (ev) => {
    if (!cpSearchWrap.hidden && !(ev.target as HTMLElement).closest("#cp-search-wrap, #cp-search-btn")) {
      setCpSearchOpen(false);
    }
  });
  cpSearchInput.addEventListener("input", () => {
    cpSearchQuery = cpSearchInput.value.trim().toLowerCase();
    applyFilter();
  });
  cpSearchInput.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      const first = visibleCards()[0];
      if (!first) return;
      first.scrollIntoView({ behavior: "smooth", block: "center" });
      select(first, true);
      first.classList.add("ad4-search-hit");
      window.setTimeout(() => first.classList.remove("ad4-search-hit"), 2500);
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      setCpSearchOpen(false);
      cpSearchBtn.focus();
    }
  });

  // ---------- view toggle (persisted as cp_view) ----------
  const applyView = (view: string) => {
    list.classList.toggle("cp-grid-view", view === "grid");
    list.classList.toggle("cp-list-view", view !== "grid");
    if (viewBtn) {
      const icon = viewBtn.querySelector(".material-symbols-rounded");
      if (icon) setCpIcon(icon, view === "grid" ? "view_list" : "grid_view");
      viewBtn.title = t("copypasta.switch_to_view", { view: t(view === "grid" ? "copypasta.view_list_word" : "copypasta.view_grid_word") });
    }
  };
  let view = "list";
  try {
    // v0.0.55 (item 6): only "list" and "grid" are real views —
    // a hand-edited value used to be applied as-is (applyView
    // treated anything non-"grid" as list, so it healed on the
    // next toggle, but the stored garbage stayed until then).
    const stored = localStorage.getItem("cp_view");
    view = stored === "grid" || stored === "list" ? stored : "list";
  } catch {
    view = "list";
  }
  applyView(view);
  viewBtn?.addEventListener("click", () => {
    view = view === "grid" ? "list" : "grid";
    try {
      localStorage.setItem("cp_view", view);
    } catch {
      /* private mode — view just doesn't persist */
    }
    applyView(view);
  });

  // ---------- syntax-highlighted previews (v0.0.3 §f) ----------
  // The list and the grid are the same elements (the view toggle
  // only swaps a class on #cp-list), so highlighting here covers
  // both views. The text comes from textContent and highlight()
  // escapes before it colours, so a saved note containing HTML can
  // never inject markup into its own card.
  list.querySelectorAll<HTMLElement>(".cp-preview").forEach((pre) => {
    const text = pre.textContent || "";
    if (!text) return;
    const code = pre.querySelector("code") as HTMLElement | null;
    const target = code ?? pre;
    target.innerHTML = highlightCardPreview(text, pre.dataset.cpLang || "");
  });

  // ---------- modals ----------
  const $ = (id: string) => document.getElementById(id) as HTMLElement | null;
  const newModal = $("cp-new-modal");
  const editModal = $("cp-edit-modal");
  const deleteModal = $("cp-delete-modal");
  const deleteAllModal = $("cp-delete-all-modal");
  const helpModal = $("cp-help-modal");
  const discardModal = $("cp-discard-modal");
  // Image lightbox (v0.0.4 §image): the dialog is server-rendered
  // in copypasta.rs with class cp-modal and a header carrying both
  // cp-modal-head and cp-modal-title, so the shared drag/resize
  // helper (window.Ad4Modal — makeDraggable(modal,
  // ".cp-modal-head") + makeResizable(modal), enumerated over
  // every .cp-modal at load) attaches to it like every other
  // modal; only the fill-in + open live here.
  const lightboxModal = $("cp-lightbox-modal");
  const lightboxImg = $("cp-lightbox-img") as HTMLImageElement | null;
  const lightboxTitle = $("cp-lightbox-title");
  const lightboxDownload = $("cp-lightbox-download") as HTMLAnchorElement | null;
  const lightboxOpen = $("cp-lightbox-open") as HTMLAnchorElement | null;
  /** Fill the lightbox in and open it (hand-rolled, no new
   *  dependency — see the changelog for why). Download is the
   *  plain (attachment) URL; Open-in-new is the ?inline=1 URL so
   *  the image displays in the tab instead of downloading. */
  function openLightbox(id: string, filename: string) {
    const inlineUrl = `/copypasta/files/${encodeURIComponent(id)}?inline=1`;
    const downloadUrl = `/copypasta/files/${encodeURIComponent(id)}`;
    if (lightboxImg) {
      lightboxImg.src = inlineUrl;
      lightboxImg.alt = filename;
    }
    if (lightboxTitle) lightboxTitle.textContent = filename;
    if (lightboxDownload) {
      lightboxDownload.href = downloadUrl;
      lightboxDownload.setAttribute("download", filename);
    }
    if (lightboxOpen) lightboxOpen.href = inlineUrl;
    openModal(lightboxModal);
  }
  const openModals: HTMLElement[] = [];
  // What the discard prompt should do when confirmed: 'new' | 'edit'
  // (close that modal), or 'switch-to-text' | 'switch-to-upload'.
  let discardTarget: string | null = null;

  const modalName = (el: HTMLElement): string =>
    el.id.replace("cp-", "").replace("-modal", "");

  function openModal(el: HTMLElement | null) {
    if (!el || openModals.includes(el)) return;
    el.hidden = false;
    openModals.push(el);
    const focusTarget =
      (el.querySelector("[autofocus]") as HTMLElement | null) ||
      (el.querySelector(".cp-modal-foot .cp-btn, .cp-modal-head .cp-icon-btn") as HTMLElement | null);
    window.setTimeout(() => focusTarget?.focus(), 0);
  }
  function closeModal(el: HTMLElement | null) {
    if (!el) return;
    el.hidden = true;
    const i = openModals.indexOf(el);
    if (i >= 0) openModals.splice(i, 1);
    // v0.0.4 §2: a dragged/resized modal keeps its inline geometry
    // while open; reset it on close so the next open is centred at
    // its default size again instead of where it was left.
    const inner = el.querySelector<HTMLElement>(".cp-modal");
    if (inner) {
      inner.style.position = "";
      inner.style.left = "";
      inner.style.top = "";
      inner.style.width = "";
      inner.style.height = "";
      delete inner.dataset.ad4Maximized;
    }
  }
  function closeAllModals() {
    [...openModals].forEach((m) => closeModal(m));
  }
  /** Close the topmost modal, honouring the dirty guard. True when one was open. */
  function closeTopmost(): boolean {
    const top = openModals[openModals.length - 1];
    if (!top) return false;
    if (top === discardModal) {
      closeModal(discardModal);
      discardTarget = null;
      return true;
    }
    requestClose(modalName(top));
    return true;
  }

  // Draggable by title + resizable (v0.0.4 §2) — via the ONE shared
  // helper, window.Ad4Modal (app.ts), NOT a local copy. The local
  // handler that used to live here is deleted: it set
  // `modal.style.left/top` on a STATIC flex item, so left/top did
  // nothing and the "New card" modal never moved — and its
  // relative-offset math was wrong for the same reason. The shared
  // startModalDrag switches the modal to position:fixed at its
  // current rect first, so the same code drags a <dialog> and a
  // .cp-modal alike; it also clamps to the viewport, ignores drags
  // started on buttons/inputs in the header, and adds double-click
  // maximise (which CopyPasta never had). Guarded on
  // window.Ad4Modal: if app.js has not loaded, the modals simply
  // stay centred instead of throwing. makeResizable adds the
  // bottom-right grip (the CSS `resize: both` on .cp-modal stays
  // too). Both helpers are idempotent, so the dynamically built
  // palette modal (ensurePalette, below) wires itself the same way.
  if (window.Ad4Modal) {
    document.querySelectorAll<HTMLElement>(".cp-modal").forEach((modal) => {
      window.Ad4Modal!.makeDraggable(modal, ".cp-modal-head");
      window.Ad4Modal!.makeResizable(modal);
    });
  }

  // Overlay click = close (except the discard prompt, where an
  // outside click means "keep editing", never discard).
  document.querySelectorAll<HTMLElement>(".cp-overlay").forEach((overlay) => {
    overlay.addEventListener("mousedown", (ev) => {
      if (ev.target !== overlay) return;
      if (overlay === discardModal) {
        closeModal(discardModal);
        discardTarget = null;
      } else {
        requestClose(modalName(overlay));
      }
    });
  });

  // ---------- VSCode-like editor tricks (v0.0.3 §e) ----------
  // One keydown handler for both code textareas (New + Edit). It
  // applies the pure functions above and re-fires "input" so the
  // live preview and the Save-button state refresh exactly as if
  // the user had typed. Ctrl+Enter still saves (the old behaviour).
  const applyEdit = (ta: HTMLTextAreaElement, next: TextState) => {
    ta.value = next.value;
    ta.setSelectionRange(next.selectionStart, next.selectionEnd);
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const editorKeyHandler = (
    ta: HTMLTextAreaElement,
    getLang: () => string,
    save: () => void,
  ) => (ev: KeyboardEvent) => {
    const state: TextState = {
      value: ta.value,
      selectionStart: ta.selectionStart ?? 0,
      selectionEnd: ta.selectionEnd ?? 0,
    };
    const key = ev.key.toLowerCase();
    if (ev.altKey && ev.shiftKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
      ev.preventDefault();
      applyEdit(ta, duplicateLine(state, ev.key === "ArrowUp" ? "up" : "down"));
    } else if (ev.altKey && !ev.shiftKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
      ev.preventDefault();
      applyEdit(ta, moveLine(state, ev.key === "ArrowUp" ? "up" : "down"));
    } else if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && key === "k") {
      ev.preventDefault();
      applyEdit(ta, deleteLine(state));
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key === "/") {
      ev.preventDefault();
      applyEdit(ta, toggleLineComment(state, getLang()));
    } else if (ev.key === "Tab") {
      ev.preventDefault();
      applyEdit(ta, indentSelection(state, ev.shiftKey));
    } else if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && key === "p") {
      ev.preventDefault();
      ev.stopPropagation();
      openPalette();
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") {
      ev.preventDefault();
      save();
    }
  };

  // --- New-item modal ---
  const newTitle = $("cp-new-title") as HTMLInputElement | null;
  const newLang = $("cp-new-lang") as HTMLSelectElement | null;
  const newExpiry = $("cp-new-expiry") as HTMLSelectElement | null;
  const newContent = $("cp-new-content") as HTMLTextAreaElement | null;
  const newPreview = $("cp-new-preview") as HTMLElement | null;
  const newSave = $("cp-new-save") as HTMLButtonElement | null;
  const newTextPane = $("cp-new-text-pane");
  const newUploadPane = $("cp-new-upload-pane");
  const tabText = $("cp-tab-text");
  const tabUpload = $("cp-tab-upload");
  const fileInput = $("cp-new-file") as HTMLInputElement | null;
  const uploadArea = $("cp-upload-area");
  const fileInfo = $("cp-new-file-info");
  const fileNameEl = $("cp-new-file-name");
  const fileSizeEl = $("cp-new-file-size");
  const filePreviewImg = $("cp-new-file-preview") as HTMLImageElement | null;
  let previewUrl: string | null = null;
  const uploadProgress = $("cp-upload-progress");
  const uploadBar = $("cp-upload-bar") as HTMLProgressElement | null;
  const uploadPct = $("cp-upload-pct");
  const uploadLabel = $("cp-upload-label");
  let isUploadMode = false;
  let isUploading = false;
  let chosenFile: File | null = null;
  // v0.0.6 §upload: the upload's own state, separate from
  // `isUploading` (in flight) — "ready" means the file is already
  // on the server and Save/Done just closes the modal (it must
  // NOT start a second upload). "idle" means nothing has been
  // uploaded yet in this modal open.
  let uploadState: "idle" | "uploading" | "ready" = "idle";
  // v0.0.40: the URL the upload POST landed on (its 303 carries
  // the undo token) — closing the modal navigates there so the
  // upload gets its Undo toast like every other create.
  let uploadLandedUrl = "";
  // v0.0.7 §1 — Ctrl+Enter queues the save instead of abandoning
  // it. When the user presses Ctrl+Enter while an upload is in
  // flight — or to start one from an idle pasted file — the modal
  // must close once the upload reaches Ready: the save happens on
  // completion, never before the bytes are on the server. Only the
  // Ctrl+Enter path sets this; a click on the Upload button does
  // not, so a clicked upload still stops at "Ready" and waits for
  // Done. Cleared on failure (waiting is then impossible — the
  // error toast is the guard) and on modal reset.
  let saveOnUploadReady = false;

  /** Set the progress bar + percent + label together, clamped to
   *  0–100. The label is what turns "Uploading…" into "Ready". */
  const setUploadProgress = (pct: number, label: string) => {
    const p = Math.max(0, Math.min(100, Math.round(pct)));
    if (uploadBar) uploadBar.value = p;
    if (uploadPct) uploadPct.textContent = `${p}%`;
    if (uploadLabel) uploadLabel.textContent = label;
  };

  const hasNewDraft = () => Boolean(newContent?.value.trim() || chosenFile);
  const refreshNewSave = () => {
    if (!newSave) return;
    const ready = isUploadMode ? !!chosenFile : !!newContent?.value.trim();
    newSave.disabled = !ready || isUploading;
    const label = newSave.querySelector("span:last-child");
    const icon = newSave.querySelector(".material-symbols-rounded");
    // v0.0.6 §upload: once the upload is Ready the button stops
    // being "Upload" (clicking it again would re-upload the file)
    // and becomes "Done" — it closes the modal instead.
    if (uploadState === "ready") {
      if (label) label.textContent = t("copypasta.done");
      if (icon) setCpIcon(icon, "check");
    } else {
      if (label) label.textContent = isUploadMode ? t("copypasta.upload") : t("copypasta.save");
      if (icon) setCpIcon(icon, isUploadMode ? "upload" : "save");
    }
  };
  const refreshNewPreview = () => {
    if (!newContent || !newPreview || !newLang) return;
    const lang = detectLanguage(newContent.value);
    if (LANGS.includes(lang)) newLang.value = lang;
    newPreview.dataset.cpLang = lang;
    const text = newContent.value.slice(0, 2000);
    newPreview.innerHTML = text ? highlight(text, highlightLang(lang)) : "";
  };
  const setNewMode = (upload: boolean) => {
    isUploadMode = upload;
    if (newTextPane) newTextPane.hidden = upload;
    if (newUploadPane) newUploadPane.hidden = !upload;
    tabText?.classList.toggle("active", !upload);
    tabUpload?.classList.toggle("active", upload);
    refreshNewSave();
    if (!upload) newContent?.focus();
  };
  const requestModeSwitch = (target: "switch-to-text" | "switch-to-upload") => {
    const switchingToUpload = target === "switch-to-upload";
    const hasDraft = switchingToUpload
      ? Boolean(newContent?.value.trim() || chosenFile)
      : Boolean(chosenFile);
    if (hasDraft) {
      openDiscard(target, t("copypasta.switch_mode_title"), t("copypasta.switch_mode_msg"), t("copypasta.discard_and_switch"));
    } else {
      setNewMode(switchingToUpload);
    }
  };
  tabText?.addEventListener("click", () => requestModeSwitch("switch-to-text"));
  tabUpload?.addEventListener("click", () => requestModeSwitch("switch-to-upload"));
  newContent?.addEventListener("input", () => {
    refreshNewPreview();
    refreshNewSave();
  });
  newLang?.addEventListener("change", () => {
    if (newPreview && newContent) {
      newPreview.dataset.cpLang = newLang.value;
      newPreview.innerHTML = highlight(newContent.value.slice(0, 2000), highlightLang(newLang.value));
    }
  });
  if (newContent) {
    newContent.addEventListener("keydown", editorKeyHandler(newContent, () => newLang?.value || "plaintext", () => void saveNew()));
  }

  // Paste-to-attach (v0.0.3 §g): a paste anywhere in the New modal
  // carrying a file attaches it (see attachFileToNew below); a
  // plain-text paste falls through to the textarea untouched.

  const pickFile = (f: File | undefined | null) => {
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) {
      window.Ad4Toast?.(t("copypasta.file_too_big"), "error");
      if (fileInput) fileInput.value = "";
      return;
    }
    chosenFile = f;
    if (fileNameEl) fileNameEl.textContent = f.name;
    if (fileSizeEl) fileSizeEl.textContent = fmtBytes(f.size);
    if (fileInfo) fileInfo.hidden = false;
    // v0.0.3 §g: show an image preview immediately. The object URL
    // is revoked when the modal resets or another file is picked,
    // so it never leaks.
    if (filePreviewImg) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (f.type.startsWith("image/")) {
        previewUrl = URL.createObjectURL(f);
        filePreviewImg.src = previewUrl;
        filePreviewImg.hidden = false;
      } else {
        previewUrl = null;
        filePreviewImg.hidden = true;
        filePreviewImg.removeAttribute("src");
      }
    }
    refreshNewSave();
  };
  fileInput?.addEventListener("change", () => pickFile(fileInput.files?.[0]));
  uploadArea?.addEventListener("click", () => fileInput?.click());
  uploadArea?.addEventListener("keydown", (ev) => {
    if (ev.key === " " || ev.key === "Enter") {
      ev.preventDefault();
      fileInput?.click();
    }
  });
  uploadArea?.addEventListener("dragover", (ev) => ev.preventDefault());
  uploadArea?.addEventListener("drop", (ev) => {
    ev.preventDefault();
    pickFile(ev.dataTransfer?.files?.[0]);
  });

  const resetNewModal = () => {
    if (newTitle) newTitle.value = "";
    if (newContent) newContent.value = "";
    if (newLang) newLang.value = "plaintext";
    if (newPreview) newPreview.innerHTML = "";
    if (fileInput) fileInput.value = "";
    chosenFile = null;
    if (fileInfo) fileInfo.hidden = true;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    if (filePreviewImg) {
      filePreviewImg.hidden = true;
      filePreviewImg.removeAttribute("src");
    }
    if (uploadProgress) uploadProgress.hidden = true;
    isUploading = false;
    // v0.0.7 §1: a fresh open cancels any queued Ctrl+Enter save
    // — the upload it was waiting on belongs to the old modal.
    saveOnUploadReady = false;
    // v0.0.6 §upload: a fresh open starts idle — a previous
    // Ready must not make the next file's Save button read "Done".
    uploadState = "idle";
    setUploadProgress(0, t("copypasta.uploading"));
    setNewMode(false);
    refreshNewSave();
  };

  // `queueSave` is true only for the Ctrl+Enter path (the modal
  // keydown handler below): Ctrl+Enter means "upload AND close",
  // so it queues the close for when the upload reaches Ready. A
  // click on the Save/Upload button passes false — a clicked
  // upload stops at "Ready" and waits for Done.
  async function saveNew(queueSave = false) {
    if (isUploadMode) {
      // v0.0.7 §1: Ctrl+Enter (or the Save button) while the
      // bytes are still in flight must NOT close the modal and
      // must NOT start a second upload. v0.0.6 toasted "Still
      // uploading…" and abandoned the save; now Ctrl+Enter queues
      // it instead — the modal closes automatically once the
      // upload reaches Ready (see the onload branch below). The
      // toast stays, with the queue spelled out, so the user
      // knows the save is coming. The button is disabled while
      // uploading, so this path is only reachable from Ctrl+Enter.
      if (isUploading) {
        if (queueSave) {
          saveOnUploadReady = true;
          window.Ad4Toast?.(t("copypasta.still_uploading_save"));
        } else {
          window.Ad4Toast?.(t("copypasta.still_uploading"));
        }
        return;
      }
      // The file is already on the server — Save/Done just closes
      // the modal and shows the list (with the new card). It must
      // NOT upload again: the POST already created the item.
      if (uploadState === "ready") {
        if (uploadLandedUrl.includes("undo=")) location.assign(uploadLandedUrl);
        else location.reload();
        return;
      }
      if (!chosenFile) return;
      isUploading = true;
      uploadState = "uploading";
      // v0.0.7 §1: Ctrl+Enter from the idle state starts the
      // upload AND queues the close — a pasted file needs no
      // separate click on Upload first.
      if (queueSave) saveOnUploadReady = true;
      refreshNewSave();
      if (uploadProgress) uploadProgress.hidden = false;
      setUploadProgress(0, t("copypasta.uploading"));
      const fd = new FormData();
      fd.append("file", chosenFile);
      if (newTitle?.value.trim()) fd.append("title", newTitle.value.trim());
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/copypasta/files");
      xhr.upload.onprogress = (e) => {
        if (!e.lengthComputable) return;
        setUploadProgress((e.loaded / e.total) * 100, t("copypasta.uploading"));
      };
      // v0.0.6 §upload — WHY the bar stalled below 100% and never
      // showed done (reproduced in the node harness, not guessed):
      // nothing ever set 100%. The only writer was onprogress,
      // and browsers often never fire a progress event with
      // loaded === total — small files may fire NO progress event
      // at all — so the bar froze at the last progress % (or 0%)
      // and the label stayed "Uploading…" until the page reloaded
      // out from under it. Two signals fix it: `upload.onload`
      // fires when the request body is fully sent (the reliable
      // "bytes are out" moment, even with zero progress events),
      // and `onload` — the server's answer — is what flips the
      // label to "Ready". The upload is NOT reloaded away on
      // success any more: the user sees 100% + Ready, then
      // Ctrl+Enter / Done closes the modal (the "ready" branch
      // above). The same XHR path serves the manual Upload button
      // and Ctrl+V paste-to-attach — both funnel through
      // saveNew, so both get the fix.
      xhr.upload.onload = () => setUploadProgress(100, t("copypasta.uploading"));
      xhr.onload = () => {
        isUploading = false;
        if (xhr.status >= 200 && xhr.status < 400) {
          uploadState = "ready";
          // v0.0.40: remember where the upload landed (undo URL).
          uploadLandedUrl = xhr.responseURL || "";
          setUploadProgress(100, t("copypasta.ready"));
          refreshNewSave();
          // v0.0.7 §1: a queued Ctrl+Enter save fires here — the
          // upload is Ready, so closing now is safe (the POST
          // already created the card). No "Upload ready" toast:
          // the modal is closing, not waiting for Done.
          if (saveOnUploadReady) {
            saveOnUploadReady = false;
            if (uploadLandedUrl.includes("undo=")) location.assign(uploadLandedUrl);
            else location.reload();
            return;
          }
          window.Ad4Toast?.(t("copypasta.upload_ready"), "success");
        } else {
          uploadState = "idle";
          // v0.0.7 §1: the upload failed, so a queued save can
          // never complete — clear it. This is the one path where
          // waiting is impossible: the error toast is the guard,
          // the modal stays open, and the user can retry.
          saveOnUploadReady = false;
          setUploadProgress(0, t("copypasta.uploading"));
          window.Ad4Toast?.(t("copypasta.upload_file_failed"), "error");
          refreshNewSave();
        }
      };
      xhr.onerror = () => {
        isUploading = false;
        uploadState = "idle";
        // v0.0.7 §1: as the failure branch above — a network
        // error means the queued save can never complete.
        saveOnUploadReady = false;
        setUploadProgress(0, t("copypasta.uploading"));
        window.Ad4Toast?.(t("copypasta.upload_file_failed"), "error");
        refreshNewSave();
      };
      xhr.send(fd);
      return;
    }
    // v0.0.4 §whitespace — THE OTHER HALF of the leak: this used
    // to be `newContent?.value.trim()`, which ate leading/trailing
    // spaces and blank lines before the POST ever left the browser
    // (the server's create_note did the same — see copypasta.rs).
    // Content is now sent verbatim; only the emptiness check
    // trims. The title still derives from the first non-blank
    // line, and detectLanguage still sees the raw text.
    const content = newContent?.value || "";
    if (!content.trim()) return;
    const title =
      newTitle?.value.trim() ||
      content.split("\n").find((l) => l.trim())?.trim().slice(0, 60) ||
      "Note";
    const body = new URLSearchParams({
      title,
      content,
      language: newLang?.value || detectLanguage(content),
      expires_hours: newExpiry?.value || "336",
    });
    try {
      const r = await fetch("/copypasta/notes", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      window.Ad4Toast?.(t("copypasta.note_saved"), "success");
      // v0.0.40: the create 303s to a `?undo=` landing URL —
      // navigate to the FINAL url (like performDelete does)
      // instead of a bare reload, which discarded the token and
      // left note creation with no Undo toast.
      if (r.url && r.url.includes("undo=")) location.assign(r.url);
      else location.reload();
    } catch {
      window.Ad4Toast?.(t("copypasta.note_save_error"), "error");
    }
  }
  newSave?.addEventListener("click", () => void saveNew());

  // v0.0.7 §1: Ctrl+Enter anywhere in the New modal saves. The
  // textarea's own editorKeyHandler owns Ctrl+Enter when the
  // caret is in the content box (it calls saveNew too), so this
  // handler skips that target — otherwise a note would save twice.
  // This one covers the title field, the upload pane and the
  // upload-area button, where no handler existed before: Ctrl+Enter
  // did nothing for an uploaded or pasted file. saveNew(true) is
  // what makes Ctrl+Enter mean "upload AND close" for a file: from
  // idle it starts the upload and queues the close, and while the
  // upload is in flight it queues the close instead of abandoning
  // it (v0.0.6 toasted "Still uploading…" and dropped the save).
  // A click on the Save/Upload button still passes no queue flag,
  // so a clicked upload stops at "Ready" and waits for Done.
  newModal?.addEventListener("keydown", (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter" && ev.target !== newContent) {
      ev.preventDefault();
      void saveNew(true);
    }
  });

  const openNew = () => {
    resetNewModal();
    // v0.0.5: re-apply the stored preview pref on EVERY open —
    // the pref is read at init only, so without this the modal
    // shows whatever state it was left in, not what localStorage
    // says now (see applyPreviewPref).
    applyPreviewPref();
    openModal(newModal);
    // v0.0.34 §1 — DELIBERATE override of the v0.0.33 autofocus
    // sweep for THIS modal only: a new NOTE starts in the content
    // field, so the user types the note immediately and Ctrl+Enter
    // saves (Title defaults to the first line, so it needs no
    // typing first). The v0.0.33 `??` bug stays fixed — this is an
    // explicit if/else, not `??` — only the TARGET changed, from
    // Title to Contents. Other creation modals keep the sweep's
    // target: a file RENAME (openEdit, file branch) still focuses
    // its Title, and a note EDIT still focuses its Contents.
    window.setTimeout(() => {
      if (newContent) newContent.focus();
      else newTitle?.focus();
    }, 50);
  };
  newBtn?.addEventListener("click", openNew);
  titleEl?.addEventListener("click", () => location.reload());

  // Paste-to-attach (v0.0.3 §g) — "attach to the pending card and
  // upload on save": the pasted file becomes chosenFile in the New
  // modal's upload pane and only leaves the browser when the user
  // presses Upload or Ctrl+Enter (the existing XHR path in
  // saveNew; Ctrl+Enter also queues the close for when the upload
  // reaches Ready — see saveOnUploadReady). Nothing is uploaded
  // at paste time. A text draft is NOT discarded: the mode
  // switches directly (no discard prompt) and the textarea keeps
  // its text, so switching back to the Text Note tab restores it.
  const attachFileToNew = (f: File) => {
    if (newModal?.hidden ?? true) {
      resetNewModal();
      applyPreviewPref();
      openModal(newModal);
    }
    pickFile(f);
    setNewMode(true);
    window.Ad4Toast?.(t("copypasta.attached_file", { name: f.name }), "success");
    // v0.0.7 §1 — focus the Save/Done button, NOT the upload
    // area (the v0.0.6 bug: focus landed on the Upload button,
    // whose Enter/Space just re-opens the file picker). Done is
    // the affirmative end of this flow — the same button reads
    // "Upload" before the file is on the server and "Done" once
    // it is Ready — so the keyboard path after a paste is:
    // Ctrl+Enter uploads and closes, Enter on the focused button
    // starts the upload like a click. No extra click is needed
    // to finish the card.
    window.setTimeout(() => newSave?.focus(), 50);
  };

  /** Files from a ClipboardEvent, or [] for a plain-text paste
   *  (the caller then lets the default paste happen — it must NOT
   *  preventDefault when this returns []). */
  const pastedFiles = (ev: ClipboardEvent): PastedFileLike[] => {
    const dt = ev.clipboardData;
    if (!dt) return [];
    return extractPastedFiles(dt.files, dt.items);
  };

  newModal?.addEventListener("paste", (ev) => {
    const files = pastedFiles(ev);
    if (!files.length) return; // plain text: paste as normal
    ev.preventDefault();
    ev.stopPropagation();
    if (files.length > 1) window.Ad4Toast?.(t("copypasta.first_pasted_only"), "error");
    attachFileToNew(files[0] as unknown as File);
  });

  // Paste on the page itself (no modal open, not typing in a
  // field): a pasted file opens the New modal with it attached.
  // Pasting while typing somewhere is untouched — the check above
  // is what keeps a Ctrl+V into the title/content fields normal.
  document.addEventListener("paste", (ev) => {
    if (openModals.length > 0) return;
    const target = ev.target as HTMLElement | null;
    if (target?.closest?.("input, textarea, select, [contenteditable]")) return;
    const files = pastedFiles(ev);
    if (!files.length) return;
    ev.preventDefault();
    attachFileToNew(files[0] as unknown as File);
  });

  // --- Edit modal (same editor as New) ---
  const editTitle = $("cp-edit-title") as HTMLInputElement | null;
  const editLang = $("cp-edit-lang") as HTMLSelectElement | null;
  const editContent = $("cp-edit-content") as HTMLTextAreaElement | null;
  const editPreview = $("cp-edit-preview") as HTMLElement | null;
  const editSave = $("cp-edit-save") as HTMLButtonElement | null;
  let editingId: string | null = null;
  let editingOriginal = "";
  let editingTitleOriginal = "";
  // "note" | "file": files open the same modal as a rename (the
  // content textarea + language select are disabled — a file's bytes
  // cannot be edited here, and update_item ignores content for
  // files anyway). Set by openEdit, read by saveEdit.
  let editingKind = "note";

  const refreshEditPreview = () => {
    if (!editContent || !editPreview || !editLang) return;
    const lang = detectLanguage(editContent.value);
    if (LANGS.includes(lang)) editLang.value = lang;
    editPreview.innerHTML = highlight(editContent.value.slice(0, 2000), highlightLang(lang));
  };
  editContent?.addEventListener("input", refreshEditPreview);
  editLang?.addEventListener("change", () => {
    if (editPreview && editContent && editLang) {
      editPreview.innerHTML = highlight(editContent.value.slice(0, 2000), highlightLang(editLang.value));
    }
  });
  if (editContent) {
    editContent.addEventListener("keydown", editorKeyHandler(editContent, () => editLang?.value || "plaintext", () => void saveEdit()));
  }

  async function openEdit(id: string) {
    if (!list) return;
    editingId = id;
    const card = list.querySelector<HTMLElement>(`.cp-item[data-cp-id="${CSS.escape(id)}"]`);
    editingKind = card?.dataset.cpKind || "note";
    // v0.0.3 §a: a file card's Edit button renames it. The content
    // endpoint for a file returns bytes, not JSON, so there is no
    // content to fetch — the title comes from the card itself.
    if (editingKind === "file") {
      editingOriginal = "";
      const title = card?.dataset.cpTitle || "";
      editingTitleOriginal = title;
      if (editTitle) editTitle.value = title;
      if (editContent) {
        editContent.value = "";
        editContent.disabled = true;
        editContent.placeholder = t("copypasta.files_rename_only");
      }
      if (editLang) editLang.disabled = true;
      // v0.0.5: the old code forced editPreview.hidden = true
      // here, bypassing the stored pref — so with
      // cp_preview="show" the preview hid while its toggle still
      // read "Hide preview" / aria-expanded=true. Clear any stale
      // preview text (a file has no preview content; the :empty
      // rule hides it anyway) and apply the pref like every other
      // open, so label and state always agree.
      if (editPreview) editPreview.innerHTML = "";
      applyPreviewPref();
      openModal(editModal);
      window.setTimeout(() => editTitle?.focus(), 50);
      return;
    }
    try {
      const r = await fetch(`/api/copypasta/${encodeURIComponent(id)}/content`);
      if (!r.ok) throw new Error("not found");
      const d = await r.json();
      const content = (d.content as string) ?? "";
      editingOriginal = content;
      if (editTitle) {
        editTitle.value = (d.title as string) || card?.dataset.cpTitle || "";
      }
      editingTitleOriginal = editTitle?.value || "";
      if (editContent) {
        editContent.value = content;
        editContent.disabled = false;
        editContent.placeholder = "";
      }
      if (editLang) editLang.disabled = false;
      const lang = detectLanguage(content);
      if (editLang && LANGS.includes(lang)) editLang.value = lang;
      refreshEditPreview();
      applyPreviewPref();
      openModal(editModal);
      window.setTimeout(() => editContent?.focus(), 50);
    } catch {
      window.Ad4Toast?.(t("copypasta.load_note_failed"), "error");
    }
  }
  const hasEditDraft = () =>
    editingId !== null &&
    ((editContent?.value ?? "") !== editingOriginal || (editTitle?.value ?? "") !== editingTitleOriginal);
  async function saveEdit() {
    if (!editingId) return;
    // Notes need content; a file rename only needs a changed title.
    if (editingKind === "file") {
      if (!(editTitle?.value.trim()) || editTitle.value.trim() === editingTitleOriginal) return;
    } else if (!editContent?.value.trim()) {
      return;
    }
    const body = new URLSearchParams({
      title: editTitle?.value.trim() || "",
      content: editingKind === "file" ? "" : editContent?.value || "",
      language: editingKind === "file" ? "" : editLang?.value || detectLanguage(editContent?.value || ""),
    });
    try {
      const r = await fetch(`/copypasta/${encodeURIComponent(editingId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      window.Ad4Toast?.(t("copypasta.changes_saved"), "success");
      // v0.0.40: edits are undoable now — land on the `?undo=`
      // URL the 303 points at, like the create path above.
      if (r.url && r.url.includes("undo=")) location.assign(r.url);
      else location.reload();
    } catch {
      window.Ad4Toast?.(t("copypasta.edit_save_error"), "error");
    }
  }
  editSave?.addEventListener("click", () => void saveEdit());

  // v0.0.6 §upload: Ctrl+Enter anywhere in the Edit modal saves —
  // same split as the New modal (the textarea's handler owns the
  // content box; this one covers the title field). It also fixes
  // file renames, where the content box is disabled and the old
  // textarea-only handler could never fire.
  editModal?.addEventListener("keydown", (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter" && ev.target !== editContent) {
      ev.preventDefault();
      void saveEdit();
    }
  });

  // Paste-to-attach in the Edit modal (v0.0.3 §g): a file cannot be
  // attached to the note being edited, so it starts a NEW card
  // instead — but never at the cost of the edit in progress. With
  // unsaved changes the paste is refused with a toast (the user
  // saves or discards first, then pastes again); without changes
  // the Edit modal closes and the New modal opens with the file.
  editModal?.addEventListener("paste", (ev) => {
    const files = pastedFiles(ev);
    if (!files.length) return; // plain text: paste as normal
    ev.preventDefault();
    ev.stopPropagation();
    if (hasEditDraft()) {
      window.Ad4Toast?.(t("copypasta.save_edit_first"), "error");
      return;
    }
    editingId = null;
    closeModal(editModal);
    attachFileToNew(files[0] as unknown as File);
  });

  // ---------- preview toggle (v0.0.3 §d, v0.0.5) ----------
  // The code preview in both modals is collapsed by default. The
  // toggle persists per browser in localStorage "cp_preview"
  // ("show" | "hide"); a private-mode failure just means the
  // choice does not persist.
  // v0.0.5: previewShown used to be read ONCE, at init, and
  // applyPreviewPref() ran once at init — openNew() never
  // re-applied it, so a pref changed after load (another tab, a
  // cleared store) was ignored on reopen, and the file branch of
  // openEdit() forced the preview hidden behind the toggle's
  // back. Now applyPreviewPref() re-reads localStorage on every
  // call and runs on EVERY modal open (openNew, attachFileToNew,
  // both openEdit branches), so the preview, the toggle label and
  // aria-expanded always reflect the stored pref on open. The
  // rule: hidden on every fresh open UNLESS the stored pref is
  // "show" — a fresh browser / cleared storage shows it hidden.
  const newPreviewToggle = $("cp-new-preview-toggle") as HTMLButtonElement | null;
  const editPreviewToggle = $("cp-edit-preview-toggle") as HTMLButtonElement | null;
  let previewShown = false;
  try {
    previewShown = localStorage.getItem("cp_preview") === "show";
  } catch {
    previewShown = false;
  }
  const applyPreviewPref = () => {
    // Re-read the stored pref every time: the value may have
    // changed since init. On a storage failure (private mode)
    // keep the in-memory choice — flipPreviewPref already set it.
    try {
      previewShown = localStorage.getItem("cp_preview") === "show";
    } catch {
      /* private mode — keep the in-memory choice */
    }
    if (newPreview) newPreview.hidden = !previewShown;
    if (editPreview) editPreview.hidden = !previewShown;
    const label = previewShown ? t("copypasta.hide_preview") : t("copypasta.show_preview");
    if (newPreviewToggle) {
      newPreviewToggle.textContent = label;
      newPreviewToggle.setAttribute("aria-expanded", String(previewShown));
    }
    if (editPreviewToggle) {
      editPreviewToggle.textContent = label;
      editPreviewToggle.setAttribute("aria-expanded", String(previewShown));
    }
  };
  const flipPreviewPref = () => {
    previewShown = !previewShown;
    try {
      localStorage.setItem("cp_preview", previewShown ? "show" : "hide");
    } catch {
      /* private mode — the choice just doesn't persist */
    }
    applyPreviewPref();
  };
  newPreviewToggle?.addEventListener("click", flipPreviewPref);
  editPreviewToggle?.addEventListener("click", flipPreviewPref);
  applyPreviewPref();

  // --- Delete confirm (shows the note content) ---
  const deleteName = $("cp-delete-name");
  const deleteContent = $("cp-delete-content");
  const deleteConfirmBtn = $("cp-delete-confirm") as HTMLButtonElement | null;
  // v0.0.30 §protected-delete — the SECOND confirm modal (its
  // markup is in copypasta.rs, next to the delete modal). What is
  // waiting behind it: "single" (one card) or "all" (delete-all),
  // or null when it is not armed. Cancelling it — ✕, Cancel,
  // backdrop, Esc — clears the pending delete, so the item
  // survives; only its own confirm button carries it out.
  const deleteProtectedModal = $("cp-delete-protected-modal");
  const deleteProtectedText = $("cp-delete-protected-text");
  const deleteProtectedConfirmBtn = $("cp-delete-protected-confirm") as HTMLButtonElement | null;
  let protectedPending: "single" | "all" | null = null;
  let deletingId: string | null = null;
  let deletingTitle = "";
  let deletingProtected = false;
  async function performDelete(): Promise<boolean> {
    if (!deletingId) return false;
    // v0.0.30 §undo-delete: the delete answers 303 to
    // /copypasta?undo=<token>&undo_label=<title> — fetch follows
    // the redirect, so `r.url` IS that landing URL. Navigate to it
    // (instead of a bare reload) and app.ts's init shows the Undo
    // toast there. Without a token in the URL, reload as before.
    const { ok, finalUrl } = await postDelete(`/copypasta/${deletingId}/delete`);
    if (ok) {
      if (finalUrl && finalUrl.includes("undo=")) location.assign(finalUrl);
      else location.reload();
    }
    return ok;
  }
  async function performDeleteAll(): Promise<boolean> {
    const { ok, finalUrl } = await postDelete("/copypasta/remove-all");
    if (ok) {
      if (finalUrl && finalUrl.includes("undo=")) location.assign(finalUrl);
      else location.reload();
    }
    return ok;
  }
  async function openDelete(id: string) {
    if (!list) return;
    deletingId = id;
    const card = list.querySelector<HTMLElement>(`.cp-item[data-cp-id="${CSS.escape(id)}"]`);
    const kind = card?.dataset.cpKind || "note";
    const title = card?.dataset.cpTitle || id;
    deletingTitle = title;
    // No backend change needed to know this: the server renders
    // the protected-card class (and the live-update path toggles
    // it), so the card itself says whether it is protected.
    deletingProtected = card?.classList.contains("protected-card") ?? false;
    if (deleteName) deleteName.textContent = title;
    if (deleteContent) {
      if (kind === "note") {
        try {
          const r = await fetch(`/api/copypasta/${encodeURIComponent(id)}/content`);
          const d = await r.json();
          const text = (d.content as string) ?? "";
          deleteContent.textContent =
            text.length > MAX_PREVIEW_CHARS ? text.slice(0, MAX_PREVIEW_CHARS) + "..." : text;
        } catch {
          deleteContent.textContent = t("copypasta.could_not_load");
        }
      } else {
        deleteContent.textContent = t("copypasta.file_prefix", { title });
      }
    }
    openModal(deleteModal);
  }
  // First confirm. A protected card does NOT delete here: the
  // first modal closes and the protection-specific second modal
  // opens instead (its confirm does the delete). An unprotected
  // card deletes straight away — no extra friction.
  deleteConfirmBtn?.addEventListener("click", async () => {
    if (!deletingId) return;
    if (deletingProtected) {
      if (deleteProtectedText) {
        deleteProtectedText.textContent = t("ui.delete_protected_msg", { name: deletingTitle });
      }
      protectedPending = "single";
      closeModal(deleteModal);
      openModal(deleteProtectedModal);
      return;
    }
    await performDelete();
  });
  // The second confirm's button: carry out whatever is pending.
  // On failure the modal stays open (the toast says why); on
  // success the page reloads, so there is nothing to close.
  deleteProtectedConfirmBtn?.addEventListener("click", async () => {
    if (protectedPending === "all") {
      if (await performDeleteAll()) protectedPending = null;
    } else if (protectedPending === "single") {
      if (await performDelete()) protectedPending = null;
    }
  });

  // --- Delete-all confirm ---
  const deleteAllCount = $("cp-delete-all-count");
  const deleteAllConfirmBtn = $("cp-delete-all-confirm") as HTMLButtonElement | null;
  const openDeleteAll = () => {
    if (deleteAllCount) deleteAllCount.textContent = String(visibleCards().length);
    openModal(deleteAllModal);
  };
  deleteAllBtn?.addEventListener("click", openDeleteAll);
  deleteAllConfirmBtn?.addEventListener("click", async () => {
    // Delete-all can sweep up protected cards too, so when any
    // visible card is protected it gets the same second modal —
    // naming how many protected items are in the sweep — instead
    // of deleting them on the first confirm alone.
    const nProtected = visibleCards().filter((c) => c.classList.contains("protected-card")).length;
    if (nProtected > 0) {
      if (deleteProtectedText) {
        deleteProtectedText.textContent = t("copypasta.delete_all_protected", { count: String(visibleCards().length), n: String(nProtected), verb: t(nProtected === 1 ? "copypasta.verb_is" : "copypasta.verb_are") });
      }
      protectedPending = "all";
      closeModal(deleteAllModal);
      openModal(deleteProtectedModal);
      return;
    }
    await performDeleteAll();
  });

  // --- Help modal ---
  helpBtn?.addEventListener("click", () => openModal(helpModal));
  copyRecentBtn?.addEventListener("click", copyRecent);

  // --- Dirty guard (discard prompt) ---
  const discardTitle = $("cp-discard-title");
  const discardText = $("cp-discard-text");
  const discardConfirmBtn = $("cp-discard-confirm") as HTMLButtonElement | null;
  const discardKeepBtn = $("cp-discard-keep") as HTMLButtonElement | null;
  function openDiscard(target: string, title: string, text: string, confirmLabel: string) {
    discardTarget = target;
    if (discardTitle) discardTitle.textContent = title;
    if (discardText) discardText.textContent = text;
    if (discardConfirmBtn) {
      const label = discardConfirmBtn.querySelector("span:last-child");
      if (label) label.textContent = confirmLabel;
      else discardConfirmBtn.textContent = confirmLabel;
    }
    openModal(discardModal);
  }
  function finalizeDiscard() {
    const target = discardTarget;
    discardTarget = null;
    closeModal(discardModal);
    if (target === "new") {
      resetNewModal();
      closeModal(newModal);
      newBtn?.focus();
    } else if (target === "edit") {
      editingId = null;
      closeModal(editModal);
      newBtn?.focus();
    } else if (target === "help") {
      closeModal(helpModal);
      newBtn?.focus();
    } else if (target === "switch-to-text") {
      setNewMode(false);
    } else if (target === "switch-to-upload") {
      setNewMode(true);
    }
  }
  discardConfirmBtn?.addEventListener("click", finalizeDiscard);
  discardKeepBtn?.addEventListener("click", () => {
    discardTarget = null;
    closeModal(discardModal);
  });

  function requestClose(name: string) {
    if (name === "new") {
      if (isUploading) {
        window.Ad4Toast?.(t("copypasta.wait_upload"), "error");
        return;
      }
      // v0.0.6 §upload: once the upload is Ready the file is
      // already saved on the server — closing discards nothing,
      // so no discard prompt (the draft is the uploaded file).
      if (uploadState === "ready") {
        resetNewModal();
        closeModal(newModal);
        newBtn?.focus();
        return;
      }
      if (hasNewDraft()) {
        openDiscard("new", t("copypasta.discard_changes_title"), t("copypasta.discard_changes_msg"), t("copypasta.discard_changes"));
      } else {
        resetNewModal();
        closeModal(newModal);
        newBtn?.focus();
      }
    } else if (name === "edit") {
      if (hasEditDraft()) {
        openDiscard("edit", t("copypasta.discard_changes_title"), t("copypasta.discard_changes_msg"), t("copypasta.discard_changes"));
      } else {
        editingId = null;
        closeModal(editModal);
        newBtn?.focus();
      }
    } else if (name === "help") {
      closeModal(helpModal);
      newBtn?.focus();
    } else if (name === "lightbox") {
      // v0.0.4 §image: no dirty state — Esc / ✕ / backdrop all
      // close it outright. The <img> src is left in place (the
      // next open overwrites it); nothing to reset.
      closeModal(lightboxModal);
      newBtn?.focus();
    } else if (name === "palette") {
      closeModal(paletteEl);
      newBtn?.focus();
    } else if (name === "delete") {
      deletingId = null;
      deletingTitle = "";
      deletingProtected = false;
      closeModal(deleteModal);
      newBtn?.focus();
    } else if (name === "delete-protected") {
      // Cancelling the second confirm saves the item: the pending
      // delete is dropped, never carried out.
      protectedPending = null;
      deletingId = null;
      deletingTitle = "";
      deletingProtected = false;
      closeModal(deleteProtectedModal);
      newBtn?.focus();
    } else if (name === "delete-all") {
      closeModal(deleteAllModal);
      newBtn?.focus();
    }
  }
  document.querySelectorAll<HTMLElement>("[data-cp-close]").forEach((btn) => {
    btn.addEventListener("click", () => requestClose(btn.dataset.cpClose || ""));
  });

  // ---------- command palette (v0.0.3 §e) ----------
  // Ctrl+Shift+P, from anywhere on the page (or from inside an
  // editor). A small modal listing every editor trick plus the page
  // shortcuts; type to filter, ArrowUp/Down to move, Enter to run,
  // Esc to close. Built once, lazily — the page never pays for it
  // until it is opened. Editor commands run against the active
  // editor and hand focus back to it; page commands close the
  // palette and run as if their key had been pressed.
  interface PaletteCommand {
    id: string;
    label: string;
    hint: string;
    kind: "editor" | "page";
    run: () => void;
  }
  let paletteEl: HTMLElement | null = null;
  let paletteInput: HTMLInputElement | null = null;
  let paletteList: HTMLElement | null = null;
  let paletteCommands: PaletteCommand[] = [];
  let paletteShown: PaletteCommand[] = [];
  let paletteSel = 0;

  /** The textarea the tricks should act on: the open editor modal's
   *  field, else whichever editor field has focus. Null on the bare
   *  page — editor commands then toast "open a note first" instead
   *  of running on nothing. */
  const activeEditor = (): HTMLTextAreaElement | null => {
    if (editModal && !editModal.hidden && editContent && !editContent.disabled) return editContent;
    if (newModal && !newModal.hidden && !isUploadMode && newContent) return newContent;
    const a = document.activeElement;
    if (a === newContent || a === editContent) return a as HTMLTextAreaElement;
    return null;
  };
  /** Apply a pure trick to the active editor (or toast when there is none). */
  const withEditor = (fn: (s: TextState) => TextState) => () => {
    const ta = activeEditor();
    if (!ta) {
      window.Ad4Toast?.(t("copypasta.open_note_first"), "error");
      return;
    }
    applyEdit(ta, fn({ value: ta.value, selectionStart: ta.selectionStart ?? 0, selectionEnd: ta.selectionEnd ?? 0 }));
  };
  const editorLang = (): string => {
    if (activeEditor() === editContent) return editLang?.value || "plaintext";
    return newLang?.value || "plaintext";
  };

  function buildPaletteCommands(): PaletteCommand[] {
    return [
      { id: "dup-down", label: t("copypasta.cmd_dup_down"), hint: "Alt+Shift+↓", kind: "editor", run: withEditor((s) => duplicateLine(s, "down")) },
      { id: "dup-up", label: t("copypasta.cmd_dup_up"), hint: "Alt+Shift+↑", kind: "editor", run: withEditor((s) => duplicateLine(s, "up")) },
      { id: "move-down", label: t("copypasta.cmd_move_down"), hint: "Alt+↓", kind: "editor", run: withEditor((s) => moveLine(s, "down")) },
      { id: "move-up", label: t("copypasta.cmd_move_up"), hint: "Alt+↑", kind: "editor", run: withEditor((s) => moveLine(s, "up")) },
      { id: "del-line", label: t("copypasta.cmd_delete_line"), hint: "Ctrl+Shift+K", kind: "editor", run: withEditor(deleteLine) },
      { id: "comment", label: t("copypasta.cmd_comment"), hint: "Ctrl+/", kind: "editor", run: withEditor((s) => toggleLineComment(s, editorLang())) },
      { id: "indent", label: t("copypasta.cmd_indent"), hint: "Tab", kind: "editor", run: withEditor((s) => indentSelection(s, false)) },
      { id: "outdent", label: t("copypasta.cmd_outdent"), hint: "Shift+Tab", kind: "editor", run: withEditor((s) => indentSelection(s, true)) },
      { id: "new", label: t("copypasta.cmd_new"), hint: "n", kind: "page", run: () => openNew() },
      { id: "copy-recent", label: t("copypasta.cmd_copy_recent"), hint: "c", kind: "page", run: () => copyRecent() },
      { id: "copy-sel", label: t("copypasta.cmd_copy_sel"), hint: "c", kind: "page", run: () => copyKey() },
      { id: "view", label: t("copypasta.cmd_view"), hint: "", kind: "page", run: () => viewBtn?.click() },
      { id: "help", label: t("copypasta.cmd_help"), hint: "?", kind: "page", run: () => openModal(helpModal) },
      { id: "delete-all", label: t("copypasta.cmd_delete_all"), hint: "d", kind: "page", run: () => openDeleteAll() },
    ];
  }

  function renderPalette() {
    if (!paletteList || !paletteInput) return;
    const q = paletteInput.value.trim().toLowerCase();
    paletteShown = paletteCommands.filter(
      (c) => !q || c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q),
    );
    if (paletteSel >= paletteShown.length) paletteSel = Math.max(0, paletteShown.length - 1);
    paletteList.textContent = "";
    paletteShown.forEach((c, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `cp-palette-item${i === paletteSel ? " active" : ""}`;
      b.textContent = c.hint ? `${c.label}  —  ${c.hint}` : c.label;
      b.addEventListener("click", () => runPaletteCommand(c));
      b.addEventListener("mouseenter", () => {
        paletteSel = i;
        renderPalette();
      });
      paletteList?.append(b);
    });
    if (!paletteShown.length) {
      const p = document.createElement("div");
      p.className = "muted";
      p.textContent = t("copypasta.no_matching_command");
      paletteList.append(p);
    }
  }

  function ensurePalette() {
    if (paletteEl) return;
    const overlay = document.createElement("div");
    overlay.className = "cp-overlay";
    overlay.id = "cp-palette-modal";
    overlay.hidden = true;
    const modal = document.createElement("div");
    modal.className = "cp-modal cp-modal-small";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-label", t("copypasta.command_palette"));
    const head = document.createElement("div");
    head.className = "cp-modal-head";
    const title = document.createElement("h2");
    title.textContent = t("copypasta.command_palette");
    const close = document.createElement("button");
    close.type = "button";
    close.className = "cp-icon-btn";
    close.setAttribute("aria-label", t("copypasta.close_palette"));
    close.textContent = "✕";
    head.append(title, close);
    const body = document.createElement("div");
    body.className = "cp-modal-body";
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = t("copypasta.filter_commands_placeholder");
    input.setAttribute("aria-label", t("copypasta.filter_commands"));
    input.autocomplete = "off";
    const list = document.createElement("div");
    list.className = "cp-palette-list";
    body.append(input, list);
    const foot = document.createElement("div");
    foot.className = "cp-modal-foot";
    const hint = document.createElement("span");
    hint.className = "muted";
    hint.textContent = t("copypasta.palette_hint");
    foot.append(hint);
    modal.append(head, body, foot);
    overlay.append(modal);
    document.body.append(overlay);
    // v0.0.4 §2: the palette modal is built dynamically, so the
    // load-time wiring above never sees it — wire it here, same
    // guarded call (makeDraggable + makeResizable are idempotent,
    // and ensurePalette only runs once anyway).
    if (window.Ad4Modal) {
      window.Ad4Modal.makeDraggable(modal, ".cp-modal-head");
      window.Ad4Modal.makeResizable(modal);
    }
    paletteEl = overlay;
    paletteInput = input;
    paletteList = list;
    input.addEventListener("input", () => {
      paletteSel = 0;
      renderPalette();
    });
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        paletteSel = Math.min(paletteShown.length - 1, paletteSel + 1);
        renderPalette();
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        paletteSel = Math.max(0, paletteSel - 1);
        renderPalette();
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        const c = paletteShown[paletteSel];
        if (c) runPaletteCommand(c);
      }
    });
    close.addEventListener("click", () => closePalette());
    overlay.addEventListener("mousedown", (ev) => {
      if (ev.target === overlay) closePalette();
    });
  }

  function openPalette() {
    ensurePalette();
    paletteCommands = buildPaletteCommands();
    paletteSel = 0;
    if (paletteInput) paletteInput.value = "";
    renderPalette();
    openModal(paletteEl);
    window.setTimeout(() => paletteInput?.focus(), 0);
  }

  function closePalette() {
    if (paletteEl) closeModal(paletteEl);
  }

  function runPaletteCommand(c: PaletteCommand) {
    const wasEditor = c.kind === "editor";
    closePalette();
    c.run();
    // Editor tricks run against the textarea underneath: hand focus
    // back to it so the user can keep typing (and hit the trick
    // again). Page commands manage their own focus.
    if (wasEditor) activeEditor()?.focus();
  }

  // ---------- live updates (SSE, v0.0.6) ----------
  // One EventSource per open CopyPasta page, on
  // GET /api/copypasta/events (backend/src/events.rs). Events are
  // applied IN PLACE — no full reload — and the server publishes
  // them after its store write, so a mutation still works exactly
  // as before when the stream is down (the page just doesn't
  // learn about other tabs' changes until it reloads).
  //
  // Design (see events.rs for the server half):
  //   * created → build the card client-side (buildLiveCard) and
  //     insert it in the current sort order (favourites first,
  //     newest first), in the current filter/view, with a toast
  //     "New card: <title>". A note's preview text is fetched
  //     from the existing content endpoint — the event carries
  //     metadata only, never note content.
  //   * updated → rebuild that card in place (replaceWith).
  //   * deleted → remove the card.
  //   * favorite / protect → update that card's classes via the
  //     same applyCardFavState / applyCardProtectState the local
  //     toggle uses.
  //   * deleted-all / cleaned / resync → re-fetch the full list
  //     once (resyncLive), because the client cannot know which
  //     cards vanished from a bare event.
  //   * Reconnect: EventSource reconnects on its own; the first
  //     open after a drop re-fetches the full list once, then
  //     deltas resume. There is no history replay beyond that.
  //   * Echo dedupe: the server broadcasts to the sender too.
  //     A local mutation marks itself (markLocalLive, currently
  //     the favourite toggle — the only local mutation that does
  //     not reload the page); an event with the same type+id
  //     inside 10 s is skipped. Re-applying a favourite echo
  //     would be idempotent anyway — the marker also stops a
  //     duplicate "New card" toast.
  //   * Failure is silent: an EventSource error never toasts.
  //     The only signal is the "Live updates on/off" badge in
  //     the instructions section (#cp-live-badge).
  //   * Limits, stated plainly: a live-built card is built from
  //     the event + a content fetch, so it is functional but not
  //     byte-identical to the server card — its note preview is
  //     plain (the event carries no language, so no syntax
  //     colours until the next navigation) and a file card shows
  //     no size in the foot. The next full navigation renders
  //     the canonical server card.
  interface LiveEvent {
    type: string;
    id?: string;
    title?: string;
    kind?: string;
    filename?: string;
    created_at?: string;
    favorite?: boolean;
    protected?: boolean;
    by?: string;
    removed?: number;
  }
  const liveBadge = $("cp-live-badge");
  const setLiveBadge = (on: boolean) => {
    if (!liveBadge) return;
    liveBadge.textContent = on ? t("copypasta.live_on") : t("copypasta.live_off");
    liveBadge.title = on
      ? t("copypasta.live_on_title")
      : t("copypasta.live_off_title");
  };
  // "Just applied" markers: `${type}:${id}` → Date.now().
  const liveEcho = new Map<string, number>();
  const LIVE_ECHO_MS = 10_000;
  const markLocalLive = (type: string, id: string) => {
    liveEcho.set(`${type}:${id}`, Date.now());
  };
  const isLiveEcho = (type: string, id: string) => {
    const at = liveEcho.get(`${type}:${id}`);
    return at !== undefined && Date.now() - at < LIVE_ECHO_MS;
  };

  const escHtml = (s: string): string =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const liveTs = (iso: string): string => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getUTCFullYear()}/${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
  };

  const liveIsImage = (filename: string): boolean => /\.(png|jpe?g|gif|webp|svg)$/i.test(filename);

  /** Build a card element for a live-created/updated item, close
   *  to the server rendering in copypasta.rs (same classes, data
   *  attributes and seven action buttons, so the delegated list
   *  handlers work on it unchanged). `content` is a note's text
   *  (null for files — files have no preview text). */
  function buildLiveCard(ev: LiveEvent, content: string | null): HTMLElement {
    const isFile = ev.kind === "file";
    const id = ev.id || "";
    const title = ev.title || ev.filename || id || t("copypasta.item_fallback");
    const name = isFile ? ev.filename || title : title;
    const fav = !!ev.favorite;
    const prot = !!ev.protected;
    const article = document.createElement("article");
    article.className = `cp-item${fav ? " favorite-card" : ""}${prot ? " protected-card" : ""}`;
    article.tabIndex = 0;
    article.dataset.cpId = id;
    article.dataset.cpKind = isFile ? "file" : "note";
    article.dataset.cpCreated = ev.created_at || "";
    article.dataset.cpTitle = title;
    article.dataset.cpLang = "";
    article.dataset.cpFilename = ev.filename || "";
    // The protect button only exists for editors (the server only
    // renders it when the viewer can edit) — mirror whatever this
    // page already shows, instead of guessing the role.
    const canProtect = !!list?.querySelector("[data-cp-protect]");
    const trunc = name.length > 25 ? `${name.slice(0, 22)}…` : name;
    const fileLabel = (() => {
      const ext = (ev.filename || "").split(".").pop() || "";
      return ext && ext !== ev.filename ? ext.toUpperCase() : "FILE";
    })();
    const created = ev.created_at || "";
    article.innerHTML =
      `<div class="cp-head">` +
      `<span class="cp-type">${cpIconSpanHtml(isFile ? "description" : "edit_note")}` +
      `<span class="cp-name" title="${escHtml(name)}">${escHtml(trunc)}</span></span>` +
      `<span class="cp-actions">` +
      `<button class="cp-card-btn${fav ? " is-favorite" : ""}" type="button" data-cp-fav="${escHtml(id)}" title="${fav ? t("copypasta.unfavorite_title") : t("copypasta.favorite_title")}" aria-label="${fav ? t("copypasta.remove_favorite") : t("copypasta.add_favorite")}" aria-pressed="${fav}">${cpIconSpanHtml(fav ? "star" : "star_border")}</button>` +
      (canProtect
        ? `<button class="cp-card-btn${prot ? " is-protected" : ""}" type="button" data-cp-protect="${escHtml(id)}" title="${prot ? t("copypasta.unprotect_title") : t("copypasta.protect_title")}" aria-label="${prot ? t("copypasta.unprotect_item") : t("copypasta.protect_item")}" aria-pressed="${prot}">${cpIconSpanHtml(prot ? "lock" : "lock_open")}</button>`
        : "") +
      `<a class="cp-card-btn" data-cp-open="${escHtml(id)}" href="${isFile ? `/copypasta/files/${encodeURIComponent(id)}` : `/api/copypasta/${encodeURIComponent(id)}/content`}" target="_blank" rel="noopener noreferrer" title="${t("copypasta.open_in_new_tab")}" aria-label="${t("copypasta.open_in_new_tab")}">${cpIconSpanHtml("external-link")}</a>` +
      `<button class="cp-card-btn" type="button" data-cp-copy="${escHtml(id)}" title="${t("copypasta.copy_content")}" aria-label="${t("copypasta.copy_content")}">${cpIconSpanHtml("copy")}</button>` +
      `<button class="cp-card-btn" type="button" data-cp-edit="${escHtml(id)}" title="${isFile ? t("copypasta.rename_file") : t("copypasta.edit_content")}" aria-label="${isFile ? t("copypasta.rename_file") : t("copypasta.edit_content")}">${cpIconSpanHtml("pencil")}</button>` +
      (isFile
        ? `<a class="cp-card-btn" href="/copypasta/files/${encodeURIComponent(id)}" download title="${t("copypasta.download_file")}" aria-label="${t("copypasta.download_file")}">${cpIconSpanHtml("download")}</a>`
        : `<button class="cp-card-btn" type="button" data-cp-download="${escHtml(id)}" title="${t("copypasta.download_content")}" aria-label="${t("copypasta.download_content")}">${cpIconSpanHtml("download")}</button>`) +
      `<button class="cp-card-btn" type="button" data-cp-duplicate="${escHtml(id)}" title="${t("copypasta.duplicate_title")}" aria-label="${t("copypasta.duplicate_item")}">${cpIconSpanHtml("copy")}</button>` +
      `<button class="cp-card-btn" type="button" data-cp-delete="${escHtml(id)}" title="${t("copypasta.delete")}" aria-label="${t("copypasta.delete")}">${cpIconSpanHtml("trash-2")}</button>` +
      `</span></div>` +
      (fav
        ? `<div class="cp-fav-line" title="${t("copypasta.fav_line_title")}">${cpIconSpanHtml("shield-check")}<span>${t("copypasta.fav_line")}</span></div>`
        : "") +
      (isFile
        ? `<div class="cp-file">${liveIsImage(ev.filename || "") ? `<img class="cp-file-img" src="/copypasta/files/${encodeURIComponent(id)}?inline=1" alt="${escHtml(ev.filename || "")}" loading="lazy">` : ""}<span class="cp-filetype" title="${escHtml(ev.filename || "")}">${escHtml(fileLabel)}</span></div>`
        : `<pre class="cp-preview" data-cp-lang="" title="${escHtml(content ?? "")}"><code></code></pre>`) +
      `<div class="cp-foot"><span class="cp-info">${cpIconSpanHtml("clock")}<time datetime="${escHtml(created)}">${escHtml(created ? liveTs(created) : "")}</time></span>` +
      (prot ? `<span class="cp-info cp-protected-tag">${t("copypasta.protected_tag")}</span>` : "") +
      `</div>`;
    // The note preview, highlighted like the server cards (plain
    // when the language is unknown — see the limits note above).
    if (!isFile && content !== null) {
      const pre = article.querySelector(".cp-preview");
      const code = pre?.querySelector("code") as HTMLElement | null;
      const target = code ?? pre;
      if (target) target.innerHTML = highlightCardPreview(content.slice(0, MAX_PREVIEW_CHARS), "");
    }
    return article;
  }

  /** Insert a live card in the list's sort order (favourites
   *  first, newest first within each group) — a plain prepend
   *  would put a new note above the favourites. */
  function insertLiveCard(el: HTMLElement, fav: boolean, createdAt: string) {
    if (!list) return;
    const cards = visibleCards();
    for (const c of cards) {
      const cFav = c.classList.contains("favorite-card");
      const cCreated = c.dataset.cpCreated || "";
      if (fav && !cFav) {
        list.insertBefore(el, c);
        return;
      }
      if (fav && cFav && createdAt > cCreated) {
        list.insertBefore(el, c);
        return;
      }
      if (!fav && !cFav && createdAt > cCreated) {
        list.insertBefore(el, c);
        return;
      }
    }
    list.append(el);
  }

  /** Fetch a note's text for a live card's preview (files have
   *  none — the card renders from the event alone). */
  async function fetchLiveContent(id: string): Promise<string | null> {
    try {
      const r = await fetch(`/api/copypasta/${encodeURIComponent(id)}/content`);
      if (!r.ok) return "";
      const d = await r.json();
      return (d.content as string) ?? "";
    } catch {
      return "";
    }
  }

  /** Re-fetch the whole list once and swap it in (the resync
   *  path for reconnects, lagged subscribers, delete-all and
   *  clean-expired). The delegated list handlers live on #cp-list
   *  itself, so they survive the swap; the filter and the
   *  selection are re-applied to the fresh nodes. Silent on
   *  failure — a stale list until the next navigation beats a
   *  toast storm. */
  let liveResyncing = false;
  async function resyncLive(): Promise<void> {
    if (liveResyncing || !list) return;
    liveResyncing = true;
    try {
      const r = await fetch("/copypasta", { headers: { Accept: "text/html" } });
      if (!r.ok) return;
      const html = await r.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const fresh = doc.getElementById("cp-list");
      if (!fresh) return;
      const selId = selected?.dataset.cpId ?? null;
      list.innerHTML = fresh.innerHTML;
      list.querySelectorAll<HTMLElement>(".cp-preview").forEach((pre) => {
        const text = pre.textContent || "";
        if (!text) return;
        const code = pre.querySelector("code") as HTMLElement | null;
        const target = code ?? pre;
        target.innerHTML = highlightCardPreview(text, pre.dataset.cpLang || "");
      });
      applyFilter();
      if (selId) {
        const again = list.querySelector<HTMLElement>(`.cp-item[data-cp-id="${CSS.escape(selId)}"]`);
        select(again);
      } else {
        select(null);
      }
      // v0.0.31: the swap above replaces every card node — if one
      // of them was mid-copy-flash, put the flash back on the fresh
      // node (it still ends at the original 1s).
      reapplyCopyFlash();
    } catch {
      /* silent — see the note above */
    } finally {
      liveResyncing = false;
    }
  }

  /** Apply one live event in place. Unknown types are ignored. */
  async function applyLiveEvent(ev: LiveEvent): Promise<void> {
    if (!list) return;
    const type = ev.type;
    if (type === "resync" || type === "deleted-all" || type === "cleaned") {
      await resyncLive();
      return;
    }
    const id = ev.id || "";
    if (!id) return;
    if (isLiveEcho(type, id)) return;
    const existing = list.querySelector<HTMLElement>(`.cp-item[data-cp-id="${CSS.escape(id)}"]`);
    if (type === "created") {
      if (existing) return; // already here — a resync raced the event
      const content = ev.kind === "file" ? null : await fetchLiveContent(id);
      const card = buildLiveCard(ev, content);
      insertLiveCard(card, !!ev.favorite, ev.created_at || "");
      applyFilter();
      if (card.style.display !== "none" && ev.title) {
        window.Ad4Toast?.(t("copypasta.new_card_toast", { title: ev.title }), "success");
      }
      return;
    }
    if (!existing) {
      // An update for a card we never saw means we missed its
      // create — resync once to converge instead of guessing.
      if (type === "updated" || type === "favorite" || type === "protect") {
        await resyncLive();
      }
      return;
    }
    if (type === "deleted") {
      const wasSelected = selected === existing;
      existing.remove();
      if (wasSelected) select(null);
      return;
    }
    if (type === "favorite") {
      const btn = existing.querySelector<HTMLElement>("[data-cp-fav]");
      applyCardFavState(existing, btn, !!ev.favorite);
      return;
    }
    if (type === "protect") {
      const btn = existing.querySelector<HTMLElement>("[data-cp-protect]");
      applyCardProtectState(existing, btn, !!ev.protected);
      return;
    }
    if (type === "updated") {
      const content = ev.kind === "file" ? null : await fetchLiveContent(id);
      const wasSelected = selected === existing;
      const card = buildLiveCard(ev, content);
      existing.replaceWith(card);
      if (wasSelected) select(card);
      applyFilter();
      // v0.0.31: replaceWith swaps the node — restore a copy flash
      // that was running on the old one.
      reapplyCopyFlash();
      return;
    }
  }

  /** Open the stream. Called once, at load. EventSource
   *  reconnects on its own after an error; the first open after
   *  a drop resyncs once (liveHadConnection distinguishes the
   *  first connect from a reconnect). */
  let liveHadConnection = false;
  function startLiveUpdates() {
    if (typeof EventSource === "undefined") {
      setLiveBadge(false);
      return;
    }
    let es: EventSource;
    try {
      es = new EventSource("/api/copypasta/events");
    } catch {
      setLiveBadge(false);
      return;
    }
    es.onopen = () => {
      setLiveBadge(true);
      if (liveHadConnection) void resyncLive();
      liveHadConnection = true;
    };
    es.onmessage = (msg) => {
      try {
        void applyLiveEvent(JSON.parse(msg.data) as LiveEvent);
      } catch {
        /* a malformed event is ignored, never a toast */
      }
    };
    es.onerror = () => {
      // Silent: EventSource reconnects on its own; the badge is
      // the only signal, and it flips back on the next open.
      setLiveBadge(false);
    };
    window.addEventListener("pagehide", () => es.close());
  }

  if (typeof window !== "undefined") {
    (window as unknown as { __cpLive?: unknown }).__cpLive = {
      applyEvent: applyLiveEvent,
      markLocal: markLocalLive,
      isEcho: isLiveEcho,
      resync: resyncLive,
    };
  }
  startLiveUpdates();

  // ---------- keyboard ----------
  // Capture phase + stopPropagation: the global app.ts handler would
  // otherwise open the shortcuts modal on '?' (and swallow nothing
  // else we handle). Never fires while typing in a field, except
  // Esc (close topmost) and Alt+1/2 (tab switch in the New modal).
  document.addEventListener(
    "keydown",
    (ev) => {
      const target = ev.target as HTMLElement | null;
      const inField = !!target?.closest?.("input, textarea, select, [contenteditable]");

      if (ev.key === "Escape") {
        if (closeTopmost()) {
          ev.preventDefault();
          ev.stopPropagation();
        }
        return;
      }

      if (ev.altKey && (ev.key === "1" || ev.key === "2") && !newModal?.hidden) {
        ev.preventDefault();
        ev.stopPropagation();
        requestModeSwitch(ev.key === "1" ? "switch-to-text" : "switch-to-upload");
        return;
      }

      // Ctrl+Shift+P opens the command palette from anywhere on the
      // page. Inside an editor field the textarea's own handler
      // opens it instead (this handler returns early for fields
      // below), so the two never double-open.
      if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && ev.key.toLowerCase() === "p" && !inField) {
        ev.preventDefault();
        ev.stopPropagation();
        openPalette();
        return;
      }

      if (inField || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      // While one of our modals is open, single-letter shortcuts wait.
      if (openModals.length > 0) return;

      const key = ev.key.toLowerCase();
      let handled = true;
      switch (ev.key) {
        case "?":
          openModal(helpModal);
          break;
        case "ArrowDown":
          moveSelection(1);
          break;
        case "ArrowUp":
          moveSelection(-1);
          break;
        default:
          if (key === "c") copyKey();
          else if (key === "n") openNew();
          else if (key === "d") openDeleteAll();
          else if (key === "j") moveSelection(1);
          else if (key === "k") moveSelection(-1);
          else handled = false;
          break;
      }
      if (handled) {
        ev.preventDefault();
        ev.stopPropagation();
      }
    },
    true,
  );

  // Focus the New Item button on mount (Meteor does the same).
  window.setTimeout(() => newBtn?.focus(), 0);
})();








