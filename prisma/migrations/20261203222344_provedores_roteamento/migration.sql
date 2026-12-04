-- CreateEnum
CREATE TYPE "codigo_provedor" AS ENUM ('SMS24H', 'SVN', 'CHIPSMS', 'ONLINESIM', 'SIMULADO');

-- CreateEnum
CREATE TYPE "moeda_provedor" AS ENUM ('BRL', 'USD');

-- CreateEnum
CREATE TYPE "motivo_retirada_provedor" AS ENUM ('FALHAS', 'SEM_SALDO', 'CREDENCIAL_INVALIDA');

-- CreateEnum
CREATE TYPE "status_tentativa" AS ENUM ('COMPRANDO', 'AGUARDANDO_CODIGO', 'CODIGO_RECEBIDO', 'CANCELAMENTO_PENDENTE', 'CANCELADA', 'CONCLUIDA', 'FALHOU', 'INCERTA');

-- CreateEnum
CREATE TYPE "motivo_encerramento_tentativa" AS ENUM ('CLIENTE', 'EXPIRACAO', 'TROCA', 'PROVEDOR');

-- CreateEnum
CREATE TYPE "categoria_erro_provedor" AS ENUM ('SEM_NUMERO', 'SEM_SALDO', 'CREDENCIAL_INVALIDA', 'LIMITE', 'INDISPONIVEL', 'RESPOSTA_DESCONHECIDA');

-- CreateTable
CREATE TABLE "provedores" (
    "id" UUID NOT NULL,
    "codigo" "codigo_provedor" NOT NULL,
    "nome" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT false,
    "prioridade" INTEGER NOT NULL,
    "credencial_cifrada" TEXT,
    "segredo_webhook_cifrado" TEXT,
    "token_webhook_hash" TEXT,
    "configuracao" JSONB NOT NULL DEFAULT '{}',
    "moeda" "moeda_provedor" NOT NULL,
    "retirado_ate" TIMESTAMPTZ(3),
    "motivo_retirada" "motivo_retirada_provedor",
    "falhas_seguidas" INTEGER NOT NULL DEFAULT 0,
    "saldo_centavos" BIGINT,
    "saldo_moeda" "moeda_provedor",
    "saldo_brl_centavos" BIGINT,
    "saldo_lido_em" TIMESTAMPTZ(3),
    "alerta_saldo_enviado_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "provedores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tentativas" (
    "id" UUID NOT NULL,
    "pedido_id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "provedor_id" UUID NOT NULL,
    "ordem" INTEGER NOT NULL,
    "premium" BOOLEAN NOT NULL DEFAULT false,
    "status" "status_tentativa" NOT NULL,
    "motivo_encerramento" "motivo_encerramento_tentativa",
    "referencia_externa" TEXT,
    "numero_telefone" TEXT,
    "operadora" TEXT,
    "custo_centavos" BIGINT,
    "custo_moeda" "moeda_provedor",
    "cotacao_usada" DECIMAL(12,6),
    "custo_brl_centavos" BIGINT,
    "custo_adicional_brl_centavos" BIGINT NOT NULL DEFAULT 0,
    "codigo" TEXT,
    "texto_sms" TEXT,
    "codigo_recebido_em" TIMESTAMPTZ(3),
    "codigo_atualizado_em" TIMESTAMPTZ(3),
    "numero_obtido_em" TIMESTAMPTZ(3),
    "prazo_maximo_provedor_em" TIMESTAMPTZ(3),
    "cancelavel_apos" TIMESTAMPTZ(3),
    "novo_sms_solicitado_em" TIMESTAMPTZ(3),
    "motivo_falha" "categoria_erro_provedor",
    "finalizada_em" TIMESTAMPTZ(3),
    "codigos_apagados_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tentativas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cotacoes_dolar" (
    "id" UUID NOT NULL,
    "valor" DECIMAL(12,6) NOT NULL,
    "informada_em" DATE NOT NULL,
    "registrada_por_usuario_id" UUID,
    "criado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cotacoes_dolar_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "provedores_codigo_uq" ON "provedores"("codigo");

-- CreateIndex
CREATE INDEX "tentativas_pedido_ordem_idx" ON "tentativas"("pedido_id", "ordem");

-- CreateIndex
CREATE INDEX "tentativas_provedor_criado_idx" ON "tentativas"("provedor_id", "criado_em");

-- CreateIndex
CREATE INDEX "tentativas_status_atualizado_idx" ON "tentativas"("status", "atualizado_em");

-- CreateIndex
CREATE UNIQUE INDEX "tentativas_provedor_referencia_uq" ON "tentativas"("provedor_id", "referencia_externa");

-- CreateIndex
CREATE INDEX "cotacoes_dolar_vigente_idx" ON "cotacoes_dolar"("informada_em" DESC, "criado_em" DESC);

-- AddForeignKey
ALTER TABLE "tentativas" ADD CONSTRAINT "tentativas_provedor_id_fkey" FOREIGN KEY ("provedor_id") REFERENCES "provedores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Manual: índice parcial da limpeza de códigos (RF30). O Prisma não expressa índice parcial.
CREATE INDEX "tentativas_codigo_recebido_idx" ON "tentativas"("codigo_recebido_em") WHERE "codigo" IS NOT NULL;
