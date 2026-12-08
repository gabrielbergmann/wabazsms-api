import type { AdaptadorPix } from '../../src/modulos/pagamentos/dominio/recarga.entidade';
import { ConciliarRecargaCasoDeUso } from '../../src/modulos/pagamentos/aplicacao/casos-de-uso/conciliar-recarga.caso-de-uso';
import { CriarRecargaCasoDeUso } from '../../src/modulos/pagamentos/aplicacao/casos-de-uso/criar-recarga.caso-de-uso';
import { ListarRecargasCasoDeUso } from '../../src/modulos/pagamentos/aplicacao/casos-de-uso/listar-recargas.caso-de-uso';
import { ResumirRecargasPeriodoCasoDeUso } from '../../src/modulos/pagamentos/aplicacao/casos-de-uso/resumir-recargas-periodo.caso-de-uso';
import { ObterRecargaCasoDeUso } from '../../src/modulos/pagamentos/aplicacao/casos-de-uso/obter-recarga.caso-de-uso';
import { ReceberNotificacaoMercadoPagoCasoDeUso } from '../../src/modulos/pagamentos/aplicacao/casos-de-uso/receber-notificacao-mercado-pago.caso-de-uso';
import { RecuperarCobrancaCasoDeUso } from '../../src/modulos/pagamentos/aplicacao/casos-de-uso/recuperar-cobranca.caso-de-uso';
import { SimularPagamentoCasoDeUso } from '../../src/modulos/pagamentos/aplicacao/casos-de-uso/simular-pagamento.caso-de-uso';
import { VarrerRecargasPendentesCasoDeUso } from '../../src/modulos/pagamentos/aplicacao/casos-de-uso/varrer-recargas-pendentes.caso-de-uso';
import {
  AvisosRecargaFalsos,
  CarteiraPortaFalsa,
  FilaConciliacaoFalsa,
  GatewayPixFalso,
  PixSimuladoFalso,
  RecargasMemoria,
  UsuariosPagamentosFalsos,
  ValidadorAssinaturaFalso,
} from './pagamentos';
import {
  AuditoriaMemoria,
  GeradorIdSequencial,
  PublicadorMemoria,
  RelogioFalso,
  TransacaoFalsa,
} from './provedores.falsos';

/** Casos de uso reais da recarga sobre os falsos (sem Nest, sem HTTP). */
export function montarPagamentos(adaptador: AdaptadorPix = 'MERCADO_PAGO') {
  const recargas = new RecargasMemoria();
  const gateway = new GatewayPixFalso();
  const carteira = new CarteiraPortaFalsa();
  const usuarios = new UsuariosPagamentosFalsos();
  const fila = new FilaConciliacaoFalsa();
  const validador = new ValidadorAssinaturaFalso();
  const pix = new PixSimuladoFalso();
  const avisos = new AvisosRecargaFalsos();
  const transacao = new TransacaoFalsa();
  const auditoria = new AuditoriaMemoria();
  const publicador = new PublicadorMemoria();
  const geradorId = new GeradorIdSequencial();
  const relogio = new RelogioFalso();
  const opcoes = { adaptador, webhookToleranciaSegundos: 300 };
  carteira.aceitos.add('u1');
  return {
    recargas,
    gateway,
    carteira,
    fila,
    validador,
    pix,
    avisos,
    transacao,
    auditoria,
    publicador,
    relogio,
    criar: new CriarRecargaCasoDeUso(
      recargas,
      gateway,
      carteira,
      usuarios,
      fila,
      opcoes,
      transacao,
      auditoria,
      geradorId,
      relogio,
    ),
    obter: new ObterRecargaCasoDeUso(recargas),
    listar: new ListarRecargasCasoDeUso(recargas),
    resumir: new ResumirRecargasPeriodoCasoDeUso(recargas),
    receber: new ReceberNotificacaoMercadoPagoCasoDeUso(validador, fila, opcoes, relogio),
    conciliar: new ConciliarRecargaCasoDeUso(
      gateway,
      recargas,
      carteira,
      avisos,
      opcoes,
      transacao,
      auditoria,
      publicador,
      relogio,
    ),
    recuperar: new RecuperarCobrancaCasoDeUso(recargas, gateway, usuarios, transacao, relogio),
    varrer: new VarrerRecargasPendentesCasoDeUso(recargas, fila, opcoes, relogio),
    simular: new SimularPagamentoCasoDeUso(recargas, pix, fila, opcoes, relogio),
  };
}

export type KitPagamentos = ReturnType<typeof montarPagamentos>;
