-- CreateEnum
CREATE TYPE "status_convite" AS ENUM ('PENDENTE', 'ACEITO', 'CANCELADO');

-- CreateTable
CREATE TABLE "notificacoes" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "organizacao_id" UUID,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "mensagem" TEXT NOT NULL,
    "link" TEXT,
    "referencia_tipo" TEXT NOT NULL,
    "referencia_id" TEXT NOT NULL,
    "chave_deduplicacao" TEXT NOT NULL,
    "lida_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "notificacoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "convites" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "perfil" "perfil_membro" NOT NULL,
    "status" "status_convite" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expira_em" TIMESTAMPTZ(3) NOT NULL,
    "envios" INTEGER NOT NULL,
    "ultimo_envio_em" TIMESTAMPTZ(3) NOT NULL,
    "convidado_por_usuario_id" UUID NOT NULL,
    "aceito_por_usuario_id" UUID,
    "aceito_em" TIMESTAMPTZ(3),
    "cancelado_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "convites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notificacoes_usuario_organizacao_criado_idx" ON "notificacoes"("usuario_id", "organizacao_id", "criado_em" DESC);

-- CreateIndex
CREATE INDEX "notificacoes_organizacao_idx" ON "notificacoes"("organizacao_id");

-- CreateIndex
CREATE INDEX "notificacoes_criado_idx" ON "notificacoes"("criado_em");

-- CreateIndex
CREATE UNIQUE INDEX "notificacoes_usuario_chave_uq" ON "notificacoes"("usuario_id", "chave_deduplicacao");

-- CreateIndex
CREATE INDEX "convites_organizacao_status_criado_idx" ON "convites"("organizacao_id", "status", "criado_em");

-- CreateIndex
CREATE INDEX "convites_convidado_por_idx" ON "convites"("convidado_por_usuario_id");

-- CreateIndex
CREATE INDEX "convites_aceito_por_idx" ON "convites"("aceito_por_usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "convites_token_hash_uq" ON "convites"("token_hash");

-- AddForeignKey
ALTER TABLE "notificacoes" ADD CONSTRAINT "notificacoes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificacoes" ADD CONSTRAINT "notificacoes_organizacao_id_fkey" FOREIGN KEY ("organizacao_id") REFERENCES "organizacoes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "convites" ADD CONSTRAINT "convites_organizacao_id_fkey" FOREIGN KEY ("organizacao_id") REFERENCES "organizacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "convites" ADD CONSTRAINT "convites_convidado_por_usuario_id_fkey" FOREIGN KEY ("convidado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "convites" ADD CONSTRAINT "convites_aceito_por_usuario_id_fkey" FOREIGN KEY ("aceito_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Índices parciais acrescentados à mão (o Prisma não os expressa no schema; spec 003).
-- Um só convite PENDENTE por e-mail em cada organização (RF16; o pendente vencido é
-- cancelado pelo caso de uso antes de criar o novo).
CREATE UNIQUE INDEX "convites_organizacao_email_pendente_uq" ON "convites"("organizacao_id", "email") WHERE "status" = 'PENDENTE';

-- Contagem de não lidas do sino (RF25).
CREATE INDEX "notificacoes_nao_lidas_idx" ON "notificacoes"("usuario_id") WHERE "lida_em" IS NULL;
