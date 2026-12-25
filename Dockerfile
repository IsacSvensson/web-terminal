# Steg 1: hämta bibliotek, modell och typsnitt, med låsta versioner
FROM node:24-alpine AS vendor
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY scripts ./scripts
RUN node scripts/vendor.js

# Steg 2: den färdiga imagen innehåller bara Node, servern och spelet
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/data
COPY package.json ./
COPY server ./server
COPY public ./public
COPY --from=vendor /app/public/vendor ./public/vendor
USER 1000:1000
EXPOSE 8443 8080
CMD ["node", "server/server.js"]
