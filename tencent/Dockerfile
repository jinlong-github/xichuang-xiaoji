FROM node:24-bookworm-slim
WORKDIR /app
COPY tencent/package.json tencent/
RUN npm install --prefix tencent --omit=dev --ignore-scripts --no-package-lock
COPY package.json ./
COPY demo/ demo/
COPY server/ server/
COPY tencent/*.js tencent/
COPY tencent/public/ tencent/public/
USER node
EXPOSE 9000
CMD ["node", "tencent/server.js"]
