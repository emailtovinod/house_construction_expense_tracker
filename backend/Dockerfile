FROM node:20-alpine

RUN apk add --no-cache python3 make g++ \
    && addgroup -S app && adduser -S app -G app

WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

COPY src ./src
RUN mkdir -p /app/data/uploads && chown -R app:app /app

USER app
ENV NODE_ENV=production PORT=3001 DATA_DIR=/app/data
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://localhost:3001/api/health || exit 1
CMD ["node", "src/server.js"]
