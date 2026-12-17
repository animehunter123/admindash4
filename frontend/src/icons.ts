

// Icon picker data (v3.4 §1).
//
// The Lucide icon library for the tree-editor icon picker, grouped by
// category. Every name here MUST be an id in the vendored sprite
// (`frontend/static/icons.svg`, assembled by
// `scripts/download-assets.sh` from `frontend/static/icons/manifest.txt`)
// — keep this file and the manifest in sync when adding icons.
// All icons are currentColor SVG strokes, so they inherit the theme's
// text colour in all 10 themes; there are no coloured/filled icons.
//
// The picker (app.ts `initIconPicker`) renders one group section per
// entry below, filters across names + group names, and writes the
// chosen name into the hidden `icon` field of the node edit form.

export interface IconEntry {
  /** Sprite id, e.g. "server". */
  name: string;
}

export interface IconGroup {
  group: string;
  icons: IconEntry[];
}

const g = (group: string, names: string[]): IconGroup => ({
  group,
  icons: names.map((name) => ({ name })),
});

export const ICON_GROUPS: IconGroup[] = [
  g("General", [
    "home", "search", "settings", "star", "heart", "bell", "calendar",
    "clock", "check", "x", "plus", "pencil", "trash-2", "copy", "eye",
    "eye-off", "lock", "lock-open", "key", "zap", "sparkles", "info",
    "circle-question-mark", "bookmark", "flag", "tag", "layers", "layout-dashboard", "kanban",
    "pin", "menu",
    "filter", "list", "sliders-horizontal", "wrench", "lightbulb",
    "gift", "trophy", "target", "compass",
  ]),
  g("Devices & hardware", [
    "server", "cpu", "hard-drive", "monitor", "laptop", "smartphone",
    "tablet", "printer", "camera", "keyboard", "mouse", "headphones",
    "speaker", "tv", "watch", "router", "plug", "battery", "power",
    "fan", "webcam", "gamepad-2", "projector",
  ]),
  g("Network", [
    "globe", "wifi", "wifi-off", "network", "radio", "signal", "cable",
    "cloud", "cloud-off", "cloud-upload", "cloud-download", "shield",
    "shield-check", "refresh-cw", "link", "external-link", "share-2",
    "rss", "bluetooth", "satellite", "database",
  ]),
  g("Media", [
    "play", "pause", "audio-lines", "video", "film", "image", "mic",
    "volume-2", "volume-x", "mic-vocal", "clapperboard", "disc",
    "aperture",
  ]),
  g("Files & folders", [
    "folder", "folder-open", "file", "file-text", "file-image",
    "archive", "box", "package", "save", "download", "upload",
    "paperclip", "scissors", "clipboard", "clipboard-list", "notebook",
    "book", "book-open", "library", "inbox",
  ]),
  g("People", [
    "user", "users", "user-plus", "user-check", "heart-handshake",
    "crown", "briefcase", "graduation-cap",
  ]),
  g("Arrows & navigation", [
    "arrow-right", "arrow-left", "arrow-up", "arrow-down",
    "arrow-up-right", "chevron-right", "chevron-down", "chevron-left",
    "chevron-up", "chevrons-right", "undo-2", "redo-2", "rotate-cw",
    "maximize", "minimize", "move", "log-out", "log-in", "navigation",
    "map-pin", "map",
  ]),
  g("Development & tools", [
    "code", "terminal", "git-branch", "bug", "beaker", "flask-conical",
    "rocket", "gauge", "activity", "trending-up", "hammer",
    "paintbrush", "puzzle", "bot", "brain", "binary",
  ]),
  g("Home & nature", [
    "sun", "moon", "cloud-sun", "snowflake", "flame", "leaf", "sprout",
    "thermometer", "droplets", "wind", "paw-print", "coffee",
    "utensils", "car", "plane", "train-front", "ship", "bike",
  ]),
];

/** Flat list of every icon name in the picker. */
export const ICON_NAMES: string[] = ICON_GROUPS.flatMap((grp) => grp.icons.map((i) => i.name));

/** Total icon count (179 at v3.5: 177 at v3.4 + pin + kanban). */
export const ICON_COUNT: number = ICON_NAMES.length;








