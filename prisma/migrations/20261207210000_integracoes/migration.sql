-- CreateEnum
CREATE TYPE "escopo_chave_api" AS ENUM ('NUMEROS_COMPRAR', 'PEDIDOS_LER', 'CARTEIRA_LER');

-- CreateEnum
CREATE TYPE "status_entrega_webhook" AS ENUM ('PENDENTE', 'ENTREGUE', 'FALHOU');

-- CreateTable
CREATE TABLE "chaves_api" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "prefixo" TEXT NOT NULL,
    "hash_segredo" TEXT NOT NULL,
    "escopos" "escopo_chave_api"[],
    "ips_permitidos" TEXT[],
    "criada_por_usuario_id" UUID NOT NULL,
    "criada_em" TIMESTAMPTZ(3) NOT NULL,
    "revogada_em" TIMESTAMPTZ(3),
    "revogada_por_usuario_id" UUID,
    "ultimo_uso_em" TIMESTAMPTZ(3),
    "ultimo_uso_ip" TEXT,

    CONSTRAINT "chaves_api_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhooks_saida" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "descricao" TEXT,
    "eventos" TEXT[],
    "segredo_cifrado" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL,
    "falhas_seguidas" INTEGER NOT NULL,
    "desativado_motivo" TEXT,
    "desativado_em" TIMESTAMPTZ(3),
    "criado_por_usuario_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "webhooks_saida_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "entregas_webhook" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "webhook_id" UUID NOT NULL,
    "evento_id" UUID NOT NULL,
    "evento_origem" TEXT NOT NULL,
    "tipo_evento" TEXT NOT NULL,
    "corpo" TEXT NOT NULL,
    "status" "status_entrega_webhook" NOT NULL,
    "tentativas" INTEGER NOT NULL,
    "reenvios" INTEGER NOT NULL,
    "ultimo_status_http" INTEGER,
    "ultimo_erro" TEXT,
    "entregue_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "entregas_webhook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tentativas_entrega_webhook" (
    "id" UUID NOT NULL,
    "entrega_id" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "status_http" INTEGER,
    "duracao_ms" INTEGER NOT NULL,
    "erro" TEXT,
    "iniciada_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tentativas_entrega_webhook_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "chaves_api_organizacao_criada_idx" ON "chaves_api"("organizacao_id", "criada_em");

-- CreateIndex
CREATE UNIQUE INDEX "chaves_api_prefixo_uq" ON "chaves_api"("prefixo");

-- CreateIndex
CREATE INDEX "webhooks_saida_organizacao_ativo_idx" ON "webhooks_saida"("organizacao_id", "ativo");

-- CreateIndex
CREATE INDEX "entregas_webhook_webhook_criado_idx" ON "entregas_webhook"("webhook_id", "criado_em" DESC);

-- CreateIndex
CREATE INDEX "entregas_webhook_criado_idx" ON "entregas_webhook"("criado_em");

-- CreateIndex
CREATE UNIQUE INDEX "entregas_webhook_webhook_origem_uq" ON "entregas_webhook"("webhook_id", "evento_origem");

-- CreateIndex
CREATE UNIQUE INDEX "tentativas_entrega_webhook_entrega_numero_uq" ON "tentativas_entrega_webhook"("entrega_id", "numero");

-- AddForeignKey
ALTER TABLE "chaves_api" ADD CONSTRAINT "chaves_api_organizacao_id_fkey" FOREIGN KEY ("organizacao_id") REFERENCES "organizacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chaves_api" ADD CONSTRAINT "chaves_api_criada_por_usuario_id_fkey" FOREIGN KEY ("criada_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chaves_api" ADD CONSTRAINT "chaves_api_revogada_por_usuario_id_fkey" FOREIGN KEY ("revogada_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhooks_saida" ADD CONSTRAINT "webhooks_saida_organizacao_id_fkey" FOREIGN KEY ("organizacao_id") REFERENCES "organizacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhooks_saida" ADD CONSTRAINT "webhooks_saida_criado_por_usuario_id_fkey" FOREIGN KEY ("criado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entregas_webhook" ADD CONSTRAINT "entregas_webhook_webhook_id_fkey" FOREIGN KEY ("webhook_id") REFERENCES "webhooks_saida"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tentativas_entrega_webhook" ADD CONSTRAINT "tentativas_entrega_webhook_entrega_id_fkey" FOREIGN KEY ("entrega_id") REFERENCES "entregas_webhook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_chave_api_id_fkey" FOREIGN KEY ("chave_api_id") REFERENCES "chaves_api"("id") ON DELETE SET NULL ON UPDATE CASCADE;




-- À mão (spec 009; o Prisma não expressa CHECK no schema).
-- Chave de API (ADR-002): prefixo de 12 hex, SHA-256 hex do segredo, nome de 2 a 80
-- caracteres, 1 a 3 escopos, até 20 IPs; quem revogou só existe com a data da revogação.
ALTER TABLE "chaves_api" ADD CONSTRAINT "chaves_api_prefixo_ck" CHECK ("prefixo" ~ '^[0-9a-f]{12}$');
ALTER TABLE "chaves_api" ADD CONSTRAINT "chaves_api_hash_segredo_ck" CHECK ("hash_segredo" ~ '^[0-9a-f]{64}$');
ALTER TABLE "chaves_api" ADD CONSTRAINT "chaves_api_nome_ck" CHECK (char_length("nome") BETWEEN 2 AND 80);
ALTER TABLE "chaves_api" ADD CONSTRAINT "chaves_api_escopos_ck" CHECK ("escopos" IS NOT NULL AND cardinality("escopos") BETWEEN 1 AND 3);
ALTER TABLE "chaves_api" ADD CONSTRAINT "chaves_api_ips_permitidos_ck" CHECK ("ips_permitidos" IS NOT NULL AND cardinality("ips_permitidos") <= 20);
ALTER TABLE "chaves_api" ADD CONSTRAINT "chaves_api_revogada_ck" CHECK ("revogada_por_usuario_id" IS NULL OR "revogada_em" IS NOT NULL);

-- Webhook (RF18, RF19, RF24): URL http(s) de até 2048 caracteres, descrição até 120, 1 a 5
-- eventos, segredo cifrado presente, contagem não negativa; ativo não tem desativação.
ALTER TABLE "webhooks_saida" ADD CONSTRAINT "webhooks_saida_url_ck" CHECK (char_length("url") <= 2048 AND "url" ~ '^https?://');
ALTER TABLE "webhooks_saida" ADD CONSTRAINT "webhooks_saida_descricao_ck" CHECK ("descricao" IS NULL OR char_length("descricao") <= 120);
ALTER TABLE "webhooks_saida" ADD CONSTRAINT "webhooks_saida_eventos_ck" CHECK ("eventos" IS NOT NULL AND cardinality("eventos") BETWEEN 1 AND 5);
ALTER TABLE "webhooks_saida" ADD CONSTRAINT "webhooks_saida_segredo_ck" CHECK (char_length("segredo_cifrado") > 0);
ALTER TABLE "webhooks_saida" ADD CONSTRAINT "webhooks_saida_falhas_ck" CHECK ("falhas_seguidas" >= 0);
ALTER TABLE "webhooks_saida" ADD CONSTRAINT "webhooks_saida_ativo_ck" CHECK (NOT "ativo" OR ("desativado_em" IS NULL AND "desativado_motivo" IS NULL));

-- Entrega (RF20 a RF25): eventos do catálogo e o de teste, contadores não negativos, data de
-- entrega quando `ENTREGUE` e erro resumido de até 300 caracteres.
ALTER TABLE "entregas_webhook" ADD CONSTRAINT "entregas_webhook_tipo_evento_ck" CHECK ("tipo_evento" IN ('pedido.numero_obtido', 'pedido.codigo_recebido', 'pedido.cancelado', 'pedido.expirado', 'carteira.recarga_confirmada', 'webhook.teste'));
ALTER TABLE "entregas_webhook" ADD CONSTRAINT "entregas_webhook_contadores_ck" CHECK ("tentativas" >= 0 AND "reenvios" >= 0);
ALTER TABLE "entregas_webhook" ADD CONSTRAINT "entregas_webhook_entregue_ck" CHECK ("status" <> 'ENTREGUE' OR "entregue_em" IS NOT NULL);
ALTER TABLE "entregas_webhook" ADD CONSTRAINT "entregas_webhook_ultimo_erro_ck" CHECK ("ultimo_erro" IS NULL OR char_length("ultimo_erro") <= 300);

-- Tentativa (RF22): número a partir de 1, duração não negativa, status HTTP válido e erro
-- resumido de até 300 caracteres, nunca o corpo da resposta.
ALTER TABLE "tentativas_entrega_webhook" ADD CONSTRAINT "tentativas_entrega_webhook_numero_ck" CHECK ("numero" >= 1);
ALTER TABLE "tentativas_entrega_webhook" ADD CONSTRAINT "tentativas_entrega_webhook_duracao_ck" CHECK ("duracao_ms" >= 0);
ALTER TABLE "tentativas_entrega_webhook" ADD CONSTRAINT "tentativas_entrega_webhook_status_ck" CHECK ("status_http" IS NULL OR "status_http" BETWEEN 100 AND 599);
ALTER TABLE "tentativas_entrega_webhook" ADD CONSTRAINT "tentativas_entrega_webhook_erro_ck" CHECK ("erro" IS NULL OR char_length("erro") <= 300);
