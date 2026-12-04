import { Injectable } from '@nestjs/common';
import type {
  Provedor as LinhaProvedor,
  Prisma,
} from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { ProvedorRepositorio } from '../../aplicacao/portas/provedor.repositorio';
import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import { Provedor, type SaldoProvedor } from '../../dominio/provedor.entidade';

/** Linhas de `provedores`, no cliente da transação corrente (bloqueio com `FOR UPDATE`). */
@Injectable()
export class ProvedorRepositorioPrisma implements ProvedorRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async listar(): Promise<Provedor[]> {
    const linhas = await this.transacao.cliente.provedor.findMany({
      orderBy: { prioridade: 'asc' },
    });
    return linhas.map(paraDominio);
  }

  async buscarPorCodigo(codigo: CodigoProvedor): Promise<Provedor | null> {
    const linha = await this.transacao.cliente.provedor.findUnique({ where: { codigo } });
    return linha === null ? null : paraDominio(linha);
  }

  async buscarPorId(id: string): Promise<Provedor | null> {
    const linha = await this.transacao.cliente.provedor.findUnique({ where: { id } });
    return linha === null ? null : paraDominio(linha);
  }

  async bloquearPorId(id: string): Promise<Provedor | null> {
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM provedores WHERE id = ${id}::uuid FOR UPDATE`;
    return this.buscarPorId(id);
  }

  async bloquearPorCodigo(codigo: CodigoProvedor): Promise<Provedor | null> {
    await this.transacao.cliente.$queryRaw`
      SELECT id FROM provedores WHERE codigo = ${codigo}::codigo_provedor FOR UPDATE`;
    return this.buscarPorCodigo(codigo);
  }

  async salvar(provedor: Provedor): Promise<void> {
    const { id, ...dados } = paraLinha(provedor);
    await this.transacao.cliente.provedor.upsert({
      where: { id },
      create: { id, ...dados },
      update: dados,
    });
  }
}

function paraDominio(linha: LinhaProvedor): Provedor {
  const saldo: SaldoProvedor | null =
    linha.saldoCentavos === null ||
    linha.saldoMoeda === null ||
    linha.saldoBrlCentavos === null ||
    linha.saldoLidoEm === null
      ? null
      : {
          centavos: linha.saldoCentavos,
          moeda: linha.saldoMoeda,
          brlCentavos: linha.saldoBrlCentavos,
          lidoEm: linha.saldoLidoEm,
        };
  return Provedor.reconstituir({
    id: linha.id,
    codigo: linha.codigo,
    nome: linha.nome,
    ativo: linha.ativo,
    prioridade: linha.prioridade,
    credencialCifrada: linha.credencialCifrada,
    segredoWebhookCifrado: linha.segredoWebhookCifrado,
    tokenWebhookHash: linha.tokenWebhookHash,
    configuracao: objeto(linha.configuracao),
    moeda: linha.moeda,
    retiradoAte: linha.retiradoAte,
    motivoRetirada: linha.motivoRetirada,
    falhasSeguidas: linha.falhasSeguidas,
    saldo,
    alertaSaldoEnviadoEm: linha.alertaSaldoEnviadoEm,
    criadoEm: linha.criadoEm,
    atualizadoEm: linha.atualizadoEm,
  });
}

function paraLinha(provedor: Provedor): Prisma.ProvedorUncheckedCreateInput & { id: string } {
  const dados = provedor.dados;
  return {
    id: dados.id,
    codigo: dados.codigo,
    nome: dados.nome,
    ativo: dados.ativo,
    prioridade: dados.prioridade,
    credencialCifrada: dados.credencialCifrada,
    segredoWebhookCifrado: dados.segredoWebhookCifrado,
    tokenWebhookHash: dados.tokenWebhookHash,
    configuracao: dados.configuracao as Prisma.InputJsonObject,
    moeda: dados.moeda,
    retiradoAte: dados.retiradoAte,
    motivoRetirada: dados.motivoRetirada,
    falhasSeguidas: dados.falhasSeguidas,
    saldoCentavos: dados.saldo?.centavos ?? null,
    saldoMoeda: dados.saldo?.moeda ?? null,
    saldoBrlCentavos: dados.saldo?.brlCentavos ?? null,
    saldoLidoEm: dados.saldo?.lidoEm ?? null,
    alertaSaldoEnviadoEm: dados.alertaSaldoEnviadoEm,
    criadoEm: dados.criadoEm,
    atualizadoEm: dados.atualizadoEm,
  };
}

/** `configuracao` é sempre um objeto JSON (validado pelo esquema do protocolo na gravação). */
function objeto(valor: Prisma.JsonValue): Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor) ? { ...valor } : {};
}
