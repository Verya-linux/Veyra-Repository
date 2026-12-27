# Veyra Repository Architecture (Planned)

**Status:** Placeholder — not yet designed in detail.

This document will describe the architecture of the official Veyra repository
system. It is intentionally minimal until the Veyra core specification stabilizes.

## Scope

- OCI Distribution server for Veyra packages.
- TUF metadata generation and signing.
- Repository catalog and search index.
- Official website for application discovery.
- Publishing and mirroring tools.

## Constraints from the Veyra Specification

The implementation must follow:

- `docs/specification/repository.md` in the Veyra repository
- `docs/specification/package-format.md` in the Veyra repository

Key requirements:

- Distribution over the OCI Distribution API.
- Local storage in OCI Image Layout.
- TUF trust with offline root keys and Ed25519 signatures.
- Independent trust configuration per repository.
- No mandatory central index; federation is opt-in.
