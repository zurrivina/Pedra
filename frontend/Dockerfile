# Production image: Vite build served by Caddy (see ../docker-compose.prod.yml).
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Same origin as the page: Caddy proxies /api to the backend.
ENV VITE_API_URL=/api/v1
RUN npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv/dist
