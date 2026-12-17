

// Tiny syntax highlighter — no library, no new assets (v3.11 §2/§4).
//
// The workbench modal's code fields are colour-coded with this, and
// nothing else: it is a few regular expressions, a few kilobytes of
// JavaScript, and it runs on the code you are already editing —
// nothing is fetched, so the page stays as fast as it was. It is
// deliberately a *highlighter*, not a parser: it colours comments,
// strings, keywords, numbers, tags, attributes, selectors and
// properties, and it does not understand nesting, template-literal
// `${…}` interpolation, or any other language feature. That is the
// trade-off for zero dependencies — a real parser (highlight.js,
// Prism, CodeMirror) would be 30–200 KB of JavaScript for a feature
// that edits a few hundred lines at most.
//
// How it works: one combined regex per language, with one
// alternative per token kind, tried left to right at each position.
// Because the regex is greedy and left-to-right, a keyword inside a
// string never matches as a keyword (the string alternative eats
// the whole string first), and a string inside a comment never
// matches as a string (the comment alternative eats it first).
// Each match is HTML-escaped, then wrapped in a <span> with a
// token class; the gaps between matches are escaped as plain text.
// The token colours live in panels.css (.tok-kw, .tok-str, …).

const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Walk `code` with `re`; wrap each match in a span of the class
 *  `clsOf` returns (or leave it plain when it returns null). */
function tokenize(code: string, re: RegExp, clsOf: (m: RegExpExecArray) => string | null): string {
  let out = "";
  let last = 0;
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    if (m.index > last) out += esc(code.slice(last, m.index));
    const cls = clsOf(m);
    out += cls ? `<span class="${cls}">${esc(m[0])}</span>` : esc(m[0]);
    last = m.index + m[0].length;
    if (m[0].length === 0) re.lastIndex++;
  }
  out += esc(code.slice(last));
  return out;
}

// JavaScript: 1 = comment, 2 = string, 3 = keyword, 4 = builtin,
// 5 = number. The string alternative covers "...", '...' and
// `...` (template literals are treated as one string — the ${…}
// inside is not re-highlighted, on purpose).
const JS_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|\b(const|let|var|function|return|if|else|for|while|do|switch|case|default|break|continue|new|class|extends|import|export|from|typeof|instanceof|in|of|try|catch|finally|throw|async|await|yield|this|super|null|undefined|true|false|void|delete)\b|\b(console|document|window|Math|JSON|Array|Object|String|Number|Boolean|Promise|fetch|setTimeout|setInterval|parseInt|parseFloat|isNaN|require|module|exports|process|globalThis)\b|(\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)/g;

export function highlightJS(code: string): string {
  return tokenize(code, JS_RE, (m) => {
    if (m[1] !== undefined) return "tok-com";
    if (m[2] !== undefined) return "tok-str";
    if (m[3] !== undefined) return "tok-kw";
    if (m[4] !== undefined) return "tok-fn";
    if (m[5] !== undefined) return "tok-num";
    return null;
  });
}

// HTML: 1 = comment, 2 = tag, 3 = text. A tag is highlighted
// inside (tag name, attribute names, quoted values) by
// highlightTag; text between tags stays plain.
const HTML_RE = /(<!--[\s\S]*?-->)|(<\/?[a-zA-Z][\w-]*[^>]*\/?>)|([^<]+)/g;

function highlightTag(tag: string): string {
  // 1+2 = `<` + tag name, 3 = attribute name (followed by `=`),
  // 4 = quoted attribute value, 5 = closing `>` (or `/>`). The `<`
  // stays outside the tag-name span — only the name is coloured.
  const TAG_RE = /(<\/?)([a-zA-Z][\w-]*)|([a-zA-Z][\w-]*)(?=\s*=)|("[^"]*"|'[^']*')|(\/?>)/g;
  let out = "";
  let last = 0;
  TAG_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TAG_RE.exec(tag)) !== null) {
    if (m.index > last) out += esc(tag.slice(last, m.index));
    if (m[2] !== undefined) out += esc(m[1]) + `<span class="tok-tag">${esc(m[2])}</span>`;
    else if (m[3] !== undefined) out += `<span class="tok-attr">${esc(m[3])}</span>`;
    else if (m[4] !== undefined) out += `<span class="tok-str">${esc(m[4])}</span>`;
    else out += esc(m[0]);
    last = m.index + m[0].length;
    if (m[0].length === 0) TAG_RE.lastIndex++;
  }
  out += esc(tag.slice(last));
  return out;
}

export function highlightHTML(code: string): string {
  let out = "";
  let last = 0;
  HTML_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = HTML_RE.exec(code)) !== null) {
    if (m.index > last) out += esc(code.slice(last, m.index));
    if (m[1] !== undefined) out += `<span class="tok-com">${esc(m[1])}</span>`;
    else if (m[2] !== undefined) out += highlightTag(m[2]);
    else out += esc(m[0]);
    last = m.index + m[0].length;
    if (m[0].length === 0) HTML_RE.lastIndex++;
  }
  out += esc(code.slice(last));
  return out;
}

// CSS: 1 = comment, 2 = selector (the text before `{`), 3 = a
// declaration's property, 4 = the `:` after it, 5 = its value,
// 6 = the trailing `;`. The selector group excludes `;`, so a
// declaration can never be swallowed as a selector.
const CSS_RE = /(\/\*[\s\S]*?\*\/)|([^{};]+)\{|([a-zA-Z-]+)(\s*:)([^;{}]+)(;?)/g;

export function highlightCSS(code: string): string {
  let out = "";
  let last = 0;
  CSS_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CSS_RE.exec(code)) !== null) {
    if (m.index > last) out += esc(code.slice(last, m.index));
    if (m[1] !== undefined) {
      out += `<span class="tok-com">${esc(m[1])}</span>`;
    } else if (m[2] !== undefined) {
      const leading = m[2].match(/^\s*/)?.[0] ?? "";
      const sel = m[2].slice(leading.length);
      out += esc(leading) + `<span class="tok-sel">${esc(sel)}</span>{`;
    } else {
      out += `<span class="tok-prop">${esc(m[3])}</span>${esc(m[4])}<span class="tok-val">${esc(m[5])}</span>${esc(m[6] ?? "")}`;
    }
    last = m.index + m[0].length;
    if (m[0].length === 0) CSS_RE.lastIndex++;
  }
  out += esc(code.slice(last));
  return out;
}

/** Highlight `code` as `lang` ("js" | "html" | "css"). Very long
 *  input (over ~50 KB) is returned plain-escaped instead — the
 *  editor still works, it just is not coloured, so a huge paste
 *  cannot make typing lag. */
export function highlight(code: string, lang: string): string {
  if (code.length > 50_000) return esc(code);
  switch (lang) {
    case "js":
      return highlightJS(code);
    case "html":
      return highlightHTML(code);
    case "css":
      return highlightCSS(code);
    default:
      return esc(code);
  }
}








