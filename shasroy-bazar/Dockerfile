# Backend image for Shasroy Bazar (S14)
# Used by docker-compose.yml in the repository root. Steps are in DOCKER.md

# ---- Stage 1: install every package and build the TypeScript code
FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build


# ---- Stage 2: only what is needed to run the API
FROM node:22-bookworm-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist
COPY scripts ./scripts

# The app writes emails to dev-mails, and the seed command writes a small .env here
RUN mkdir -p dev-mails && chown node:node /app /app/dev-mails

# Do not run as the root user
USER node

EXPOSE 3000

# Bring the database tables up to date first, then start the API
CMD ["sh", "-c", "npx typeorm migration:run -d dist/database/data-source.js && node dist/main.js"]
