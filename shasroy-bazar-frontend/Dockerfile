# Frontend image for Shasroy Bazar (S14)
# Used by docker-compose.yml in the repository root. Steps are in DOCKER.md
FROM node:22-bookworm-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Next.js writes its page cache into .next while it runs
RUN chown -R node:node /app/.next

# Do not run as the root user
USER node

EXPOSE 3001

CMD ["npm", "run", "start"]
