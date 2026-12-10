# Built from the repository root (see deploy/docker-compose.yml) so the admin dashboard can be included.
FROM node:22-bookworm-slim AS admin
WORKDIR /admin
RUN corepack enable
COPY admin/package.json admin/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY admin ./
RUN pnpm build

FROM node:22-bookworm-slim AS build
WORKDIR /app
# openssl here and in the runtime image (ffmpeg pulls it in there), so Prisma downloads the matching engines at build time
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable
COPY server/package.json server/pnpm-lock.yaml server/prisma.config.ts server/tsconfig.json ./
COPY server/prisma ./prisma
RUN pnpm install --frozen-lockfile
COPY server/src ./src
RUN pnpm build && pnpm prune --prod

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production UPLOAD_DIR=/app/uploads
# fontconfig lets sharp draw share-card text with the bundled fonts (data/fonts). ffmpeg turns admin-uploaded activity videos into short loops or HLS (Phase 3 M35).
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg openssl ca-certificates fontconfig && rm -rf /var/lib/apt/lists/* && mkdir -p /app/uploads && chown node:node /app/uploads
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY --from=admin /admin/out ./admin
COPY server/package.json server/prisma.config.ts ./
COPY server/media ./media
COPY server/data ./data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:3000/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Migrations and the content seed are safe to run on every start.
CMD ["sh", "-c", "node node_modules/prisma/build/index.js migrate deploy && node dist/seed/seed.js && node dist/main.js"]
