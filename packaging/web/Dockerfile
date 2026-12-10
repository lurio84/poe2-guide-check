# poe2gc web API image (spec R-23, R-27, R-28). Build from the repo root:
#   docker build -f packaging/web/Dockerfile -t poe2-guide-check-web .
# The Linux runtime (pinned PoB2 + LuaJIT + lua-utf8) is built from the commits in pins.json at image
# build time, so the image never depends on an expiring CI artifact.

FROM node:24-bookworm AS build
WORKDIR /src
COPY . .
RUN bash scripts/build-runtime-linux.sh --no-smoke \
 && npm ci \
 && npm run stage -- /out/runtime \
 && POE2GC_RUNTIME=/out/runtime npm run smoke \
 && npm prune --omit=dev

FROM node:24-slim
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=9180
WORKDIR /app
COPY --from=build /src/node_modules ./node_modules
COPY --from=build /out/runtime ./runtime
COPY package.json pins.json ./
COPY src ./src
COPY assets ./assets
# The engine only reads its runtime; the one writable path it may touch is /tmp (a tmpfs in compose).
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||9180)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "src/web/main.ts"]
