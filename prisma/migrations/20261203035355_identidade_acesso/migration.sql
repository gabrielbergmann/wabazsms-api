-- CreateEnum
CREATE TYPE "status_usuario" AS ENUM ('ATIVO', 'BLOQUEADO');

-- CreateEnum
CREATE TYPE "perfil_plataforma" AS ENUM ('SUPER_ADMIN', 'SUPORTE');

-- CreateEnum
CREATE TYPE "tipo_documento" AS ENUM ('CPF', 'CNPJ');

-- CreateEnum
CREATE TYPE "provedor_identidade" AS ENUM ('GOOGLE');

-- CreateEnum
CREATE TYPE "tipo_token_verificacao" AS ENUM ('CONFIRMACAO_EMAIL', 'REDEFINICAO_SENHA');

-- CreateEnum
CREATE TYPE "status_organizacao" AS ENUM ('ATIVA', 'BLOQUEADA');

-- CreateEnum
CREATE TYPE "perfil_membro" AS ENUM ('ADMIN', 'OPERADOR', 'FINANCEIRO');

-- CreateEnum
CREATE TYPE "status_membro" AS ENUM ('ATIVO', 'DESATIVADO');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "senha_hash" TEXT,
    "documento_tipo" "tipo_documento",
    "documento_numero" TEXT,
    "email_confirmado_em" TIMESTAMPTZ(3),
    "status" "status_usuario" NOT NULL,
    "perfil_plataforma" "perfil_plataforma",
    "ultimo_login_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "identidades_externas" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "provedor" "provedor_identidade" NOT NULL,
    "sujeito" TEXT NOT NULL,
    "email_no_vinculo" TEXT NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "identidades_externas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fatores_dois_fatores" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "segredo_cifrado" TEXT NOT NULL,
    "ativado_em" TIMESTAMPTZ(3),
    "ultimo_passo_usado" BIGINT,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fatores_dois_fatores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codigos_recuperacao" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "hash" TEXT NOT NULL,
    "usado_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "codigos_recuperacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tokens_verificacao" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "tipo" "tipo_token_verificacao" NOT NULL,
    "hash" TEXT NOT NULL,
    "expira_em" TIMESTAMPTZ(3) NOT NULL,
    "usado_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tokens_verificacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organizacoes" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "documento_tipo" "tipo_documento" NOT NULL,
    "documento_numero" TEXT NOT NULL,
    "email_contato" TEXT NOT NULL,
    "telefone" TEXT,
    "status" "status_organizacao" NOT NULL,
    "criada_por_usuario_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "organizacoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membros" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "perfil" "perfil_membro" NOT NULL,
    "status" "status_membro" NOT NULL,
    "ultimo_acesso_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "membros_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "usuarios_perfil_plataforma_idx" ON "usuarios"("perfil_plataforma");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_uq" ON "usuarios"("email");

-- CreateIndex
CREATE UNIQUE INDEX "identidades_externas_provedor_sujeito_uq" ON "identidades_externas"("provedor", "sujeito");

-- CreateIndex
CREATE UNIQUE INDEX "identidades_externas_usuario_provedor_uq" ON "identidades_externas"("usuario_id", "provedor");

-- CreateIndex
CREATE UNIQUE INDEX "fatores_dois_fatores_usuario_uq" ON "fatores_dois_fatores"("usuario_id");

-- CreateIndex
CREATE INDEX "codigos_recuperacao_usuario_usado_idx" ON "codigos_recuperacao"("usuario_id", "usado_em");

-- CreateIndex
CREATE INDEX "tokens_verificacao_usuario_tipo_idx" ON "tokens_verificacao"("usuario_id", "tipo");

-- CreateIndex
CREATE UNIQUE INDEX "tokens_verificacao_hash_uq" ON "tokens_verificacao"("hash");

-- CreateIndex
CREATE INDEX "organizacoes_criada_por_idx" ON "organizacoes"("criada_por_usuario_id");

-- CreateIndex
CREATE INDEX "membros_usuario_status_idx" ON "membros"("usuario_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "membros_organizacao_usuario_uq" ON "membros"("organizacao_id", "usuario_id");

-- AddForeignKey
ALTER TABLE "identidades_externas" ADD CONSTRAINT "identidades_externas_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fatores_dois_fatores" ADD CONSTRAINT "fatores_dois_fatores_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codigos_recuperacao" ADD CONSTRAINT "codigos_recuperacao_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tokens_verificacao" ADD CONSTRAINT "tokens_verificacao_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organizacoes" ADD CONSTRAINT "organizacoes_criada_por_usuario_id_fkey" FOREIGN KEY ("criada_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membros" ADD CONSTRAINT "membros_organizacao_id_fkey" FOREIGN KEY ("organizacao_id") REFERENCES "organizacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membros" ADD CONSTRAINT "membros_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
