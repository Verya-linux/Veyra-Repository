# Veyra Repository

Official repository infrastructure and website for the Veyra application
distribution system.

> **Status:** Planned. This repository is a placeholder scaffold; the system is
> deferred until the Veyra core specification and CLI are further along.

---

## Purpose

This repository will contain:

- The official Veyra repository server (OCI Distribution + TUF metadata).
- The official website for browsing and discovering Veyra applications.
- Tooling for publishing, signing, and mirroring packages.
- Repository metadata schemas and validation tools.

The Veyra core project — specification, CLI, Runtime, and execution engine —
lives in the main repository: <https://github.com/Verya-linux/Veyra>.

---

## Relationship to Veyra

| Project | Role |
|---|---|
| [Veyra](https://github.com/Verya-linux/Veyra) | Specification, CLI, Runtime, execution engine |
| Veyra-Repository | Official repository server, website, publishing tools |

The repository implementation **MUST** conform to the Veyra Repository
Specification in the main repository:

- `docs/specification/repository.md`
- `docs/specification/package-format.md`

---

## Planned Layout

```
Veyra-Repository/
├── LICENSE
├── README.md
├── docs/
│   └── architecture.md
├── server/
├── website/
├── tools/
└── schemas/
```

---

## License

Apache License 2.0. See [LICENSE](LICENSE).
