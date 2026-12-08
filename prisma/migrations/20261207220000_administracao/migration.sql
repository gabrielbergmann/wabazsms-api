-- DropIndex
DROP INDEX "lancamentos_tipo_referencia_uq";

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "bloqueado_em" TIMESTAMPTZ(3),
ADD COLUMN     "bloqueio_motivo" TEXT;

-- AlterTable
ALTER TABLE "organizacoes" ADD COLUMN     "bloqueada_em" TIMESTAMPTZ(3),
ADD COLUMN     "bloqueio_motivo" TEXT;

-- CreateIndex
CREATE INDEX "auditoria_ocorrido_idx" ON "auditoria"("ocorrido_em" DESC);

-- CreateIndex
CREATE INDEX "auditoria_acao_ocorrido_idx" ON "auditoria"("acao", "ocorrido_em" DESC);

-- CreateIndex
CREATE INDEX "auditoria_ator_ocorrido_idx" ON "auditoria"("ator_id", "ocorrido_em" DESC);

-- CreateIndex
CREATE INDEX "lancamentos_tipo_criado_idx" ON "lancamentos"("tipo", "criado_em");

-- CreateIndex
CREATE INDEX "usuarios_criado_idx" ON "usuarios"("criado_em" DESC);

-- CreateIndex
CREATE INDEX "landings_status_criado_idx" ON "landings"("status", "criado_em" DESC);

-- CreateIndex
CREATE INDEX "organizacoes_criado_idx" ON "organizacoes"("criado_em" DESC);

-- CreateIndex
CREATE INDEX "recargas_status_criado_idx" ON "recargas"("status", "criado_em" DESC);

-- CreateIndex
CREATE INDEX "pedidos_criado_idx" ON "pedidos"("criado_em" DESC);

-- CreateIndex
CREATE INDEX "pedidos_status_criado_idx" ON "pedidos"("status", "criado_em" DESC);


-- À mão (spec 010; o Prisma não expressa índice único parcial nem CHECK no schema).
-- Vários estornos por pedido (ADR-004): a unicidade (tipo, referência) continua para todos
-- os tipos, menos `ESTORNO`, cujo total por pedido é limitado ao capturado pela aplicação,
-- com a carteira bloqueada na transação.
CREATE UNIQUE INDEX "lancamentos_tipo_referencia_uq" ON "lancamentos"("tipo", "referencia_tipo", "referencia_id") WHERE "tipo" <> 'ESTORNO';

-- Bloqueio pela plataforma (RF17, RF19): data e motivo andam juntos, só existem com o status
-- bloqueado e o motivo tem de 10 a 500 caracteres.
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_bloqueio_ck" CHECK (("bloqueado_em" IS NULL) = ("bloqueio_motivo" IS NULL) AND ("bloqueado_em" IS NULL OR "status" = 'BLOQUEADO'));
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_bloqueio_motivo_ck" CHECK ("bloqueio_motivo" IS NULL OR char_length("bloqueio_motivo") BETWEEN 10 AND 500);
ALTER TABLE "organizacoes" ADD CONSTRAINT "organizacoes_bloqueio_ck" CHECK (("bloqueada_em" IS NULL) = ("bloqueio_motivo" IS NULL) AND ("bloqueada_em" IS NULL OR "status" = 'BLOQUEADA'));
ALTER TABLE "organizacoes" ADD CONSTRAINT "organizacoes_bloqueio_motivo_ck" CHECK ("bloqueio_motivo" IS NULL OR char_length("bloqueio_motivo") BETWEEN 10 AND 500);
