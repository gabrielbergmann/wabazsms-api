# syntax=docker/dockerfile:1
# Imagem da API do WabazSMS (skill docker; ADR-001.22 da spec 001).

FROM node:26-alpine AS base
COPY --from=ghcr.io/pnpm/pnpm:12-alpine /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done
WORKDIR /app

# Todas as dependências, cliente Prisma e build do Nest.
FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm install --store-dir /var/cache/pnpm --frozen-lockfile
COPY tsconfig.json tsconfig.build.json nest-cli.json .swcrc prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src
RUN pnpm run build

# Só as dependências de produção. O Prisma CLI (e o schema engine baixado no postinstall do
# @prisma/engines) fica para `pnpm banco:migrar` rodar no próprio container.
FROM base AS dependencias-producao
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm install --store-dir /var/cache/pnpm --frozen-lockfile --prod

FROM node:26-alpine AS final
RUN apk add --no-cache tini
COPY --from=ghcr.io/pnpm/pnpm:12-alpine /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done
WORKDIR /app
ENV NODE_ENV=production
COPY --from=dependencias-producao --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json prisma.config.ts ./
COPY --chown=node:node prisma ./prisma
USER node
EXPOSE 3333
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
