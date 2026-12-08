-- CreateEnum
CREATE TYPE "nivel_pedido" AS ENUM ('BRONZE', 'SILVER', 'GOLD');

-- CreateEnum
CREATE TYPE "status_pedido" AS ENUM ('CRIADO', 'AGUARDANDO_CODIGO', 'CODIGO_RECEBIDO', 'CONCLUIDO', 'CANCELADO', 'EXPIRADO');

-- CreateEnum
CREATE TYPE "motivo_cancelamento_pedido" AS ENUM ('CLIENTE', 'SEM_NUMERO_DISPONIVEL');

-- CreateEnum
CREATE TYPE "tipo_evento_pedido" AS ENUM ('CRIADO', 'NUMERO_OBTIDO', 'AGUARDANDO_CODIGO', 'NOVO_NUMERO', 'CODIGO_RECEBIDO', 'NOVO_SMS_SOLICITADO', 'NOVO_CODIGO_RECEBIDO', 'CONCLUIDO', 'CANCELADO', 'EXPIRADO', 'ESTORNADO');

-- CreateTable
CREATE TABLE "precos_niveis" (
    "nivel" "nivel_pedido" NOT NULL,
    "preco_centavos" BIGINT,
    "atualizado_por_usuario_id" UUID,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "precos_niveis_pkey" PRIMARY KEY ("nivel")
);

-- CreateTable
CREATE TABLE "pedidos" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "chave_api_id" UUID,
    "nivel" "nivel_pedido" NOT NULL,
    "status" "status_pedido" NOT NULL,
    "motivo_cancelamento" "motivo_cancelamento_pedido",
    "preco_centavos" BIGINT NOT NULL,
    "numero_telefone" TEXT,
    "tentativa_atual_id" UUID,
    "tentativa_atual_ordem" INTEGER NOT NULL DEFAULT 0,
    "tentativas_maximas" INTEGER NOT NULL,
    "janela_expira_em" TIMESTAMPTZ(3) NOT NULL,
    "tentativa_prazo_em" TIMESTAMPTZ(3),
    "cancelavel_apos" TIMESTAMPTZ(3),
    "suporta_novo_sms" BOOLEAN NOT NULL DEFAULT false,
    "codigo_recebido" TEXT,
    "codigo_recebido_em" TIMESTAMPTZ(3),
    "codigo_apagado_em" TIMESTAMPTZ(3),
    "novo_sms_solicitado_em" TIMESTAMPTZ(3),
    "ativacao_waba" JSONB,
    "aceite_venda_concluida_em" TIMESTAMPTZ(3) NOT NULL,
    "finalizado_em" TIMESTAMPTZ(3),
    "estorno_centavos" BIGINT,
    "estornado_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "pedidos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eventos_pedido" (
    "id" UUID NOT NULL,
    "pedido_id" UUID NOT NULL,
    "tipo" "tipo_evento_pedido" NOT NULL,
    "ocorrido_em" TIMESTAMPTZ(3) NOT NULL,
    "dados" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "eventos_pedido_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pedidos_organizacao_criado_idx" ON "pedidos"("organizacao_id", "criado_em" DESC);

-- CreateIndex
CREATE INDEX "pedidos_organizacao_status_criado_idx" ON "pedidos"("organizacao_id", "status", "criado_em" DESC);

-- CreateIndex
CREATE INDEX "pedidos_organizacao_nivel_criado_idx" ON "pedidos"("organizacao_id", "nivel", "criado_em" DESC);

-- CreateIndex
CREATE INDEX "pedidos_organizacao_usuario_criado_idx" ON "pedidos"("organizacao_id", "usuario_id", "criado_em" DESC);

-- CreateIndex
CREATE INDEX "pedidos_status_janela_idx" ON "pedidos"("status", "janela_expira_em");

-- CreateIndex
CREATE INDEX "eventos_pedido_pedido_ocorrido_idx" ON "eventos_pedido"("pedido_id", "ocorrido_em");

-- AddForeignKey
ALTER TABLE "precos_niveis" ADD CONSTRAINT "precos_niveis_atualizado_por_usuario_id_fkey" FOREIGN KEY ("atualizado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_organizacao_id_fkey" FOREIGN KEY ("organizacao_id") REFERENCES "organizacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eventos_pedido" ADD CONSTRAINT "eventos_pedido_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "pedidos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tentativas" ADD CONSTRAINT "tentativas_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "pedidos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- À mão (spec 006; o Prisma não expressa CHECK nem índice parcial no schema).
-- RF28: preço do nível de R$ 1,00 a R$ 1.000,00 (nulo = nível indisponível).
ALTER TABLE "precos_niveis" ADD CONSTRAINT "precos_niveis_preco_faixa_ck" CHECK ("preco_centavos" BETWEEN 100 AND 100000);

-- Valores do pedido sempre positivos; o estorno nunca passa do preço.
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_preco_positivo_ck" CHECK ("preco_centavos" > 0);
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_estorno_faixa_ck" CHECK ("estorno_centavos" IS NULL OR ("estorno_centavos" > 0 AND "estorno_centavos" <= "preco_centavos"));

-- RF06 (ADR-001): contagem dos pedidos em andamento da organização.
CREATE INDEX "pedidos_em_andamento_idx" ON "pedidos"("organizacao_id") WHERE "status" IN ('CRIADO', 'AGUARDANDO_CODIGO');

-- RF30: limpeza diária dos códigos antigos.
CREATE INDEX "pedidos_codigo_recebido_idx" ON "pedidos"("codigo_recebido_em") WHERE "codigo_recebido" IS NOT NULL;
