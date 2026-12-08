import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Ambiente } from '../../compartilhado/infraestrutura/config/ambiente.esquema';
import { AceitarTermosCasoDeUso } from './aplicacao/casos-de-uso/aceitar-termos.caso-de-uso';
import { AjustarSaldoCasoDeUso } from './aplicacao/casos-de-uso/ajustar-saldo.caso-de-uso';
import { CapturarReservaCasoDeUso } from './aplicacao/casos-de-uso/capturar-reserva.caso-de-uso';
import { CobrarDiretoCasoDeUso } from './aplicacao/casos-de-uso/cobrar-direto.caso-de-uso';
import { ConsultarAceiteTermosCasoDeUso } from './aplicacao/casos-de-uso/consultar-aceite-termos.caso-de-uso';
import { ConsultarSaldoCasoDeUso } from './aplicacao/casos-de-uso/consultar-saldo.caso-de-uso';
import { CreditarCasoDeUso } from './aplicacao/casos-de-uso/creditar.caso-de-uso';
import { EstornarCapturaCasoDeUso } from './aplicacao/casos-de-uso/estornar-captura.caso-de-uso';
import { ExportarExtratoCsvCasoDeUso } from './aplicacao/casos-de-uso/exportar-extrato-csv.caso-de-uso';
import { LiberarReservaCasoDeUso } from './aplicacao/casos-de-uso/liberar-reserva.caso-de-uso';
import { ListarLancamentosDaReferenciaCasoDeUso } from './aplicacao/casos-de-uso/listar-lancamentos-da-referencia.caso-de-uso';
import { ListarLancamentosCasoDeUso } from './aplicacao/casos-de-uso/listar-lancamentos.caso-de-uso';
import { MovimentacaoCarteira } from './aplicacao/casos-de-uso/movimentacao-carteira';
import { ObterCarteiraCasoDeUso } from './aplicacao/casos-de-uso/obter-carteira.caso-de-uso';
import { ReservarSaldoCasoDeUso } from './aplicacao/casos-de-uso/reservar-saldo.caso-de-uso';
import { ResumirFinanceiroPeriodoCasoDeUso } from './aplicacao/casos-de-uso/resumir-financeiro-periodo.caso-de-uso';
import { OPCOES_CARTEIRA, type OpcoesCarteira } from './aplicacao/opcoes-carteira';
import { CARTEIRA_REPOSITORIO } from './aplicacao/portas/carteira.repositorio';
import { LANCAMENTO_REPOSITORIO } from './aplicacao/portas/lancamento.repositorio';
import { TERMOS_ACEITE_REPOSITORIO } from './aplicacao/portas/termos-aceite.repositorio';
import { CarteiraControlador } from './apresentacao/carteira.controlador';
import { CarteiraRepositorioPrisma } from './infraestrutura/persistencia/carteira.repositorio.prisma';
import { LancamentoRepositorioPrisma } from './infraestrutura/persistencia/lancamento.repositorio.prisma';
import { TermosAceiteRepositorioPrisma } from './infraestrutura/persistencia/termos-aceite.repositorio.prisma';

type Config = ConfigService<Ambiente, true>;

/** Casos de uso de dinheiro exportados para 006, 008, 009 e 010 (spec 004). */
export const CASOS_DE_USO_DINHEIRO = [
  ReservarSaldoCasoDeUso,
  CapturarReservaCasoDeUso,
  LiberarReservaCasoDeUso,
  CobrarDiretoCasoDeUso,
  CreditarCasoDeUso,
  EstornarCapturaCasoDeUso,
  AjustarSaldoCasoDeUso,
  ConsultarSaldoCasoDeUso,
];

function opcoesCarteira(config: Config): OpcoesCarteira {
  return {
    termosVersaoAtual: config.get('TERMOS_VERSAO_ATUAL', { infer: true }),
    termosUrl: config.get('TERMOS_URL', { infer: true }),
    exportacaoMaximoLinhas: config.get('CARTEIRA_EXPORTACAO_MAXIMO_LINHAS', { infer: true }),
  };
}

/**
 * Carteira pré-paga e livro-caixa imutável (spec 004). Toda movimentação passa pela
 * `MovimentacaoCarteira` (carteira bloqueada, um `carteira.atualizada` por transação).
 */
@Module({
  controllers: [CarteiraControlador],
  providers: [
    MovimentacaoCarteira,
    ...CASOS_DE_USO_DINHEIRO,
    ObterCarteiraCasoDeUso,
    ListarLancamentosCasoDeUso,
    ListarLancamentosDaReferenciaCasoDeUso,
    ResumirFinanceiroPeriodoCasoDeUso,
    ExportarExtratoCsvCasoDeUso,
    AceitarTermosCasoDeUso,
    ConsultarAceiteTermosCasoDeUso,
    { provide: OPCOES_CARTEIRA, inject: [ConfigService], useFactory: opcoesCarteira },
    { provide: CARTEIRA_REPOSITORIO, useClass: CarteiraRepositorioPrisma },
    { provide: LANCAMENTO_REPOSITORIO, useClass: LancamentoRepositorioPrisma },
    { provide: TERMOS_ACEITE_REPOSITORIO, useClass: TermosAceiteRepositorioPrisma },
  ],
  exports: [
    ...CASOS_DE_USO_DINHEIRO,
    ConsultarAceiteTermosCasoDeUso,
    // Consultas da plataforma (spec 010).
    ListarLancamentosCasoDeUso,
    ListarLancamentosDaReferenciaCasoDeUso,
    ResumirFinanceiroPeriodoCasoDeUso,
  ],
})
export class CarteiraModulo {}
