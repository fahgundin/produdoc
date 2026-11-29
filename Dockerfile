# Ambiente de DEMONSTRAÇÃO (docs/demo.md), não é imagem de produção.
FROM node:24-alpine AS dependencias
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/dominio/package.json packages/dominio/
COPY packages/aplicacao/package.json packages/aplicacao/
COPY packages/contratos/package.json packages/contratos/
COPY apps/api/package.json apps/api/
COPY apps/painel/package.json apps/painel/
COPY apps/debug/package.json apps/debug/
RUN pnpm install --frozen-lockfile

FROM dependencias AS fontes
COPY . .

FROM fontes AS api
WORKDIR /app/apps/api
USER node
EXPOSE 3333
CMD ["node", "--import", "tsx", "src/servidor.ts"]

FROM fontes AS construcao-do-painel
RUN pnpm --filter @produdoc/painel build

FROM nginx:1.29-alpine AS painel
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=construcao-do-painel /app/apps/painel/dist /usr/share/nginx/html
