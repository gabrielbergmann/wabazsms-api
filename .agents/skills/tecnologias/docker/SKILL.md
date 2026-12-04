---
name: docker
description: >-
  Padrões de Docker e deploy no EasyPanel para o WabazSMS: Dockerfile multistage
  básico da API NestJS com pnpm (Node 26 LTS, cache do pnpm, imagem final sem
  dependências de desenvolvimento, usuário node, tini), .dockerignore,
  docker-compose local com PostgreSQL, Redis e MinIO, e conceitos de deploy no
  EasyPanel (variáveis, domínios, serviços Postgres e Redis). Use ao criar ou alterar
  Dockerfile, .dockerignore, docker-compose.yml, variáveis de ambiente de deploy ou
  porta da aplicação. Palavras-gatilho: docker, dockerfile, imagem, container,
  compose, easypanel, deploy, healthcheck, multistage. Não use para executar deploy:
  isso é do Gabriel.
---

# Docker

## Visão geral

Dockerfile **básico** (multistage, sem exagero) e compose só para infraestrutura local.
Deploy no EasyPanel a partir do Dockerfile, operado pelo Gabriel (AGENTS §4). Guia:
`../wabazsms-docs/guias/tecnologias/docker-easypanel.md`.

## Regras (faça)

- Três estágios: `build` (todas as dependências + `pnpm run build`),
  `dependencias-producao` (`pnpm install --prod --frozen-lockfile`) e final (copia
  `node_modules` de produção, `dist` e `package.json`).
- Base `node:26-alpine`; pnpm copiado da imagem oficial, não instalado por npm:

  ```dockerfile
  FROM node:26-alpine AS base
  COPY --from=ghcr.io/pnpm/pnpm:12-alpine /opt/pnpm /opt/pnpm
  RUN for bin in pnpm pn pnpx pnx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done
  WORKDIR /app
  ```

- Copie `package.json`, `pnpm-lock.yaml` (e `pnpm-workspace.yaml`, se existir) antes
  do código, e instale com cache mount:
  `RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm pnpm install --store-dir /var/cache/pnpm --frozen-lockfile`.
- Estágio final roda como `USER node`, com `ENV NODE_ENV=production`,
  `ENTRYPOINT ["/sbin/tini", "--"]` e `CMD ["node", "dist/main.js"]`, para o `SIGTERM`
  chegar ao Nest e os workers do BullMQ fecharem.
- A API escuta em `0.0.0.0` na porta da variável validada com Zod; a porta do domínio
  no EasyPanel é a mesma.
- `.dockerignore` com `node_modules`, `dist`, `coverage`, `.git`, `.env*`, `.agents`,
  `.spec`, `.claude`, testes e `*.md`.
- Compose local: `postgres:18-alpine` (mesma major da produção) com volume em `/var/lib/postgresql` (regra do
  18+), `redis:8.12-alpine` com `--appendonly yes --maxmemory-policy noeviction`, e
  MinIO em *profile* até a imagem ser definida no guia do MinIO.
- Variável nova: atualize o esquema Zod e o `.env.example` e **avise o Gabriel** para
  cadastrar no EasyPanel antes do deploy.
- `HEALTHCHECK` é opcional; se usar, com `node -e "fetch(...)"` (Alpine não tem curl).

## Anti-padrões (não faça)

- Rodar como root, `CMD ["pnpm", "start"]` ou `CMD` em forma shell.

  ```dockerfile
  # errado: root, sinal não chega ao Node, devDependencies na imagem final
  FROM node:26
  COPY . .
  RUN pnpm install
  CMD pnpm start
  ```

- `.env` ou segredo copiado para a imagem, ou impresso em passo de build (as variáveis
  do EasyPanel também chegam ao build).
- Segredo em variável `VITE_*` no app (vai para o JavaScript público).
- Presumir a imagem `minio/minio` (não é mais publicada).
- Expor PostgreSQL ou Redis à internet; usar a URL externa em vez da interna.
- Fazer deploy, mudar variável, domínio ou serviço no EasyPanel, ou rodar
  `docker build`/`docker compose` sem pedido explícito.
- "Otimizar" o Dockerfile além do básico sem spec.

## Referências

- Guia: `../wabazsms-docs/guias/tecnologias/docker-easypanel.md`
- PRD: `../wabazsms-docs/prd.md` (Stack técnica, ADR-009, ADR-014)
- Constituição: `.agents/rules/AGENTS.md` (§4)
- Skills relacionadas: `.agents/skills/tecnologias/redis/`,
  `.agents/skills/tecnologias/postgresql/`, `.agents/skills/tecnologias/prisma/`,
  `.agents/skills/tecnologias/bullmq/`, `.agents/skills/seguranca/`
