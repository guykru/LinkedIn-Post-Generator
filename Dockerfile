FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-fund --no-audit
COPY server/*.js ./
COPY prototype/index.html prototype/app.js prototype/logic.js prototype/style.css prototype/claude-auftrag.js prototype/kosten.js prototype/pfade.js prototype/schrift.css ../prototype/
COPY prototype/schrift/ ../prototype/schrift/
RUN mkdir /data && chown node:node /data && chmod 700 /data
VOLUME /data
USER node
EXPOSE 8080 8081
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1
CMD ["node", "start.js"]
