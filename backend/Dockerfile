# syntax=docker/dockerfile:1

# ---- 1. Build ------------------------------------------------
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

# ---- 2. Runtime ----------------------------------------------
FROM node:24-slim AS runtime
ENV NODE_ENV=production PORT=3001
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY database ./database
COPY scripts ./scripts
COPY docker ./docker
# Private inspection photos: a volume created here belongs to the API user.
RUN mkdir -p /data/inspections && chown -R node:node /data && chmod 700 /data/inspections
USER node
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=5s --start-period=40s --retries=6 \
  CMD ["node", "docker/healthcheck.mjs"]
CMD ["node", "docker/start.mjs"]
