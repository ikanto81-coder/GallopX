# GallopX Intelligence — production multi-stage image
# Build: docker build -t gallopx-intelligence .
# Run:  docker run -p 3000:3000 -e GEMINI_API_KEY=... -e APP_URL=https://... gallopx-intelligence

# ---------- build ----------
FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# Optional client AdSense bake-in (prefer runtime /api/adsense-config + Docker -e).
# Leave empty for placeholders. Never invent fake ca-pub ids.
ARG VITE_ADSENSE_CLIENT_ID=
ARG VITE_ADSENSE_SLOT_BANNER=
ARG VITE_ADSENSE_SLOT_INLINE=
ARG VITE_GROWTH_MODE=0
# Optional: Firebase Auth domain override (staging test of gallopxapp.com). Empty = default *.firebaseapp.com.
ARG VITE_FIREBASE_AUTH_DOMAIN=
ENV VITE_ADSENSE_CLIENT_ID=$VITE_ADSENSE_CLIENT_ID \
    VITE_ADSENSE_SLOT_BANNER=$VITE_ADSENSE_SLOT_BANNER \
    VITE_ADSENSE_SLOT_INLINE=$VITE_ADSENSE_SLOT_INLINE \
    VITE_GROWTH_MODE=$VITE_GROWTH_MODE \
    VITE_FIREBASE_AUTH_DOMAIN=$VITE_FIREBASE_AUTH_DOMAIN
# Vite client → dist/ ; esbuild server → dist/server.cjs
RUN npm run build

# ---------- runtime ----------
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# Production deps only (vite stays in dependencies — server imports it at module load)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

USER node
CMD ["node", "dist/server.cjs"]
