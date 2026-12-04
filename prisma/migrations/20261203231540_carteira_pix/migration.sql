-- CreateEnum
CREATE TYPE "tipo_lancamento" AS ENUM ('CREDITO', 'RESERVA', 'CAPTURA', 'LIBERACAO', 'ESTORNO', 'AJUSTE');

-- CreateEnum
CREATE TYPE "tipo_autor_lancamento" AS ENUM ('USUARIO', 'CHAVE_API', 'SISTEMA');

-- CreateEnum
CREATE TYPE "status_recarga" AS ENUM ('PENDENTE', 'CONFIRMADA', 'EXPIRADA', 'FALHOU', 'EM_ANALISE');

-- CreateEnum
CREATE TYPE "adaptador_pix" AS ENUM ('MERCADO_PAGO', 'SIMULADO');

-- CreateTable
CREATE TABLE "carteiras" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "moeda" TEXT NOT NULL DEFAULT 'BRL',
    "criado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "carteiras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lancamentos" (
    "id" UUID NOT NULL,
    "carteira_id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "sequencia" BIGINT NOT NULL,
    "tipo" "tipo_lancamento" NOT NULL,
    "valor_centavos" BIGINT NOT NULL,
    "efeito_disponivel_centavos" BIGINT NOT NULL,
    "efeito_reservado_centavos" BIGINT NOT NULL,
    "saldo_disponivel_apos_centavos" BIGINT NOT NULL,
    "saldo_reservado_apos_centavos" BIGINT NOT NULL,
    "referencia_tipo" TEXT NOT NULL,
    "referencia_id" UUID NOT NULL,
    "descricao" TEXT NOT NULL,
    "motivo" TEXT,
    "autor_tipo" "tipo_autor_lancamento" NOT NULL,
    "autor_id" UUID,
    "criado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lancamentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "termos_aceites" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "versao" TEXT NOT NULL,
    "ip" TEXT,
    "aceito_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "termos_aceites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recargas" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "valor_centavos" BIGINT NOT NULL,
    "status" "status_recarga" NOT NULL,
    "adaptador" "adaptador_pix" NOT NULL,
    "referencia_gateway" TEXT,
    "pagamento_gateway_id" TEXT,
    "copia_e_cola" TEXT,
    "qr_code_base64" TEXT,
    "link_pagamento" TEXT,
    "expira_em" TIMESTAMPTZ(3),
    "confirmada_em" TIMESTAMPTZ(3),
    "valor_pago_centavos" BIGINT,
    "situacao_gateway" TEXT,
    "motivo_analise" TEXT,
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "recargas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "carteiras_organizacao_uq" ON "carteiras"("organizacao_id");

-- CreateIndex
CREATE INDEX "lancamentos_carteira_criado_idx" ON "lancamentos"("carteira_id", "criado_em" DESC);

-- CreateIndex
CREATE INDEX "lancamentos_organizacao_tipo_criado_idx" ON "lancamentos"("organizacao_id", "tipo", "criado_em");

-- CreateIndex
CREATE INDEX "lancamentos_referencia_idx" ON "lancamentos"("referencia_tipo", "referencia_id");

-- CreateIndex
CREATE UNIQUE INDEX "lancamentos_carteira_sequencia_uq" ON "lancamentos"("carteira_id", "sequencia");

-- CreateIndex
CREATE UNIQUE INDEX "lancamentos_tipo_referencia_uq" ON "lancamentos"("tipo", "referencia_tipo", "referencia_id");

-- CreateIndex
CREATE INDEX "termos_aceites_organizacao_idx" ON "termos_aceites"("organizacao_id");

-- CreateIndex
CREATE UNIQUE INDEX "termos_aceites_usuario_versao_uq" ON "termos_aceites"("usuario_id", "versao");

-- CreateIndex
CREATE INDEX "recargas_organizacao_criado_idx" ON "recargas"("organizacao_id", "criado_em" DESC);

-- CreateIndex
CREATE INDEX "recargas_usuario_idx" ON "recargas"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "recargas_adaptador_referencia_uq" ON "recargas"("adaptador", "referencia_gateway");

-- AddForeignKey
ALTER TABLE "carteiras" ADD CONSTRAINT "carteiras_organizacao_id_fkey" FOREIGN KEY ("organizacao_id") REFERENCES "organizacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lancamentos" ADD CONSTRAINT "lancamentos_carteira_id_fkey" FOREIGN KEY ("carteira_id") REFERENCES "carteiras"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "termos_aceites" ADD CONSTRAINT "termos_aceites_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "termos_aceites" ADD CONSTRAINT "termos_aceites_organizacao_id_fkey" FOREIGN KEY ("organizacao_id") REFERENCES "organizacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recargas" ADD CONSTRAINT "recargas_organizacao_id_fkey" FOREIGN KEY ("organizacao_id") REFERENCES "organizacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recargas" ADD CONSTRAINT "recargas_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- À mão (spec 004; o Prisma não expressa CHECK, gatilho nem índice parcial no schema).
-- RF02: valor sempre positivo e saldos nunca negativos; a última barreira se o código errar.
ALTER TABLE "lancamentos" ADD CONSTRAINT "lancamentos_valor_positivo_ck" CHECK ("valor_centavos" > 0);
ALTER TABLE "lancamentos" ADD CONSTRAINT "lancamentos_saldo_disponivel_ck" CHECK ("saldo_disponivel_apos_centavos" >= 0);
ALTER TABLE "lancamentos" ADD CONSTRAINT "lancamentos_saldo_reservado_ck" CHECK ("saldo_reservado_apos_centavos" >= 0);

-- RF02: livro-caixa imutável, com a função `recusar_alteracao()` da fundação.
CREATE TRIGGER lancamentos_imutavel
  BEFORE UPDATE OR DELETE ON "lancamentos"
  FOR EACH ROW EXECUTE FUNCTION recusar_alteracao();

-- RF-CAR-02: recarga de R$ 10,00 a R$ 2.000,00.
ALTER TABLE "recargas" ADD CONSTRAINT "recargas_valor_limite_ck" CHECK ("valor_centavos" BETWEEN 1000 AND 200000);

-- RF28: varredura das recargas pendentes mais antigas.
CREATE INDEX "recargas_pendentes_idx" ON "recargas"("criado_em") WHERE "status" = 'PENDENTE';
