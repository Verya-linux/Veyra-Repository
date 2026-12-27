# Veyra Repository

Official repository infrastructure and website for the Veyra application
distribution system.

> **Status:** Official repository is published at
> <https://veyra-repo.studio-nosa.live/> via Cloudflare Tunnel. The website is
> a static, searchable catalog served from the same origin as the repository
> metadata. Application submissions are handled by the submission server and
> proxied under the same origin at `/api/`.

---

## Purpose

This repository contains:

- The official Veyra repository (OCI Image Layout + TUF metadata).
- The official website for browsing and discovering Veyra applications.
- The submission server for application accounts and package submissions.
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
- Account registration and sign-in.
- A submission form for uploading `.vapply` packages.
- An administration view for reviewing and confirming submissions.
- A language switcher (English / 日本語).

The site is served from the repository root, so the catalog and TUF metadata
are available at the same origin:

```
https://veyra-repo.studio-nosa.live/
https://veyra-repo.studio-nosa.live/veyra/metadata/catalog.json
https://veyra-repo.studio-nosa.live/veyra/tuf/root.json
```

The submission API is proxied under the same origin at `/api/` by nginx, so the
website does not need a separate port or CORS configuration when published
through Cloudflare Tunnel.

---

## Submission workflow

Applications are submitted through the submission server
([admin/server.py](admin/server.py), port `8083`). The first account created
on the server becomes the administrator.

Submissions move through three stages:

| Stage | Status | Label | Meaning |
|---|---|---|---|
| 1 | `pending` | Pending | Submitted; automatic checks failed or are incomplete |
| 2 | `auto_approved` | Auto-approved (awaiting repository administrator) | Automatic checks passed; awaiting administrator confirmation |
| 3 | `confirmed` | Confirmed (repository administrator verified) | Confirmed by the administrator and published to the repository |

Automatic checks verify the VAPP archive, checksums, manifest identity, and
that the package is signed. A submission that passes all checks enters
`auto_approved`; one that fails stays `pending` with the reasons listed. An
administrator can confirm a submission (which publishes it and rebuilds the
repository) or reject it.

### API

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/register` | Create an account (first account becomes admin) |
| `POST` | `/api/login` | Sign in and receive a bearer token |
| `POST` | `/api/logout` | Sign out |
| `GET` | `/api/me` | Current account |
| `POST` | `/api/submit` | Submit a base64-encoded package |
| `GET` | `/api/submissions` | List submissions (own, or all for admin) |
| `GET` | `/api/submissions/<id>` | Get one submission |
| `POST` | `/api/admin/submissions/<id>/confirm` | Confirm and publish (admin) |
| `POST` | `/api/admin/submissions/<id>/reject` | Reject (admin) |
| `GET` | `/api/admin/accounts` | List accounts (admin) |

### Running the server

```
python3 admin/server.py --port 8083
```

Environment variables: `VEYRA_DATA`, `VEYRA_REPO_DIR`, `VEYRA_WEBSITE_DIR`,
`VEYRA_PACKAGES_DIR`, `VEYRA_KEY_FILE`, `VEYRA_REPO_BUILD`, `VEYRA_REPO_NAME`,
`VEYRA_REPO_BASE_URL`.

---

## Layout

```
Veyra-Repository/
├── LICENSE
├── README.md
├── admin/
│   ├── nginx.conf
│   └── server.py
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
  --homepage "https://veyra-repo.studio-nosa.live/" \
  --priority 100 \
  --key-file ./key.hex \
  --website ./website \
  --base-url "https://veyra-repo.studio-nosa.live" \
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
  -v /home/suiren/veyra-nginx/nginx.conf:/etc/nginx/conf.d/default.conf:ro \
  nginx:alpine
```

The nginx configuration ([admin/nginx.conf](admin/nginx.conf)) serves the static
site and proxies `/api/` to the submission server on the host (`172.17.0.1:8083`).

### Cloudflare Tunnel

The public hostname `veyra-repo.studio-nosa.live` is routed to the nginx
container on port `8081` by a Cloudflare Tunnel. The tunnel configuration is
managed separately on the host; the repository only needs the nginx container
to be reachable on `127.0.0.1:8081`.

See [scripts/deploy.sh](scripts/deploy.sh) for the deployment helper.

---

## Using the repository

```
veyr repo add https://veyra-repo.studio-nosa.live --yes
veyr repo refresh
veyr search editor
veyr install org.example.Editor
```

---

## License

Apache License 2.0. See [LICENSE](LICENSE).
