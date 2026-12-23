FROM node:22-slim AS build-stage
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim AS prod-stage
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build-stage /app/dist ./dist

EXPOSE 50051

CMD ["node", "dist/main.js"]
