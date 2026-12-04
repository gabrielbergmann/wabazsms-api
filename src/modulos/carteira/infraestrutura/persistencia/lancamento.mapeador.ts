import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { Lancamento as LinhaLancamento } from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { Lancamento } from '../../dominio/lancamento.entidade';
import { TIPOS_REFERENCIA, type TipoReferencia } from '../../dominio/referencia-lancamento';

function tipoReferencia(valor: string): TipoReferencia {
  const tipo = TIPOS_REFERENCIA.find((candidato) => candidato === valor);
  if (tipo === undefined)
    throw new Error(`Tipo de referência desconhecido no livro-caixa: ${valor}`);
  return tipo;
}

export function lancamentoDaLinha(linha: LinhaLancamento): Lancamento {
  return Lancamento.reconstituir({
    id: linha.id,
    carteiraId: linha.carteiraId,
    organizacaoId: linha.organizacaoId,
    sequencia: linha.sequencia,
    tipo: linha.tipo,
    valor: Dinheiro.deCentavos(linha.valorCentavos),
    efeitoDisponivel: Dinheiro.deCentavos(linha.efeitoDisponivelCentavos),
    efeitoReservado: Dinheiro.deCentavos(linha.efeitoReservadoCentavos),
    saldoDisponivelApos: Dinheiro.deCentavos(linha.saldoDisponivelAposCentavos),
    saldoReservadoApos: Dinheiro.deCentavos(linha.saldoReservadoAposCentavos),
    referencia: { tipo: tipoReferencia(linha.referenciaTipo), id: linha.referenciaId },
    descricao: linha.descricao,
    motivo: linha.motivo,
    autor: { tipo: linha.autorTipo, id: linha.autorId },
    criadoEm: linha.criadoEm,
  });
}

export function linhaDoLancamento(lancamento: Lancamento): LinhaLancamento {
  const props = lancamento.paraProps();
  return {
    id: props.id,
    carteiraId: props.carteiraId,
    organizacaoId: props.organizacaoId,
    sequencia: props.sequencia,
    tipo: props.tipo,
    valorCentavos: props.valor.centavos,
    efeitoDisponivelCentavos: props.efeitoDisponivel.centavos,
    efeitoReservadoCentavos: props.efeitoReservado.centavos,
    saldoDisponivelAposCentavos: props.saldoDisponivelApos.centavos,
    saldoReservadoAposCentavos: props.saldoReservadoApos.centavos,
    referenciaTipo: props.referencia.tipo,
    referenciaId: props.referencia.id,
    descricao: props.descricao,
    motivo: props.motivo,
    autorTipo: props.autor.tipo,
    autorId: props.autor.id,
    criadoEm: props.criadoEm,
  };
}
