# Debian slim rather than Alpine: the chatbot's embedding model runs on onnxruntime-node, whose
# prebuilt binaries need glibc.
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
# Sample policies and their graph extraction, seeded into an empty knowledge base on first start.
COPY knowledge ./knowledge

EXPOSE 3000 50051

CMD ["node", "dist/main.js"]
