-- CreateEnum
CREATE TYPE "status_bm_meta" AS ENUM ('CONECTADA', 'EXIGE_REAUTORIZACAO');

-- CreateEnum
CREATE TYPE "situacao_conta_meta" AS ENUM ('NORMAL', 'RESTRITA', 'BANIMENTO_AGENDADO', 'BANIDA');

-- CreateEnum
CREATE TYPE "etapa_ativacao_waba" AS ENUM ('AGUARDANDO_NUMERO', 'NUMERO_ADICIONADO', 'CODIGO_SOLICITADO', 'CODIGO_RECEBIDO', 'CODIGO_CONFIRMADO', 'REGISTRADO');

-- CreateEnum
CREATE TYPE "status_ativacao_waba" AS ENUM ('EM_ANDAMENTO', 'CONCLUIDA', 'FALHOU');

-- CreateTable
CREATE TABLE "meta_bms" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "meta_bm_id" TEXT NOT NULL,
    "nome" TEXT,
    "status" "status_bm_meta" NOT NULL,
    "token_cifrado" TEXT NOT NULL,
    "limite_mensagens" TEXT,
    "max_numeros" INTEGER,
    "motivo_reautorizacao" TEXT,
    "conectada_em" TIMESTAMPTZ(3) NOT NULL,
    "conectada_por_usuario_id" UUID NOT NULL,
    "reautorizada_em" TIMESTAMPTZ(3),
    "ultima_sincronizacao_em" TIMESTAMPTZ(3),
    "sincronizacao_solicitada_em" TIMESTAMPTZ(3),
    "erro_sincronizacao" TEXT,
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "meta_bms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meta_wabas" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "bm_id" UUID NOT NULL,
    "meta_waba_id" TEXT NOT NULL,
    "nome" TEXT,
    "saude" TEXT,
    "situacao_conta" "situacao_conta_meta" NOT NULL,
    "limite_mensagens" TEXT,
    "ultimo_alerta_tipo" TEXT,
    "ultimo_alerta_em" TIMESTAMPTZ(3),
    "webhooks_assinados_em" TIMESTAMPTZ(3),
    "sincronizada_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "meta_wabas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meta_numeros" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "waba_id" UUID NOT NULL,
    "meta_numero_id" TEXT NOT NULL,
    "waac_id" TEXT,
    "numero_exibicao" TEXT NOT NULL,
    "nome_verificado" TEXT,
    "status_nome" TEXT,
    "nome_solicitado" TEXT,
    "decisao_nome" TEXT,
    "motivo_recusa_nome" TEXT,
    "status_verificacao" TEXT,
    "status" TEXT,
    "qualidade" TEXT,
    "plataforma" TEXT,
    "vazao" TEXT,
    "saude" TEXT,
    "limite_mensagens" TEXT,
    "sincronizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "meta_numeros_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ativacoes_waba" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "pedido_id" UUID NOT NULL,
    "waba_id" UUID,
    "meta_waba_id" TEXT NOT NULL,
    "nome_exibicao" TEXT NOT NULL,
    "numero_telefone" TEXT,
    "meta_numero_id" TEXT,
    "etapa" "etapa_ativacao_waba" NOT NULL,
    "status" "status_ativacao_waba" NOT NULL,
    "etapa_em_execucao" BOOLEAN NOT NULL DEFAULT false,
    "pin_cifrado" TEXT,
    "erro_codigo" TEXT,
    "erro_mensagem" TEXT,
    "erro_meta_codigo" INTEGER,
    "tentativas_etapa" INTEGER NOT NULL DEFAULT 0,
    "numero_adicionado_em" TIMESTAMPTZ(3),
    "codigo_solicitado_em" TIMESTAMPTZ(3),
    "codigo_recebido_em" TIMESTAMPTZ(3),
    "codigo_confirmado_em" TIMESTAMPTZ(3),
    "registrado_em" TIMESTAMPTZ(3),
    "falhou_em" TIMESTAMPTZ(3),
    "criado_por_usuario_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ativacoes_waba_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "meta_bms_status_idx" ON "meta_bms"("status");

-- CreateIndex
CREATE UNIQUE INDEX "meta_bms_organizacao_meta_bm_uq" ON "meta_bms"("organizacao_id", "meta_bm_id");

-- CreateIndex
CREATE INDEX "meta_wabas_meta_waba_idx" ON "meta_wabas"("meta_waba_id");

-- CreateIndex
CREATE INDEX "meta_wabas_bm_idx" ON "meta_wabas"("bm_id");

-- CreateIndex
CREATE UNIQUE INDEX "meta_wabas_organizacao_meta_waba_uq" ON "meta_wabas"("organizacao_id", "meta_waba_id");

-- CreateIndex
CREATE INDEX "meta_numeros_waba_idx" ON "meta_numeros"("waba_id");

-- CreateIndex
CREATE UNIQUE INDEX "meta_numeros_organizacao_meta_numero_uq" ON "meta_numeros"("organizacao_id", "meta_numero_id");

-- CreateIndex
CREATE UNIQUE INDEX "ativacoes_waba_pedido_uq" ON "ativacoes_waba"("pedido_id");

-- CreateIndex
CREATE INDEX "ativacoes_waba_organizacao_status_criado_idx" ON "ativacoes_waba"("organizacao_id", "status", "criado_em" DESC);

-- CreateIndex
CREATE INDEX "ativacoes_waba_status_atualizado_idx" ON "ativacoes_waba"("status", "atualizado_em");

-- CreateIndex
CREATE INDEX "ativacoes_waba_waba_status_idx" ON "ativacoes_waba"("waba_id", "status");

-- AddForeignKey
ALTER TABLE "meta_bms" ADD CONSTRAINT "meta_bms_organizacao_id_fkey" FOREIGN KEY ("organizacao_id") REFERENCES "organizacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meta_bms" ADD CONSTRAINT "meta_bms_conectada_por_usuario_id_fkey" FOREIGN KEY ("conectada_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meta_wabas" ADD CONSTRAINT "meta_wabas_organizacao_id_fkey" FOREIGN KEY ("organizacao_id") REFERENCES "organizacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meta_wabas" ADD CONSTRAINT "meta_wabas_bm_id_fkey" FOREIGN KEY ("bm_id") REFERENCES "meta_bms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meta_numeros" ADD CONSTRAINT "meta_numeros_waba_id_fkey" FOREIGN KEY ("waba_id") REFERENCES "meta_wabas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ativacoes_waba" ADD CONSTRAINT "ativacoes_waba_organizacao_id_fkey" FOREIGN KEY ("organizacao_id") REFERENCES "organizacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ativacoes_waba" ADD CONSTRAINT "ativacoes_waba_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "pedidos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ativacoes_waba" ADD CONSTRAINT "ativacoes_waba_waba_id_fkey" FOREIGN KEY ("waba_id") REFERENCES "meta_wabas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ativacoes_waba" ADD CONSTRAINT "ativacoes_waba_criado_por_usuario_id_fkey" FOREIGN KEY ("criado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- À mão (spec 007; o Prisma não expressa CHECK no schema).
-- Tentativas da etapa nunca negativas; ativação concluída sempre registrada; falha com data.
ALTER TABLE "ativacoes_waba" ADD CONSTRAINT "ativacoes_waba_tentativas_ck" CHECK ("tentativas_etapa" >= 0);
ALTER TABLE "ativacoes_waba" ADD CONSTRAINT "ativacoes_waba_concluida_ck" CHECK ("status" <> 'CONCLUIDA' OR ("etapa" = 'REGISTRADO' AND "registrado_em" IS NOT NULL));
ALTER TABLE "ativacoes_waba" ADD CONSTRAINT "ativacoes_waba_falhou_ck" CHECK ("status" <> 'FALHOU' OR "falhou_em" IS NOT NULL);
