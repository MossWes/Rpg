FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY serveur.js ./
USER node
EXPOSE 8080
CMD ["node", "serveur.js"]
