

//! CopyPasta live updates (v0.0.6): server-sent events.
//!
//! One broadcast hub + one SSE endpoint. The hub lives in
//! `AppState` (`copypasta_events`, wired in main.rs — this module
//! only defines it); every CopyPasta mutation in copypasta.rs
//! publishes a small JSON event AFTER its store write (and the
//! backup the write performs) succeeds, never inside the store
//! closure, so publishing can never hold the store lock.
//!
//! Endpoint: GET /api/copypasta/events → `text/event-stream`.
//! The stream is axum 0.8's own `Sse` response type
//! (`axum::response::sse::{Event, KeepAlive, Sse}` — present in
//! the pinned axum 0.8.9; `Sse::keep_alive` needs axum's `tokio`
//! feature, which is on by default and not disabled in
//! Cargo.toml). The event stream itself is a
//! `tokio_stream::wrappers::BroadcastStream` over the hub's
//! `tokio::sync::broadcast` channel — tokio-stream is axum's own
//! companion crate; it is the ONE new dependency this needs (see
//! the Cargo.toml patch in the v0.0.6 report). No hand-rolled
//! chunked response was needed.
//!
//! Event shape (all fields optional except `type`):
//!   {type, id?, title?, kind?, filename?, created_at?,
//!    favorite?, protected?, by?, removed?}
//! where `type` is one of: created | updated | deleted |
//! favorite | protect | deleted-all | cleaned | resync.
//! `kind` is "note" | "file". `by` is the acting user's name
//! (absent when anonymous). `removed` is the count for `cleaned`.
//! `deleted-all` carries no id — the client resyncs.
//! `resync` is emitted by the server itself when a subscriber
//! lags behind the broadcast buffer (a slow client that missed
//! events) — the client then re-fetches the full list once.
//!
//! Design + limits (also in the v0.0.6 report):
//!   * One connection per open CopyPasta page (the frontend opens
//!     the EventSource only on /copypasta and closes it on
//!     pagehide). No per-user filtering: every subscriber gets
//!     every event; the visibility gate is the same as the page
//!     (anonymous visitors on an anon-hidden CopyPasta get 404).
//!   * Best-effort deltas + full resync on reconnect: the client
//!     re-fetches GET /copypasta once when a dropped connection
//!     comes back, and on `resync` / `deleted-all` / `cleaned`.
//!     There is no history replay beyond that resync, and no
//!     `Last-Event-ID` support — a client that was away sees the
//!     current list, not the events it missed.
//!   * The broadcast buffer holds 64 events; a client slower
//!     than that gets `resync` instead of a gap.
//!   * The SSE handler never touches the store, so the stream
//!     never holds the store lock while sending. Publishing is a
//!     non-blocking `send` (a slow or absent subscriber never
//!     blocks a mutation); a publish with no subscribers is a
//!     silent no-op.
//!   * Events carry no note content (only metadata) — a client
//!     that needs a new note's preview fetches it from the
//!     existing GET /api/copypasta/{id}/content endpoint.

use axum::{
    extract::State,
    http::StatusCode,
    response::{IntoResponse, Response, sse::{Event, KeepAlive, Sse}},
};
use serde::Serialize;
use std::convert::Infallible;
use std::time::Duration;
use tokio::sync::broadcast;
use tokio_stream::{StreamExt, wrappers::BroadcastStream};

use crate::{AppState, auth::Viewer};

/// How many events the broadcast buffer keeps for slow
/// subscribers before they are told to resync instead.
const CHANNEL_CAPACITY: usize = 64;

/// One CopyPasta live-update event (see the module docs for the
/// wire shape). Optional fields are skipped when absent, so a
/// `deleted` event is just `{"type":"deleted","id":"…"}`.
#[derive(Clone, Debug, Serialize)]
pub struct CopyPastaEvent {
    #[serde(rename = "type")]
    pub event_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub filename: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub created_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub favorite: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub protected: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub by: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub removed: Option<usize>,
}

impl CopyPastaEvent {
    fn base(event_type: &str) -> Self {
        CopyPastaEvent {
            event_type: event_type.to_string(),
            id: None,
            title: None,
            kind: None,
            filename: None,
            created_at: None,
            favorite: None,
            protected: None,
            by: None,
            removed: None,
        }
    }

    /// A new item. `kind` is "note" | "file"; `filename` is set
    /// for files (the client needs it for the card name and the
    /// image preview); `created_at` is the RFC 3339 timestamp
    /// (the client needs it for `c` ordering).
    pub fn created(
        id: &str,
        title: &str,
        kind: &str,
        filename: Option<&str>,
        created_at: &str,
        by: Option<&str>,
    ) -> Self {
        let mut e = Self::base("created");
        e.id = Some(id.to_string());
        e.title = Some(title.to_string());
        e.kind = Some(kind.to_string());
        e.filename = filename.map(str::to_string);
        e.created_at = Some(created_at.to_string());
        e.by = by.map(str::to_string);
        e
    }

    /// An edited item (title/content/language changed).
    pub fn updated(id: &str, title: &str, kind: &str, favorite: bool, protected: bool, by: Option<&str>) -> Self {
        let mut e = Self::base("updated");
        e.id = Some(id.to_string());
        e.title = Some(title.to_string());
        e.kind = Some(kind.to_string());
        e.favorite = Some(favorite);
        e.protected = Some(protected);
        e.by = by.map(str::to_string);
        e
    }

    /// One item deleted.
    pub fn deleted(id: &str, title: &str, by: Option<&str>) -> Self {
        let mut e = Self::base("deleted");
        e.id = Some(id.to_string());
        e.title = Some(title.to_string());
        e.by = by.map(str::to_string);
        e
    }

    /// The favourite flag flipped (the new state, not a toggle).
    pub fn favorite(id: &str, favorite: bool, by: Option<&str>) -> Self {
        let mut e = Self::base("favorite");
        e.id = Some(id.to_string());
        e.favorite = Some(favorite);
        e.by = by.map(str::to_string);
        e
    }

    /// The protected flag flipped (the new state, not a toggle).
    pub fn protect(id: &str, protected: bool, by: Option<&str>) -> Self {
        let mut e = Self::base("protect");
        e.id = Some(id.to_string());
        e.protected = Some(protected);
        e.by = by.map(str::to_string);
        e
    }

    /// Everything deleted (delete-all). No id — the client resyncs.
    pub fn deleted_all(by: Option<&str>) -> Self {
        let mut e = Self::base("deleted-all");
        e.by = by.map(str::to_string);
        e
    }

    /// clean-expired removed `removed` items. No ids — the client
    /// resyncs (it cannot know which cards vanished otherwise).
    pub fn cleaned(removed: usize, by: Option<&str>) -> Self {
        let mut e = Self::base("cleaned");
        e.removed = Some(removed);
        e.by = by.map(str::to_string);
        e
    }
}

/// The hub: one broadcast sender, cloned into `AppState`.
/// Subscribers each hold their own receiver; publishing never
/// blocks (broadcast `send` is synchronous and drops the event
/// when nobody listens).
#[derive(Clone)]
pub struct CopyPastaEvents {
    tx: broadcast::Sender<CopyPastaEvent>,
}

impl CopyPastaEvents {
    pub fn new() -> Self {
        let (tx, _) = broadcast::channel(CHANNEL_CAPACITY);
        CopyPastaEvents { tx }
    }

    /// Publish an event to every subscriber. A send with no
    /// receivers is a silent no-op (the `Err` is the "no
    /// receivers" case, not a failure).
    pub fn publish(&self, event: CopyPastaEvent) {
        let _ = self.tx.send(event);
    }

    /// A new subscriber. Receives only events published after
    /// this call — there is no replay; a fresh subscriber's
    /// first sight of the list is the page it already loaded.
    pub fn subscribe(&self) -> broadcast::Receiver<CopyPastaEvent> {
        self.tx.subscribe()
    }
}

impl Default for CopyPastaEvents {
    fn default() -> Self {
        Self::new()
    }
}

/// GET /api/copypasta/events — the SSE stream. Gated exactly
/// like the page (off → 404; not reachable for this viewer →
/// 404), so an anonymous visitor cannot subscribe to a
/// logged-in-only CopyPasta. Keep-alive comments go out every
/// 25 s so proxies and the browser know the stream is alive.
/// A lagged subscriber (more than CHANNEL_CAPACITY events
/// behind) gets a single `{"type":"resync"}` event instead of
/// the events it missed — the client re-fetches the list.
pub async fn copypasta_events(State(st): State<AppState>, v: Viewer) -> Response {
    let vis = st.app_visibility("copypasta");
    if vis.is_off() || !vis.reachable_for(v.logged_in()) {
        return StatusCode::NOT_FOUND.into_response();
    }
    let rx = st.copypasta_events.subscribe();
    let stream = BroadcastStream::new(rx).map(|res| -> Result<Event, Infallible> {
        match res {
            Ok(ev) => Ok(Event::default().data(serde_json::to_string(&ev).unwrap_or_default())),
            Err(_) => Ok(Event::default().data(r#"{"type":"resync"}"#)),
        }
    });
    Sse::new(stream)
        .keep_alive(KeepAlive::new().interval(Duration::from_secs(25)).text("heartbeat"))
        .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The hub delivers one published event to TWO subscribers.
    /// (The route itself is wired in main.rs — see the v0.0.6
    /// report — so this test proves the hub, not the HTTP layer.)
    #[tokio::test]
    async fn two_subscribers_both_receive_a_published_event() {
        let hub = CopyPastaEvents::new();
        let mut a = hub.subscribe();
        let mut b = hub.subscribe();
        hub.publish(CopyPastaEvent::created(
            "id-1",
            "Hello",
            "note",
            None,
            "2026-11-23T00:00:00Z",
            Some("bob"),
        ));
        let ea = a.recv().await.expect("subscriber A gets the event");
        let eb = b.recv().await.expect("subscriber B gets the event");
        assert_eq!(ea.id.as_deref(), Some("id-1"));
        assert_eq!(eb.id.as_deref(), Some("id-1"));
        assert_eq!(ea.event_type, "created");
        assert_eq!(ea.title.as_deref(), Some("Hello"));
        assert_eq!(ea.by.as_deref(), Some("bob"));
    }

    /// Publishing with no subscribers is a silent no-op, and a
    /// late subscriber only sees events published after it
    /// subscribed (no replay).
    #[tokio::test]
    async fn publish_without_subscribers_is_a_noop_and_no_replay() {
        let hub = CopyPastaEvents::new();
        hub.publish(CopyPastaEvent::deleted_all(None));
        let mut late = hub.subscribe();
        hub.publish(CopyPastaEvent::deleted("id-9", "Gone", None));
        let ev = late.recv().await.expect("late subscriber gets the later event");
        assert_eq!(ev.event_type, "deleted");
        assert_eq!(ev.id.as_deref(), Some("id-9"));
    }

    /// The wire shape is minimal: `type` + only the fields that
    /// are set, no nulls, no content (previews are fetched, not
    /// broadcast).
    #[test]
    fn event_json_has_no_nulls_and_no_content() {
        let json = serde_json::to_string(&CopyPastaEvent::favorite("id-2", true, None)).unwrap();
        assert_eq!(json, r#"{"type":"favorite","id":"id-2","favorite":true}"#);
        let json = serde_json::to_string(&CopyPastaEvent::cleaned(3, Some("bob"))).unwrap();
        assert_eq!(json, r#"{"type":"cleaned","by":"bob","removed":3}"#);
        let json = serde_json::to_string(&CopyPastaEvent::deleted_all(None)).unwrap();
        assert_eq!(json, r#"{"type":"deleted-all"}"#);
    }
}








