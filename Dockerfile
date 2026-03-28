FROM node:20-alpine AS base
WORKDIR /app

# ── Stage 1: Install all dependencies ──
FROM base AS deps
COPY shared/package.json shared/package-lock.json ./shared/
COPY server/package.json server/package-lock.json ./server/
COPY client/package.json client/package-lock.json ./client/
RUN cd shared && npm ci
RUN cd server && npm ci
RUN cd client && npm ci

# ── Stage 2: Build shared types ──
FROM deps AS build-shared
COPY shared/ ./shared/
RUN cd shared && npm run build

# ── Stage 3: Build frontend ──
FROM build-shared AS build-client
COPY client/ ./client/
RUN cd client && npm run build

# ── Stage 4: Production image ──
FROM base AS production

# Copy shared (built)
COPY --from=build-shared /app/shared/ ./shared/

# Copy server source + install production deps
COPY server/ ./server/
RUN cd server && npm ci --omit=dev && npm cache clean --force

# Copy built frontend
COPY --from=build-client /app/client/dist/ ./client/dist/

# Create logs directory
RUN mkdir -p /app/logs

# Environment
ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD wget -qO- http://localhost:3000/health || exit 1

WORKDIR /app/server
CMD ["npx", "tsx", "src/server.ts"]
