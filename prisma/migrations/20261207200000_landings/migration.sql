-- CreateEnum
CREATE TYPE "status_landing" AS ENUM ('RASCUNHO', 'PUBLICADA', 'VENCIDA', 'RETIRADA', 'APAGADA');

-- CreateEnum
CREATE TYPE "uso_imagem_landing" AS ENUM ('LOGO', 'GALERIA');

-- CreateEnum
CREATE TYPE "tipo_publicacao_landing" AS ENUM ('PUBLICACAO', 'RENOVACAO');

-- CreateTable
CREATE TABLE "landings" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "slug" TEXT,
    "status" "status_landing" NOT NULL,
    "dados" JSONB NOT NULL,
    "versao_dados" INTEGER NOT NULL,
    "publicada_primeira_vez_em" TIMESTAMPTZ(3),
    "vence_em" TIMESTAMPTZ(3),
    "vencida_em" TIMESTAMPTZ(3),
    "aviso_vencimento_para" TIMESTAMPTZ(3),
    "retirada_em" TIMESTAMPTZ(3),
    "retirada_motivo" TEXT,
    "retirada_por_usuario_id" UUID,
    "apagada_em" TIMESTAMPTZ(3),
    "criado_por_usuario_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "landings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "landing_imagens" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "landing_id" UUID NOT NULL,
    "uso" "uso_imagem_landing" NOT NULL,
    "chave_objeto" TEXT NOT NULL,
    "largura" INTEGER NOT NULL,
    "altura" INTEGER NOT NULL,
    "tamanho_bytes" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "landing_imagens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "landing_publicacoes" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "landing_id" UUID NOT NULL,
    "tipo" "tipo_publicacao_landing" NOT NULL,
    "prazo_horas" INTEGER NOT NULL,
    "preco_centavos" BIGINT NOT NULL,
    "vence_em_antes" TIMESTAMPTZ(3),
    "vence_em_depois" TIMESTAMPTZ(3) NOT NULL,
    "ciente_sem_garantia_em" TIMESTAMPTZ(3),
    "criado_por_usuario_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "landing_publicacoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "precos_landing" (
    "prazo_horas" INTEGER NOT NULL,
    "preco_centavos" BIGINT NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,
    "atualizado_por_usuario_id" UUID,

    CONSTRAINT "precos_landing_pkey" PRIMARY KEY ("prazo_horas")
);

-- CreateIndex
CREATE INDEX "landings_organizacao_status_criado_idx" ON "landings"("organizacao_id", "status", "criado_em" DESC);

-- CreateIndex
CREATE INDEX "landings_status_vence_idx" ON "landings"("status", "vence_em");

-- CreateIndex
CREATE INDEX "landings_status_vencida_idx" ON "landings"("status", "vencida_em");

-- CreateIndex
CREATE UNIQUE INDEX "landings_slug_uq" ON "landings"("slug");

-- CreateIndex
CREATE INDEX "landing_imagens_landing_uso_criado_idx" ON "landing_imagens"("landing_id", "uso", "criado_em");

-- CreateIndex
CREATE UNIQUE INDEX "landing_imagens_chave_objeto_uq" ON "landing_imagens"("chave_objeto");

-- CreateIndex
CREATE INDEX "landing_publicacoes_landing_criado_idx" ON "landing_publicacoes"("landing_id", "criado_em");

-- AddForeignKey
ALTER TABLE "landings" ADD CONSTRAINT "landings_organizacao_id_fkey" FOREIGN KEY ("organizacao_id") REFERENCES "organizacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "landings" ADD CONSTRAINT "landings_criado_por_usuario_id_fkey" FOREIGN KEY ("criado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "landings" ADD CONSTRAINT "landings_retirada_por_usuario_id_fkey" FOREIGN KEY ("retirada_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "landing_imagens" ADD CONSTRAINT "landing_imagens_landing_id_fkey" FOREIGN KEY ("landing_id") REFERENCES "landings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "landing_publicacoes" ADD CONSTRAINT "landing_publicacoes_landing_id_fkey" FOREIGN KEY ("landing_id") REFERENCES "landings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "landing_publicacoes" ADD CONSTRAINT "landing_publicacoes_criado_por_usuario_id_fkey" FOREIGN KEY ("criado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "precos_landing" ADD CONSTRAINT "precos_landing_atualizado_por_usuario_id_fkey" FOREIGN KEY ("atualizado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;



-- À mão (spec 008; o Prisma não expressa CHECK, gatilho nem dado inicial no schema).
-- Slug: 3 a 40 caracteres, minúsculas, dígitos e hífen, sem hífen nas pontas nem `xn--` (RF04);
-- nulo só quando apagada (RF22: slug liberado).
ALTER TABLE "landings" ADD CONSTRAINT "landings_slug_formato_ck" CHECK ("slug" IS NULL OR ("slug" ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' AND "slug" NOT LIKE 'xn--%'));
ALTER TABLE "landings" ADD CONSTRAINT "landings_slug_apagada_ck" CHECK (("status" = 'APAGADA') = ("slug" IS NULL));
ALTER TABLE "landings" ADD CONSTRAINT "landings_versao_dados_ck" CHECK ("versao_dados" >= 1);
-- Datas obrigatórias de cada estado.
ALTER TABLE "landings" ADD CONSTRAINT "landings_publicada_ck" CHECK ("status" <> 'PUBLICADA' OR ("vence_em" IS NOT NULL AND "publicada_primeira_vez_em" IS NOT NULL));
ALTER TABLE "landings" ADD CONSTRAINT "landings_vencida_ck" CHECK ("status" <> 'VENCIDA' OR ("vence_em" IS NOT NULL AND "vencida_em" IS NOT NULL));
ALTER TABLE "landings" ADD CONSTRAINT "landings_retirada_ck" CHECK ("status" <> 'RETIRADA' OR ("retirada_em" IS NOT NULL AND "retirada_motivo" IS NOT NULL));
ALTER TABLE "landings" ADD CONSTRAINT "landings_apagada_ck" CHECK ("status" <> 'APAGADA' OR "apagada_em" IS NOT NULL);

ALTER TABLE "landing_imagens" ADD CONSTRAINT "landing_imagens_dimensoes_ck" CHECK ("largura" > 0 AND "altura" > 0 AND "tamanho_bytes" > 0);

-- Publicação paga: prazo do RF-LP-02, preço positivo, prazo novo depois do anterior e aviso
-- de que a landing não garante aprovação pela Meta confirmado na publicação (RF-LP-08).
ALTER TABLE "landing_publicacoes" ADD CONSTRAINT "landing_publicacoes_prazo_ck" CHECK ("prazo_horas" IN (24, 48, 72));
ALTER TABLE "landing_publicacoes" ADD CONSTRAINT "landing_publicacoes_preco_ck" CHECK ("preco_centavos" > 0);
ALTER TABLE "landing_publicacoes" ADD CONSTRAINT "landing_publicacoes_vencimento_ck" CHECK ("vence_em_antes" IS NULL OR "vence_em_depois" > "vence_em_antes");
ALTER TABLE "landing_publicacoes" ADD CONSTRAINT "landing_publicacoes_ciente_ck" CHECK ("tipo" <> 'PUBLICACAO' OR "ciente_sem_garantia_em" IS NOT NULL);

-- Registro financeiro imutável (RNF-09), com a função `recusar_alteracao()` da fundação.
CREATE TRIGGER landing_publicacoes_imutavel
  BEFORE UPDATE OR DELETE ON "landing_publicacoes"
  FOR EACH ROW EXECUTE FUNCTION recusar_alteracao();

ALTER TABLE "precos_landing" ADD CONSTRAINT "precos_landing_prazo_ck" CHECK ("prazo_horas" IN (24, 48, 72));
ALTER TABLE "precos_landing" ADD CONSTRAINT "precos_landing_preco_ck" CHECK ("preco_centavos" > 0);

-- Preços iniciais do RF-LP-02 (ADR-005 da spec 008): 24 h R$ 15,00, 48 h R$ 20,00, 72 h R$ 25,00.
-- O Super Admin altera na spec 010.
INSERT INTO "precos_landing" ("prazo_horas", "preco_centavos", "atualizado_em", "atualizado_por_usuario_id") VALUES
  (24, 1500, CURRENT_TIMESTAMP, NULL),
  (48, 2000, CURRENT_TIMESTAMP, NULL),
  (72, 2500, CURRENT_TIMESTAMP, NULL);
