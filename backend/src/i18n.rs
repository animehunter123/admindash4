
//! v0.0.44 (Overhaul B) — English / Japanese UI text.
//!
//! ONE catalog: `i18n/catalog.json` at the repo root, a flat map
//! of key -> { "en": ..., "ja": ... }. This module embeds it at
//! compile time; the frontend (`frontend/src/i18n.ts`) bundles
//! the SAME file, so the two sides can never drift — and the
//! completeness tests on both sides (the cargo test at the
//! bottom of this file, `frontend/tests/i18n-catalog.test.mjs`)
//! fail if any key lacks a non-empty value in either language.
//!
//! The language is chosen by the BROWSER: the `i18n_lang`
//! middleware in main.rs reads Accept-Language per request and
//! scopes it into the task-local below, so the hundreds of
//! render functions keep calling plain `t("key")` without
//! threading a Lang through every signature. The shell stamps
//! the choice as `<html lang="en|ja">`, which is how the
//! frontend knows it too. There is deliberately no manual
//! toggle (Figa's spec: browser-detected only).
//!
//! Adding a string: add the key to catalog.json with BOTH
//! languages, then call `t("your.key")` (Rust) or `t("your.key")`
//! (TS). Parameterized strings use {name}-style placeholders:
//! `tf("key", &[("name", value)])`.
//!
//! Scope note: only VISIBLE UI text lives here. Source comments,
//! docs, exercises and log lines stay English. Stored history
//! descriptions (describe.rs `HistoryText`) are generated in
//! BOTH languages at mutation time (v0.0.77) and rendered in
//! the viewing browser's language only; entries stored earlier
//! as a single string keep the language they were written in
//! (the old bilingual sync entries are split at render time).

use std::collections::BTreeMap;
use std::sync::OnceLock;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Lang {
    En,
    Ja,
}

impl Lang {
    /// "en" / "ja" — the value stamped on <html lang>.
    pub fn code(self) -> &'static str {
        match self {
            Lang::En => "en",
            Lang::Ja => "ja",
        }
    }

    /// Pick the language from an Accept-Language header value:
    /// the first listed language with a known primary tag wins
    /// (ja -> Ja, en -> En); anything else (or nothing) is
    /// English, the app's source language.
    pub fn from_accept_language(header: Option<&str>) -> Lang {
        let Some(h) = header else { return Lang::En };
        for part in h.split(',') {
            let tag = part.split(';').next().unwrap_or("").trim().to_ascii_lowercase();
            let primary = tag.split('-').next().unwrap_or("");
            match primary {
                "ja" => return Lang::Ja,
                "en" => return Lang::En,
                _ => continue,
            }
        }
        Lang::En
    }
}

tokio::task_local! {
    static LANG: Lang;
}

thread_local! {
    /// v0.0.77: a synchronous, thread-local override, used to
    /// generate a history description in BOTH languages inside
    /// one request (describe.rs). The task-local above cannot
    /// be re-scoped from synchronous code (the store's update
    /// path is not async), so `with_lang_sync` sets this for
    /// the duration of one closure — no `.await` may happen
    /// inside it, or another task on this thread could see the
    /// override. The describer never awaits.
    static LANG_OVERRIDE: std::cell::Cell<Option<Lang>> =
        const { std::cell::Cell::new(None) };
}

/// The current request's language (English outside a request).
pub fn lang() -> Lang {
    if let Some(l) = LANG_OVERRIDE.with(|c| c.get()) {
        return l;
    }
    LANG.try_with(|l| *l).unwrap_or(Lang::En)
}

/// Run `f` with `lang` as the current language, synchronously
/// (see LANG_OVERRIDE). Restores the previous override even
/// if `f` panics.
pub fn with_lang_sync<T>(lang: Lang, f: impl FnOnce() -> T) -> T {
    struct Restore(Option<Lang>);
    impl Drop for Restore {
        fn drop(&mut self) {
            LANG_OVERRIDE.with(|c| c.set(self.0));
        }
    }
    let prev = LANG_OVERRIDE.with(|c| c.replace(Some(lang)));
    let _restore = Restore(prev);
    f()
}

/// Run `fut` with `lang` as the current language (the main.rs
/// middleware does this for every request).
pub async fn with_lang<F: std::future::Future>(lang: Lang, fut: F) -> F::Output {
    LANG.scope(lang, fut).await
}

type Catalog = BTreeMap<String, BTreeMap<String, String>>;

fn catalog() -> &'static Catalog {
    static CATALOG: OnceLock<Catalog> = OnceLock::new();
    CATALOG.get_or_init(|| {
        serde_json::from_str(include_str!("../../i18n/catalog.json"))
            .expect("i18n/catalog.json must be valid JSON")
    })
}

/// Look up `key` for `lang`, falling back to English, then to
/// the key itself (a missing key is a bug the tests catch; the
/// key rendering visibly beats an empty string in production).
pub fn t_in(lang: Lang, key: &str) -> String {
    let cat = catalog();
    if let Some(entry) = cat.get(key) {
        if let Some(v) = entry.get(lang.code()).filter(|v| !v.is_empty()) {
            return v.clone();
        }
        if let Some(v) = entry.get("en").filter(|v| !v.is_empty()) {
            return v.clone();
        }
    }
    key.to_string()
}

/// Translate `key` in the current request's language.
pub fn t(key: &str) -> String {
    t_in(lang(), key)
}

/// As `t`, with {name}-style interpolation.
pub fn tf(key: &str, args: &[(&str, &str)]) -> String {
    tf_in(lang(), key, args)
}

/// As `tf`, for an explicit language (v0.0.77: history
/// descriptions are built in both languages at write time).
pub fn tf_in(lang: Lang, key: &str, args: &[(&str, &str)]) -> String {
    let mut s = t_in(lang, key);
    for (name, value) in args {
        s = s.replace(&format!("{{{name}}}"), value);
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Figa's enforcement ask: the catalog must be COMPLETE —
    /// every key carries a non-empty English AND Japanese value.
    /// A new key added with only one language fails the build's
    /// test run here (and its twin on the frontend side).
    #[test]
    fn catalog_is_complete_bilingual() {
        let raw = include_str!("../../i18n/catalog.json");
        let cat: Catalog = serde_json::from_str(raw).expect("catalog parses");
        assert!(!cat.is_empty(), "catalog must not be empty");
        for (key, entry) in &cat {
            for code in ["en", "ja"] {
                let v = entry.get(code).map(|s| s.trim()).unwrap_or("");
                assert!(!v.is_empty(), "catalog key {key:?} lacks a non-empty {code} value");
            }
        }
        // Duplicate keys would silently collapse in the map.
        // Every catalog key maps to an OBJECT ({"en":..,"ja":..})
        // while en/ja map to strings, so counting `":{` / `": {`
        // occurrences in the raw text counts exactly the keys.
        let parsed_keys = cat.len();
        let raw_keys = raw.matches("\":{").count() + raw.matches("\": {").count();
        assert_eq!(raw_keys, parsed_keys, "duplicate keys in catalog.json");
    }

    #[test]
    fn accept_language_picks_first_known() {
        assert_eq!(Lang::from_accept_language(Some("ja-JP,ja;q=0.9,en;q=0.8")), Lang::Ja);
        assert_eq!(Lang::from_accept_language(Some("en-US,en;q=0.9")), Lang::En);
        assert_eq!(Lang::from_accept_language(Some("fr-FR,ja;q=0.8")), Lang::Ja);
        assert_eq!(Lang::from_accept_language(Some("de-DE")), Lang::En);
        assert_eq!(Lang::from_accept_language(None), Lang::En);
    }
}


