import { BullModule } from '@nestjs/bullmq';
import { forwardRef, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Ambiente } from '../../compartilhado/infraestrutura/config/ambiente.esquema';
import { CarteiraModulo } from '../carteira/carteira.modulo';
import { IdentidadeModulo } from '../identidade/identidade.modulo';
import { MetaModulo } from '../meta/meta.modulo';
import { NotificacoesModulo } from '../notificacoes/notificacoes.modulo';
import { ProvedoresModulo } from '../provedores/provedores.modulo';
import { AplicarNumeroPedido } from './aplicacao/casos-de-uso/aplicar-numero-pedido';
import { CancelarPedidoCasoDeUso } from './aplicacao/casos-de-uso/cancelar-pedido.caso-de-uso';
import { ConsultaPedidos } from './aplicacao/casos-de-uso/consulta-pedidos';
import { ConsultarPedidoInternoCasoDeUso } from './aplicacao/casos-de-uso/consultar-pedido-interno.caso-de-uso';
import { ConsultarPrecosCasoDeUso } from './aplicacao/casos-de-uso/consultar-precos.caso-de-uso';
import { CriarPedidoCasoDeUso } from './aplicacao/casos-de-uso/criar-pedido.caso-de-uso';
import { DefinirPrecoNivelCasoDeUso } from './aplicacao/casos-de-uso/definir-preco-nivel.caso-de-uso';
import { EncerrarTentativaPedidoCasoDeUso } from './aplicacao/casos-de-uso/encerrar-tentativa-pedido.caso-de-uso';
import { ConsultarEstornoPedidoCasoDeUso } from './aplicacao/casos-de-uso/consultar-estorno-pedido.caso-de-uso';
import { ContarPedidosEmAndamentoCasoDeUso } from './aplicacao/casos-de-uso/contar-pedidos-em-andamento.caso-de-uso';
import { EstornarPedidoCasoDeUso } from './aplicacao/casos-de-uso/estornar-pedido.caso-de-uso';
import { ListarPrecosNiveisCasoDeUso } from './aplicacao/casos-de-uso/listar-precos-niveis.caso-de-uso';
import { ObterPedidoPlataformaCasoDeUso } from './aplicacao/casos-de-uso/obter-pedido-plataforma.caso-de-uso';
import { ResumirPedidosPeriodoCasoDeUso } from './aplicacao/casos-de-uso/resumir-pedidos-periodo.caso-de-uso';
import { ExpirarPedidoCasoDeUso } from './aplicacao/casos-de-uso/expirar-pedido.caso-de-uso';
import { LimparCodigosPedidosCasoDeUso } from './aplicacao/casos-de-uso/limpar-codigos-pedidos.caso-de-uso';
import { ListarPedidosPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-pedidos-plataforma.caso-de-uso';
import { ListarPedidosCasoDeUso } from './aplicacao/casos-de-uso/listar-pedidos.caso-de-uso';
import { ObterPedidoCasoDeUso } from './aplicacao/casos-de-uso/obter-pedido.caso-de-uso';
import { MontadorPedidos } from './aplicacao/casos-de-uso/pedido-visao';
import { RegistrarCodigoPedidoCasoDeUso } from './aplicacao/casos-de-uso/registrar-codigo-pedido.caso-de-uso';
import { RegistrosPedido } from './aplicacao/casos-de-uso/registros-pedido';
import { SolicitarNovoSmsCasoDeUso } from './aplicacao/casos-de-uso/solicitar-novo-sms.caso-de-uso';
import { VarrerPedidosCasoDeUso } from './aplicacao/casos-de-uso/varrer-pedidos.caso-de-uso';
import { OPCOES_PEDIDOS, type OpcoesPedidos } from './aplicacao/opcoes-pedidos';
import { AGENDADOR_PEDIDOS } from './aplicacao/portas/agendador-pedidos.porta';
import { ATIVACAO_WABA_PORTA } from './aplicacao/portas/ativacao-waba.porta';
import { CARTEIRA_PEDIDOS } from './aplicacao/portas/carteira.porta';
import { EVENTO_PEDIDO_REPOSITORIO } from './aplicacao/portas/evento-pedido.repositorio';
import { NOTIFICADOR_PEDIDOS } from './aplicacao/portas/notificador.porta';
import { NUMEROS_PORTA } from './aplicacao/portas/numeros.porta';
import { PEDIDO_REPOSITORIO } from './aplicacao/portas/pedido.repositorio';
import { PRECO_NIVEL_REPOSITORIO } from './aplicacao/portas/preco-nivel.repositorio';
import { USUARIOS_PEDIDOS } from './aplicacao/portas/usuarios.porta';
import { PedidosControlador } from './apresentacao/pedidos.controlador';
import { PrecosControlador } from './apresentacao/precos.controlador';
import { AtivacaoWabaMetaAdaptador } from './infraestrutura/adaptadores/ativacao-waba-meta.adaptador';
import { CarteiraPedidosAdaptador } from './infraestrutura/adaptadores/carteira-pedidos.adaptador';
import { NotificadorPedidosAdaptador } from './infraestrutura/adaptadores/notificador-pedidos.adaptador';
import { NumerosAdaptador } from './infraestrutura/adaptadores/numeros.adaptador';
import { UsuariosPedidosAdaptador } from './infraestrutura/adaptadores/usuarios-pedidos.adaptador';
import { OuvintesProvedoresPedidos } from './infraestrutura/eventos/ouvintes-provedores';
import { AgendadorPedidosBullmq } from './infraestrutura/filas/agendador-pedidos.redis';
import {
  FILA_PEDIDOS_CICLO,
  FILA_PEDIDOS_MANUTENCAO,
  OPCOES_FILAS_PEDIDOS,
  type OpcoesFilasPedidos,
} from './infraestrutura/filas/filas-pedidos';
import {
  AgendadorRotinasPedidos,
  CicloPedidosProcessador,
  ManutencaoPedidosProcessador,
} from './infraestrutura/filas/pedidos.processadores';
import { EventoPedidoRepositorioPrisma } from './infraestrutura/persistencia/evento-pedido.repositorio.prisma';
import { PedidoRepositorioPrisma } from './infraestrutura/persistencia/pedido.repositorio.prisma';
import { PrecoNivelRepositorioPrisma } from './infraestrutura/persistencia/preco-nivel.repositorio.prisma';

type Config = ConfigService<Ambiente, true>;

function opcoesPedidos(config: Config): OpcoesPedidos {
  return {
    janelaSegundos: config.get('PEDIDOS_JANELA_SEGUNDOS', { infer: true }),
    tentativasPorNivel: {
      BRONZE: config.get('PEDIDOS_TENTATIVAS_BRONZE', { infer: true }),
      SILVER: config.get('PEDIDOS_TENTATIVAS_SILVER', { infer: true }),
      GOLD: config.get('PEDIDOS_TENTATIVAS_GOLD', { infer: true }),
    },
    limiteEmAndamento: config.get('PEDIDOS_LIMITE_EM_ANDAMENTO', { infer: true }),
    orcamentoObterNumeroMs: config.get('PEDIDOS_ORCAMENTO_OBTER_NUMERO_MS', { infer: true }),
    tempoMinimoTentativaSegundos: config.get('PEDIDOS_TEMPO_MINIMO_TENTATIVA_SEGUNDOS', {
      infer: true,
    }),
    novoSmsIntervaloSegundos: config.get('PEDIDOS_NOVO_SMS_INTERVALO_SEGUNDOS', { infer: true }),
    retencaoCodigoDias: config.get('PEDIDOS_RETENCAO_CODIGO_DIAS', { infer: true }),
    varreduraIntervaloSegundos: config.get('PEDIDOS_VARREDURA_INTERVALO_SEGUNDOS', {
      infer: true,
    }),
  };
}

function opcoesFilas(config: Config): OpcoesFilasPedidos {
  return {
    varreduraIntervaloSegundos: config.get('PEDIDOS_VARREDURA_INTERVALO_SEGUNDOS', {
      infer: true,
    }),
  };
}

/**
 * Pedidos de número (spec 006). Exporta os casos de uso que a 007 (ativação WABA), a 009 (API
 * pública) e a 010 (painel) chamam. A ativação na WABA vem do `MetaModulo` (spec 007), que
 * também lê o pedido daqui: os dois módulos se importam com `forwardRef`.
 */
@Module({
  imports: [
    CarteiraModulo,
    ProvedoresModulo,
    NotificacoesModulo,
    IdentidadeModulo,
    forwardRef(() => MetaModulo),
    BullModule.registerQueue({ name: FILA_PEDIDOS_CICLO }, { name: FILA_PEDIDOS_MANUTENCAO }),
  ],
  controllers: [PrecosControlador, PedidosControlador],
  providers: [
    { provide: OPCOES_PEDIDOS, inject: [ConfigService], useFactory: opcoesPedidos },
    { provide: OPCOES_FILAS_PEDIDOS, inject: [ConfigService], useFactory: opcoesFilas },
    { provide: PEDIDO_REPOSITORIO, useClass: PedidoRepositorioPrisma },
    { provide: EVENTO_PEDIDO_REPOSITORIO, useClass: EventoPedidoRepositorioPrisma },
    { provide: PRECO_NIVEL_REPOSITORIO, useClass: PrecoNivelRepositorioPrisma },
    { provide: CARTEIRA_PEDIDOS, useClass: CarteiraPedidosAdaptador },
    { provide: NUMEROS_PORTA, useClass: NumerosAdaptador },
    { provide: ATIVACAO_WABA_PORTA, useClass: AtivacaoWabaMetaAdaptador },
    { provide: NOTIFICADOR_PEDIDOS, useClass: NotificadorPedidosAdaptador },
    { provide: USUARIOS_PEDIDOS, useClass: UsuariosPedidosAdaptador },
    { provide: AGENDADOR_PEDIDOS, useClass: AgendadorPedidosBullmq },
    RegistrosPedido,
    MontadorPedidos,
    AplicarNumeroPedido,
    ConsultaPedidos,
    ConsultarPrecosCasoDeUso,
    DefinirPrecoNivelCasoDeUso,
    CriarPedidoCasoDeUso,
    ObterPedidoCasoDeUso,
    ListarPedidosCasoDeUso,
    ListarPedidosPlataformaCasoDeUso,
    CancelarPedidoCasoDeUso,
    SolicitarNovoSmsCasoDeUso,
    RegistrarCodigoPedidoCasoDeUso,
    EncerrarTentativaPedidoCasoDeUso,
    ExpirarPedidoCasoDeUso,
    EstornarPedidoCasoDeUso,
    ConsultarPedidoInternoCasoDeUso,
    ObterPedidoPlataformaCasoDeUso,
    ConsultarEstornoPedidoCasoDeUso,
    ResumirPedidosPeriodoCasoDeUso,
    ContarPedidosEmAndamentoCasoDeUso,
    ListarPrecosNiveisCasoDeUso,
    LimparCodigosPedidosCasoDeUso,
    VarrerPedidosCasoDeUso,
    OuvintesProvedoresPedidos,
    AgendadorRotinasPedidos,
    CicloPedidosProcessador,
    ManutencaoPedidosProcessador,
  ],
  exports: [
    CriarPedidoCasoDeUso,
    ObterPedidoCasoDeUso,
    ListarPedidosCasoDeUso,
    CancelarPedidoCasoDeUso,
    SolicitarNovoSmsCasoDeUso,
    ConsultarPrecosCasoDeUso,
    ConsultarPedidoInternoCasoDeUso,
    DefinirPrecoNivelCasoDeUso,
    EstornarPedidoCasoDeUso,
    ListarPedidosPlataformaCasoDeUso,
    ObterPedidoPlataformaCasoDeUso,
    ConsultarEstornoPedidoCasoDeUso,
    ResumirPedidosPeriodoCasoDeUso,
    ContarPedidosEmAndamentoCasoDeUso,
    ListarPrecosNiveisCasoDeUso,
  ],
})
export class PedidosModulo {}
