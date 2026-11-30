# admindash4 — one image, one binary, one volume (/data).
#
# OFFLINE BUILD: this image does NOT compile anything. The frontend
# (TypeScript -> dist/) and the backend (Rust -> release binary) are
# built ON THE HOST first — by ./Dockerfile_BuildContainer_from_cwd.sh
# (the supported path) or by hand:
#   (cd frontend && npm run build)
#   (cd backend && cargo build --locked --offline --release)
# and this Dockerfile only packages the two results. That is what
# makes the image build work with NO network access at all: there is
# no `npm ci` and no `cargo build` in here to download anything.
# The host must already have the dependencies cached (run
# `npm install` in ./frontend and one online `cargo build` once) —
# the build script verifies the offline build works before it
# builds the image.
#
# The host-built binary must run in debian:bookworm-slim, i.e. the
# host build must target the same libc/arch as the runtime image
# (Debian 12 / x86_64 in practice — build on the Debian VM itself).
# `docker compose build` needs the artifacts present first; if they
# are missing the COPY below fails — run the build script.
#
# Build:  ./Dockerfile_BuildContainer_from_cwd.sh   (or: build the artifacts, then docker compose build)
# Run:    docker compose up -d
FROM debian:bookworm-slim
# v0.0.2 — ONE documented exception to the packaging-only rule:
# RemoteShell's ssh2 transport links OpenSSL dynamically. The SSH
# library itself needs nothing at runtime: libssh2-sys vendors the
# libssh2 C sources and links libssh2.a statically into the binary
# (verified with `ldd`: no libssh2.so). But that vendored libssh2
# is built against the system OpenSSL, so the binary needs
# libssl3 + libcrypto at runtime, plus zlib (libz.so.1). Hence
# this single apt-get — runtime libraries only, no compilers, no
# cargo, no npm, no libssh2-1. The host build needs the matching
# -dev package instead (libssl-dev, already in the build script's
# apt line) plus a C compiler (build-essential) for the vendored
# libssh2 build; cmake is NOT needed (cc builds it).
RUN apt-get update && apt-get install -y --no-install-recommends libssl3 zlib1g \
    && rm -rf /var/lib/apt/lists/*
COPY backend/target/release/admindash4 /app/admindash4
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




