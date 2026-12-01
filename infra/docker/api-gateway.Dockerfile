FROM node:22-bookworm-slim
ENV PUPPETEER_SKIP_DOWNLOAD=true
RUN corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json ./
COPY backend/package.json backend/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages packages
COPY services services
RUN pnpm install --frozen-lockfile --filter medcompare-ai --filter "./services/*..." --filter "./packages/*"

COPY scripts scripts
COPY db db
COPY data data

RUN mkdir -p /app/.cache && chown node:node /app/.cache
ENV NODE_ENV=production OCR_CACHE_PATH=/app/.cache/tessdata
USER node
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.GATEWAY_PORT||4100)+'/ready').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "--import", "tsx", "services/api-gateway/src/main.ts"]
