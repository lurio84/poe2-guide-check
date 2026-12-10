# Web image

Container for the web API (`src/web/main.ts`, spec R-23, R-27, R-28). Share codes are processed in
memory and not stored; the only log is one JSON line per finished job without codes or IPs (R-28).

## Build and run

```
docker build -f packaging/web/Dockerfile -t poe2gc-web .
docker run --rm -p 127.0.0.1:8080:8080 -e NODE_ENV=development poe2gc-web
```

The build compiles the pinned LuaJIT and lua-utf8 and fetches the pinned PoB2 commit (`pins.json`), so it
needs network and takes a few minutes. The image runs as numeric uid 1001 (no passwd entry needed) with `HOME=/tmp`, and writes nothing outside
`/tmp`; it works with `--user 1001:1001 --cap-drop ALL --security-opt no-new-privileges`.

For anything reachable from the internet, use `compose.example.yml`: no published port,
memory and pids limits, and a Cloudflare tunnel as the only entry. Published images
(`ghcr.io/lurio84/poe2gc-web`) are pushed by CI on `v*` tags (`:<tag>` and `:latest`) and by a manual run of the workflow (`:latest` and `:sha-<short>`).

## Environment

| Variable | Meaning |
|---|---|
| `NODE_ENV` | Set to `production` in the image. R-27: then a request without `CF-Connecting-IP` is refused (400). Use `development` only for a local test. |
| `HOST`, `PORT` | Listen address (image: `0.0.0.0`, `8080`). |
| `WEB_ALLOWED_ORIGINS` | Comma-separated CORS allowlist. Required in production: unset allows no browser origin. |
| `WEB_QUOTA_PER_CLIENT`, `WEB_QUOTA_GLOBAL` | Accepted jobs per client and in total per UTC day (3 and 200). |
| `WEB_MISSING_IP` | `reject` or `local`; default `reject` in production. |
| `TURNSTILE_SECRET`, `TURNSTILE_SITEKEY`, `TURNSTILE_HOSTNAMES` | R-29. With `NODE_ENV=production` the server refuses to start unless the secret and sitekey are set; `TURNSTILE_HOSTNAMES` is required as well when Turnstile is on. |

## CI

`.github/workflows/web-image.yml` builds the image, starts it as uid 1001 with limits, posts fixture F1 to
`/api/report` with a `CF-Connecting-IP` header, polls until done and requires the HTML to equal the CLI's
`report.html` for the same input (`packaging/web/e2e.mjs`).
