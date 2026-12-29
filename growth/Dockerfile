FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4180 DATA_DIR=/data
COPY --from=build /app ./
RUN mkdir -p /data && chown node /data
USER node
VOLUME /data
EXPOSE 4180
CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.ts"]
