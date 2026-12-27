# Veyra Repository

Official repository infrastructure and website for the Veyra application
distribution system.

> **Status:** Official repository is live on the LAN at
> <http://192.168.1.16:8081/>. The website is a static, searchable catalog
> served from the same origin as the repository metadata.

---

## Purpose

This repository contains:

- The official Veyra repository (OCI Image Layout + TUF metadata).
- The official website for browsing and discovering Veyra applications.
- Tooling for publishing, signing, and mirroring packages.
- Deployment scripts for the official repository host.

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

## Website

The website is a dependency-free static site (HTML + CSS + JavaScript) that
reads `veyra/metadata/catalog.json` from the repository and renders:

- A searchable application grid with category filters.
- Application detail pages with version, architecture, license, Runtime,
  execution modes, and human-readable permissions.
- Install instructions for the `veyr` CLI.

The site is served from the repository root, so the catalog and TUF metadata
are available at the same origin:

```
http://192.168.1.16:8081/
http://192.168.1.16:8081/veyra/metadata/catalog.json
http://192.168.1.16:8081/veyra/tuf/root.json
```

---

## Layout

```
Veyra-Repository/
├── LICENSE
├── README.md
├── docs/
│   └── architecture.md
├── scripts/
│   └── deploy.sh
└── website/
    ├── index.html
    └── assets/
        ├── app.js
        └── style.css
```

---

## Building the official repository

The repository is built with `veyra-repo-build` from the Veyra repository:

```
cargo run -p veyra-repo-build -- \
  --output ./repo \
  --name official \
  --repo-type official \
  --description "Official Veyra application repository" \
  --homepage "http://192.168.1.16:8081/" \
  --priority 100 \
  --key-file ./key.hex \
  --website ./website \
  --base-url "http://192.168.1.16:8081" \
  ./packages/*.vapply
```

The signing key is **not** stored in this repository. Keep it offline and
provide it with `--key-file` or `--key`.

---

## Deployment

The official repository is deployed to `192.168.1.16` and served by an
`nginx:alpine` Docker container on port `8081`:

```
docker run -d --name veyra-repo --restart unless-stopped \
  -p 8081:80 \
  -v /home/suiren/veyra-repo:/usr/share/nginx/html:ro \
  nginx:alpine
```

See [scripts/deploy.sh](scripts/deploy.sh) for the deployment helper.

---

## Using the repository

```
veyr repo add http://192.168.1.16:8081 --yes
veyr repo refresh
veyr search editor
veyr install org.example.Editor
```

---

## License

Apache License 2.0. See [LICENSE](LICENSE).
