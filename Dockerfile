FROM node:22-alpine AS build
WORKDIR /toy
COPY package.json package-lock.json ./
COPY public/ public/
RUN npm ci --no-audit --no-fund

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /toy/public/ /usr/share/nginx/html/
