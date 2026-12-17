

//! admindash4 as a library — the pieces a standalone binary needs.
//!
//! The server itself is the `admindash4` binary (`src/main.rs`,
//! which declares every module for itself). This library exposes
//! ONLY the two modules that are self-contained enough to reuse
//! outside the server, so the `admindash4-migrate` binary
//! (`src/bin/admindash4-migrate.rs`) can run the app's own schema
//! migration over a data file without re-implementing a single
//! step:
//!   * `model` — the data shapes + the seed constants (no
//!     `crate::` references at all, so it compiles standalone);
//!   * `schema` — the migration steps (`AD4_STEPS`), which only
//!     ever reach back into `model`.
//!
//! Everything else (store, admin, backup, …) reaches into the
//! server's `AppState` and stays server-only on purpose — if a
//! future binary needs one of those, that is the moment to move
//! it here, not before.
pub mod model;
pub mod schema;




