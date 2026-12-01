# Build context: repository root (npm workspaces need the root lockfile).

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/
COPY packages/shared/package.json packages/shared/
RUN npm ci --workspace=@learning-tracker/frontend --include-workspace-root
COPY packages/shared packages/shared
COPY apps/frontend apps/frontend
# Empty = the browser calls same-origin /api, which nginx proxies to the backend.
ARG VITE_API_BASE_URL=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN npm run build -w @learning-tracker/frontend

FROM nginx:1.29-alpine AS runtime
COPY docker/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/frontend/dist /usr/share/nginx/html
EXPOSE 80
