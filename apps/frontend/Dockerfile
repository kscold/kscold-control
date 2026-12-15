FROM node:26.15.0-alpine AS builder

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN npm install -g --ignore-scripts --no-audit --no-fund "$(node -p 'require("./package.json").packageManager')"
COPY vendor/deepmerge-safe vendor/deepmerge-safe
COPY apps/backend/package.json apps/backend/package.json
COPY apps/frontend/package.json apps/frontend/package.json

RUN pnpm install --frozen-lockfile --filter @kscold-control/frontend...

COPY apps/frontend apps/frontend
RUN pnpm --filter @kscold-control/frontend build

FROM nginx:1.30.9-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce

COPY --from=builder /app/apps/frontend/dist /usr/share/nginx/html
COPY apps/frontend/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
