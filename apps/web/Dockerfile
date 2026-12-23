FROM node:22-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

# NEXT_PUBLIC_* vars are inlined into the client bundle at build time, not read at container
# startup - so this has to be a build ARG, not a docker-compose `environment:` entry.
ARG NEXT_PUBLIC_API_URL=http://localhost:3000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

COPY . .
# public/ holds only optional static files; git drops it when empty, and the runtime stage copies it
RUN mkdir -p public && npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static

EXPOSE 3000
CMD ["node", "server.js"]
