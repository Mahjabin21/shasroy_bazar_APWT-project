# Frontend image for Shasroy Bazar (S14)
# Used by docker-compose.yml in the repository root. Steps are in DOCKER.md

# ---- Stage 1: install every package and build the website
FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build


# ---- Stage 2: only what is needed to run the website
FROM node:22-bookworm-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=build /app/public ./public
COPY --from=build /app/next.config.ts ./
# Next.js writes its page cache into .next while it runs
COPY --from=build --chown=node:node /app/.next ./.next

# Do not run as the root user
USER node

EXPOSE 3001

CMD ["npm", "run", "start"]
