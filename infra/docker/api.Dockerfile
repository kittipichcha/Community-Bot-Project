FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared-config/package.json packages/shared-config/package.json
RUN npm ci
COPY . .
RUN npm run build -w @community-bot/api
CMD ["node", "apps/api/dist/main.js"]
