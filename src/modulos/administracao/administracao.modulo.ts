import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Dinheiro } from '../../compartilhado/dominio/dinheiro';
import type { Ambiente } from '../../compartilhado/infraestrutura/config/ambiente.esquema';
import { CarteiraModulo } from '../carteira/carteira.modulo';
import { IdentidadeModulo } from '../identidade/identidade.modulo';
import { IntegracoesModulo } from '../integracoes/integracoes.modulo';
import { LandingsModulo } from '../landings/landings.modulo';
import { MetaModulo } from '../meta/meta.modulo';
import { OrganizacoesModulo } from '../organizacoes/organizacoes.modulo';
import { PagamentosModulo } from '../pagamentos/pagamentos.modulo';
import { PedidosModulo } from '../pedidos/pedidos.modulo';
import { ProvedoresModulo } from '../provedores/provedores.modulo';
import { AjustarSaldoManualmenteCasoDeUso } from './aplicacao/casos-de-uso/ajustar-saldo-manualmente.caso-de-uso';
import { AlterarBloqueioOrganizacaoCasoDeUso } from './aplicacao/casos-de-uso/alterar-bloqueio-organizacao.caso-de-uso';
import { AlterarBloqueioUsuarioCasoDeUso } from './aplicacao/casos-de-uso/alterar-bloqueio-usuario.caso-de-uso';
import { AtualizarCotacaoPlataformaCasoDeUso } from './aplicacao/casos-de-uso/atualizar-cotacao-plataforma.caso-de-uso';
import { AtualizarProvedorPlataformaCasoDeUso } from './aplicacao/casos-de-uso/atualizar-provedor-plataforma.caso-de-uso';
import { DefinirPrecoLandingPlataformaCasoDeUso } from './aplicacao/casos-de-uso/definir-preco-landing-plataforma.caso-de-uso';
import { DefinirPrecoNivelPlataformaCasoDeUso } from './aplicacao/casos-de-uso/definir-preco-nivel-plataforma.caso-de-uso';
import { EstornarPedidoManualmenteCasoDeUso } from './aplicacao/casos-de-uso/estornar-pedido-manualmente.caso-de-uso';
import { GravarCredenciaisProvedorCasoDeUso } from './aplicacao/casos-de-uso/gravar-credenciais-provedor.caso-de-uso';
import { ListarAuditoriaPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-auditoria-plataforma.caso-de-uso';
import { ListarLancamentosPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-lancamentos-plataforma.caso-de-uso';
import { ListarLandingsPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-landings-plataforma.caso-de-uso';
import { ListarOrganizacoesPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-organizacoes-plataforma.caso-de-uso';
import { ListarPedidosPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-pedidos-plataforma.caso-de-uso';
import { ListarPrecosLandingPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-precos-landing-plataforma.caso-de-uso';
import { ListarPrecosNiveisPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-precos-niveis-plataforma.caso-de-uso';
import { ListarProvedoresPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-provedores-plataforma.caso-de-uso';
import { ListarRecargasPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-recargas-plataforma.caso-de-uso';
import { ListarUsuariosPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-usuarios-plataforma.caso-de-uso';
import { ObterCotacaoPlataformaCasoDeUso } from './aplicacao/casos-de-uso/obter-cotacao-plataforma.caso-de-uso';
import { ObterLandingPlataformaCasoDeUso } from './aplicacao/casos-de-uso/obter-landing-plataforma.caso-de-uso';
import { ObterOrganizacaoPlataformaCasoDeUso } from './aplicacao/casos-de-uso/obter-organizacao-plataforma.caso-de-uso';
import { ObterPainelIndicadoresCasoDeUso } from './aplicacao/casos-de-uso/obter-painel-indicadores.caso-de-uso';
import { ObterPedidoPlataformaCasoDeUso } from './aplicacao/casos-de-uso/obter-pedido-plataforma.caso-de-uso';
import { ObterProvedorPlataformaCasoDeUso } from './aplicacao/casos-de-uso/obter-provedor-plataforma.caso-de-uso';
import { ObterUsuarioPlataformaCasoDeUso } from './aplicacao/casos-de-uso/obter-usuario-plataforma.caso-de-uso';
import { RetirarLandingPlataformaCasoDeUso } from './aplicacao/casos-de-uso/retirar-landing-plataforma.caso-de-uso';
import { SolicitarSaldoProvedorCasoDeUso } from './aplicacao/casos-de-uso/solicitar-saldo-provedor.caso-de-uso';
import { OPCOES_ADMINISTRACAO, type OpcoesAdministracao } from './aplicacao/opcoes-administracao';
import { AUDITORIA_PLATAFORMA } from './aplicacao/portas/auditoria-plataforma.porta';
import { CARTEIRA_PLATAFORMA } from './aplicacao/portas/carteira-plataforma.porta';
import { INTEGRACOES_PLATAFORMA } from './aplicacao/portas/integracoes-plataforma.porta';
import { LANDINGS_PLATAFORMA } from './aplicacao/portas/landings-plataforma.porta';
import { ORGANIZACOES_PLATAFORMA } from './aplicacao/portas/organizacoes-plataforma.porta';
import { PEDIDOS_PLATAFORMA } from './aplicacao/portas/pedidos-plataforma.porta';
import { PROVEDORES_PLATAFORMA } from './aplicacao/portas/provedores-plataforma.porta';
import { RECARGAS_PLATAFORMA } from './aplicacao/portas/recargas-plataforma.porta';
import { USUARIOS_PLATAFORMA } from './aplicacao/portas/usuarios-plataforma.porta';
import { PlataformaAuditoriaControlador } from './apresentacao/plataforma-auditoria.controlador';
import { PlataformaCotacaoControlador } from './apresentacao/plataforma-cotacao.controlador';
import { PlataformaLandingsControlador } from './apresentacao/plataforma-landings.controlador';
import { PlataformaOrganizacoesControlador } from './apresentacao/plataforma-organizacoes.controlador';
import { PlataformaPainelControlador } from './apresentacao/plataforma-painel.controlador';
import { PlataformaPedidosControlador } from './apresentacao/plataforma-pedidos.controlador';
import { PlataformaPrecosControlador } from './apresentacao/plataforma-precos.controlador';
import { PlataformaProvedoresControlador } from './apresentacao/plataforma-provedores.controlador';
import { PlataformaRecargasControlador } from './apresentacao/plataforma-recargas.controlador';
import { PlataformaUsuariosControlador } from './apresentacao/plataforma-usuarios.controlador';
import { AuditoriaPlataformaAdaptador } from './infraestrutura/adaptadores/auditoria-plataforma.adaptador';
import { CarteiraPlataformaAdaptador } from './infraestrutura/adaptadores/carteira-plataforma.adaptador';
import { IntegracoesPlataformaAdaptador } from './infraestrutura/adaptadores/integracoes-plataforma.adaptador';
import { LandingsPlataformaAdaptador } from './infraestrutura/adaptadores/landings-plataforma.adaptador';
import { OrganizacoesPlataformaAdaptador } from './infraestrutura/adaptadores/organizacoes-plataforma.adaptador';
import { PedidosPlataformaAdaptador } from './infraestrutura/adaptadores/pedidos-plataforma.adaptador';
import { ProvedoresPlataformaAdaptador } from './infraestrutura/adaptadores/provedores-plataforma.adaptador';
import { RecargasPlataformaAdaptador } from './infraestrutura/adaptadores/recargas-plataforma.adaptador';
import { UsuariosPlataformaAdaptador } from './infraestrutura/adaptadores/usuarios-plataforma.adaptador';

type Config = ConfigService<Ambiente, true>;

export const CASOS_DE_USO_ADMINISTRACAO = [
  AjustarSaldoManualmenteCasoDeUso,
  AlterarBloqueioOrganizacaoCasoDeUso,
  AlterarBloqueioUsuarioCasoDeUso,
  AtualizarCotacaoPlataformaCasoDeUso,
  AtualizarProvedorPlataformaCasoDeUso,
  DefinirPrecoLandingPlataformaCasoDeUso,
  DefinirPrecoNivelPlataformaCasoDeUso,
  EstornarPedidoManualmenteCasoDeUso,
  GravarCredenciaisProvedorCasoDeUso,
  ListarAuditoriaPlataformaCasoDeUso,
  ListarLancamentosPlataformaCasoDeUso,
  ListarLandingsPlataformaCasoDeUso,
  ListarOrganizacoesPlataformaCasoDeUso,
  ListarPedidosPlataformaCasoDeUso,
  ListarPrecosLandingPlataformaCasoDeUso,
  ListarPrecosNiveisPlataformaCasoDeUso,
  ListarProvedoresPlataformaCasoDeUso,
  ListarRecargasPlataformaCasoDeUso,
  ListarUsuariosPlataformaCasoDeUso,
  ObterCotacaoPlataformaCasoDeUso,
  ObterLandingPlataformaCasoDeUso,
  ObterOrganizacaoPlataformaCasoDeUso,
  ObterPainelIndicadoresCasoDeUso,
  ObterPedidoPlataformaCasoDeUso,
  ObterProvedorPlataformaCasoDeUso,
  ObterUsuarioPlataformaCasoDeUso,
  RetirarLandingPlataformaCasoDeUso,
  SolicitarSaldoProvedorCasoDeUso,
];

export const CONTROLADORES_ADMINISTRACAO = [
  PlataformaPainelControlador,
  PlataformaProvedoresControlador,
  PlataformaPrecosControlador,
  PlataformaCotacaoControlador,
  PlataformaOrganizacoesControlador,
  PlataformaUsuariosControlador,
  PlataformaPedidosControlador,
  PlataformaRecargasControlador,
  PlataformaLandingsControlador,
  PlataformaAuditoriaControlador,
];

function opcoesAdministracao(config: Config): OpcoesAdministracao {
  return {
    ajusteMaximo: Dinheiro.deCentavos(
      config.get('PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS', { infer: true }),
    ),
  };
}

/**
 * Administração da plataforma (spec 010): rotas `/v1/plataforma` para Super Admin e Suporte,
 * como camada de apresentação sobre os módulos donos (ADR-001). Cada porta é implementada por
 * um adaptador que chama os casos de uso exportados do dono; a auditoria é global. A
 * `PermissaoGuarda` (003) confere `plataforma:*` e o 2FA em toda rota (ADR-002).
 */
@Module({
  imports: [
    IdentidadeModulo,
    OrganizacoesModulo,
    ProvedoresModulo,
    CarteiraModulo,
    PagamentosModulo,
    PedidosModulo,
    MetaModulo,
    LandingsModulo,
    IntegracoesModulo,
  ],
  controllers: CONTROLADORES_ADMINISTRACAO,
  providers: [
    ...CASOS_DE_USO_ADMINISTRACAO,
    { provide: OPCOES_ADMINISTRACAO, inject: [ConfigService], useFactory: opcoesAdministracao },
    { provide: PROVEDORES_PLATAFORMA, useClass: ProvedoresPlataformaAdaptador },
    { provide: PEDIDOS_PLATAFORMA, useClass: PedidosPlataformaAdaptador },
    { provide: CARTEIRA_PLATAFORMA, useClass: CarteiraPlataformaAdaptador },
    { provide: RECARGAS_PLATAFORMA, useClass: RecargasPlataformaAdaptador },
    { provide: LANDINGS_PLATAFORMA, useClass: LandingsPlataformaAdaptador },
    { provide: ORGANIZACOES_PLATAFORMA, useClass: OrganizacoesPlataformaAdaptador },
    { provide: USUARIOS_PLATAFORMA, useClass: UsuariosPlataformaAdaptador },
    { provide: AUDITORIA_PLATAFORMA, useClass: AuditoriaPlataformaAdaptador },
    { provide: INTEGRACOES_PLATAFORMA, useClass: IntegracoesPlataformaAdaptador },
  ],
})
export class AdministracaoModulo {}
