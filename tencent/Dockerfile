FROM node:24-bookworm-slim AS assets
WORKDIR /app
RUN npm install --no-save --no-package-lock esbuild@0.28.0
COPY demo/ demo/
COPY package.json ./
COPY scripts/build-web.mjs scripts/build-tencent-entry.mjs scripts/
COPY scripts/prepare-tencent.mjs scripts/production-entry.mjs scripts/
RUN node scripts/prepare-tencent.mjs

FROM node:24-bookworm-slim
WORKDIR /app
COPY tencent/package.json tencent/
RUN npm install --prefix tencent --omit=dev --ignore-scripts --no-package-lock
COPY package.json ./
COPY demo/ demo/
COPY server/ server/
COPY tencent/*.js tencent/
COPY tencent/mini/ tencent/mini/
COPY tencent/public/ tencent/public/
COPY --from=assets /app/dist/site/ dist/site/
USER node
EXPOSE 9000
CMD ["node", "tencent/server.js"]
