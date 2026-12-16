# 云墨个人站 + MoeKoe 同款音乐核心
FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production

# The Kugou core is installed from a pinned GitHub tarball via package.json.
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY . .

ENV PORT=8787
ENV WEB_HOST=0.0.0.0
ENV platform=lite
EXPOSE 8787

CMD ["npm", "start"]
