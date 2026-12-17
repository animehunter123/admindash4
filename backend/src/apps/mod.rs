

//! One folder per webapp (v0.0.28 refactor).
//!
//! Each app owns its page + API routes, its rendering and its
//! behaviour; the shared shell, data shapes and store stay in the
//! core modules at `backend/src/` (`layout.rs`, `model.rs`,
//! `store.rs`, ...). To add a webapp, add a folder here with a
//! `mod.rs` (see `notes/WEBAPP-AS-A-PAGE.md`), declare it below,
//! and wire its router in `main.rs`.
//!
//! The home-page panel registry still lives in `crate::panels`
//! (`panels/mod.rs`), which re-exports the panel apps from here —
//! `crate::panels::board` is `crate::apps::board`, same code.
pub mod board;
pub mod buttonboard;
pub mod copypasta;
pub mod dnsdhcp;
pub mod kanban;
pub mod links;
pub mod remoteshell;
pub mod widgets;




