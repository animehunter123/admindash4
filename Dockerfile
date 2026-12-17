

# admindash4 — one image, one binary, one volume (/data).
#
# OFFLINE BUILD: this image does NOT compile anything. The frontend
# (TypeScript -> dist/) and the backend (Rust -> release binary) are
# built ON THE HOST first — by ./Dockerfile_BuildContainer_from_cwd.sh
# (the supported path) or by hand:
#   (cd frontend && npm run build)
#   (cd backend && cargo build --locked --offline --release --target x86_64-unknown-linux-musl)
# and this Dockerfile only packages the two results. That is what
# makes the image build work with NO network access at all: there is
# no `npm ci` and no `cargo build` in here to download anything.
# The host must already have the dependencies cached (run
# `npm install` in ./frontend and one online `cargo build` once) —
# the build script verifies the offline build works before it
# builds the image.
#
# v0.0.62 (items 1+2) — the host build targets MUSL now, so the
# binary is STATIC (vendored OpenSSL — backend/Cargo.toml:
# ssh2 vendored-openssl — plus musl libc): it has NO dynamic
# library dependencies at all (verified: `readelf -d` prints no
# NEEDED entries, `ldd` says "statically linked"), so it runs in
# ANY Linux base image, on any x86_64 host, whichever host built
# it — no libssl.so.3/.so.4 problem, no "same libc as the runtime
# image" rule any more, and no recompile-on-target before
# deploying (that was the v0.0.61 REMEMBER — it is superseded).
# The image stays x86_64 only: build the artifacts on a machine
# with the target CPU.
# `docker compose build` needs the artifacts present first; if they
# are missing the COPY below fails — run the build script.
#
# Build:  ./Dockerfile_BuildContainer_from_cwd.sh   (or: build the artifacts, then docker compose build)
# Run:    docker compose up -d
FROM debian:bookworm-slim
# v0.0.62 (items 1+2) — the libssl3 + zlib1g install is GONE:
# the binary is static now (see the header), so there is no
# runtime library for it to need — the v0.0.2 apt-get was the
# single exception to the packaging-only rule, and that exception
# no longer exists. The image is just the binary + static files,
# which is also why the image build needs no network at all.
# (The HOST build still needs libssl-dev + musl-gcc + perl + make
# — see the build script — but none of that ships in the image.)
COPY backend/target/x86_64-unknown-linux-musl/release/admindash4 /app/admindash4
COPY frontend/dist /app/static
# v0.0.30: RUST_LOG=debug — the backend log level, so the default
# survives a plain `docker run` too (not just compose, which sets
# the same value in its own environment). Override at run time
# (`docker run -e RUST_LOG=info …` / the compose environment);
# the server also accepts LOG_LEVEL as an alias.
ENV BIND=0.0.0.0 PORT=8080 DATA_DIR=/data STATIC_DIR=/app/static RUST_LOG=debug
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD ["/app/admindash4", "healthcheck"]
ENTRYPOINT ["/app/admindash4"]
CMD ["serve"]








