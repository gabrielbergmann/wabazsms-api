-- CreateEnum
CREATE TYPE "tipo_ator_auditoria" AS ENUM ('USUARIO', 'CHAVE_API', 'SISTEMA');

-- CreateEnum
CREATE TYPE "estado_chave_idempotencia" AS ENUM ('EM_PROCESSAMENTO', 'CONCLUIDA');

-- CreateTable
CREATE TABLE "auditoria" (
    "id" UUID NOT NULL,
    "ocorrido_em" TIMESTAMPTZ(3) NOT NULL,
    "acao" TEXT NOT NULL,
    "ator_tipo" "tipo_ator_auditoria" NOT NULL,
    "ator_id" UUID,
    "organizacao_id" UUID,
    "recurso_tipo" TEXT NOT NULL,
    "recurso_id" TEXT,
    "ip" TEXT,
    "rastreio" TEXT,
    "dados" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chaves_idempotencia" (
    "id" UUID NOT NULL,
    "organizacao_id" UUID NOT NULL,
    "chave" UUID NOT NULL,
    "metodo" TEXT NOT NULL,
    "rota" TEXT NOT NULL,
    "hash_requisicao" TEXT NOT NULL,
    "estado" "estado_chave_idempotencia" NOT NULL,
    "status_resposta" INTEGER,
    "corpo_resposta" JSONB,
    "criado_em" TIMESTAMPTZ(3) NOT NULL,
    "travada_ate" TIMESTAMPTZ(3) NOT NULL,
    "expira_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "chaves_idempotencia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "auditoria_organizacao_ocorrido_idx" ON "auditoria"("organizacao_id", "ocorrido_em");

-- CreateIndex
CREATE INDEX "auditoria_recurso_idx" ON "auditoria"("recurso_tipo", "recurso_id");

-- CreateIndex
CREATE INDEX "chaves_idempotencia_expira_idx" ON "chaves_idempotencia"("expira_em");

-- CreateIndex
CREATE UNIQUE INDEX "chaves_idempotencia_organizacao_chave_uq" ON "chaves_idempotencia"("organizacao_id", "chave");

-- Tabelas imutáveis (RF28; ADR-001.16 da spec 001). Função reutilizável: outras specs ligam o
-- mesmo gatilho em tabelas só de inserção (ex.: livro-caixa).
CREATE FUNCTION recusar_alteracao() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a tabela % e imutavel: % nao e permitido', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER auditoria_imutavel
  BEFORE UPDATE OR DELETE ON "auditoria"
  FOR EACH ROW EXECUTE FUNCTION recusar_alteracao();
