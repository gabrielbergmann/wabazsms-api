import { forwardRef, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import type { Ambiente } from '../../compartilhado/infraestrutura/config/ambiente.esquema';
import { IdentidadeModulo } from '../identidade/identidade.modulo';
import { NotificacoesModulo } from '../notificacoes/notificacoes.modulo';
import { AceitacaoConvite } from './aplicacao/casos-de-uso/aceitacao-convite';
import { ExecutorAcaoMembro } from './aplicacao/casos-de-uso/acao-sobre-membro';
import { AceitarConviteNoCadastroCasoDeUso } from './aplicacao/casos-de-uso/aceitar-convite-no-cadastro.caso-de-uso';
import { AceitarConviteCasoDeUso } from './aplicacao/casos-de-uso/aceitar-convite.caso-de-uso';
import { AlterarPerfilMembroCasoDeUso } from './aplicacao/casos-de-uso/alterar-perfil-membro.caso-de-uso';
import { AvaliarPermissaoCasoDeUso } from './aplicacao/casos-de-uso/avaliar-permissao.caso-de-uso';
import { BloquearOrganizacaoCasoDeUso } from './aplicacao/casos-de-uso/bloquear-organizacao.caso-de-uso';
import { CancelarConviteCasoDeUso } from './aplicacao/casos-de-uso/cancelar-convite.caso-de-uso';
import { ConsultarConviteCasoDeUso } from './aplicacao/casos-de-uso/consultar-convite.caso-de-uso';
import { ConsultarMembroCasoDeUso } from './aplicacao/casos-de-uso/consultar-membro.caso-de-uso';
import { ConsultarSituacaoOrganizacaoCasoDeUso } from './aplicacao/casos-de-uso/consultar-situacao-organizacao.caso-de-uso';
import { CriarConviteCasoDeUso } from './aplicacao/casos-de-uso/criar-convite.caso-de-uso';
import { CriarOrganizacaoInicialCasoDeUso } from './aplicacao/casos-de-uso/criar-organizacao-inicial.caso-de-uso';
import { DesativarMembroCasoDeUso } from './aplicacao/casos-de-uso/desativar-membro.caso-de-uso';
import { DesbloquearOrganizacaoCasoDeUso } from './aplicacao/casos-de-uso/desbloquear-organizacao.caso-de-uso';
import { EditarOrganizacaoCasoDeUso } from './aplicacao/casos-de-uso/editar-organizacao.caso-de-uso';
import { EnvioConvite } from './aplicacao/casos-de-uso/envio-convite';
import { ListarConvitesCasoDeUso } from './aplicacao/casos-de-uso/listar-convites.caso-de-uso';
import { ListarMembrosCasoDeUso } from './aplicacao/casos-de-uso/listar-membros.caso-de-uso';
import { ListarNomesOrganizacoesCasoDeUso } from './aplicacao/casos-de-uso/listar-nomes-organizacoes.caso-de-uso';
import { ListarOrganizacoesDoUsuarioCasoDeUso } from './aplicacao/casos-de-uso/listar-organizacoes-do-usuario.caso-de-uso';
import { ListarOrganizacoesPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-organizacoes-plataforma.caso-de-uso';
import { ListarUsuariosComPermissaoCasoDeUso } from './aplicacao/casos-de-uso/listar-usuarios-com-permissao.caso-de-uso';
import { ObterAcessoDoUsuarioCasoDeUso } from './aplicacao/casos-de-uso/obter-acesso-do-usuario.caso-de-uso';
import { ObterOrganizacaoPlataformaCasoDeUso } from './aplicacao/casos-de-uso/obter-organizacao-plataforma.caso-de-uso';
import { ObterOrganizacaoCasoDeUso } from './aplicacao/casos-de-uso/obter-organizacao.caso-de-uso';
import { ReativarMembroCasoDeUso } from './aplicacao/casos-de-uso/reativar-membro.caso-de-uso';
import { ReenviarConviteCasoDeUso } from './aplicacao/casos-de-uso/reenviar-convite.caso-de-uso';
import { RegistrarAcessoOrganizacaoCasoDeUso } from './aplicacao/casos-de-uso/registrar-acesso-organizacao.caso-de-uso';
import { RemoverMembroCasoDeUso } from './aplicacao/casos-de-uso/remover-membro.caso-de-uso';
import { ValidarConviteParaCadastroCasoDeUso } from './aplicacao/casos-de-uso/validar-convite-para-cadastro.caso-de-uso';
import { OPCOES_ORGANIZACOES, type OpcoesOrganizacoes } from './aplicacao/opcoes-organizacoes';
import { CONVITE_REPOSITORIO } from './aplicacao/portas/convite.repositorio';
import { EMAIL_CONVITE } from './aplicacao/portas/email-convite.porta';
import { GERADOR_TOKEN_CONVITE } from './aplicacao/portas/gerador-token.porta';
import { MEMBRO_REPOSITORIO } from './aplicacao/portas/membro.repositorio';
import { ORGANIZACAO_REPOSITORIO } from './aplicacao/portas/organizacao.repositorio';
import { SESSOES_PORTA } from './aplicacao/portas/sessoes.porta';
import { USUARIOS_PORTA } from './aplicacao/portas/usuarios.porta';
import { ConvitesControlador } from './apresentacao/convites.controlador';
import { MembrosControlador } from './apresentacao/membros.controlador';
import { OrganizacaoControlador } from './apresentacao/organizacao.controlador';
import { PermissaoGuarda } from './apresentacao/permissao.guarda';
import { EmailConviteAdaptador } from './infraestrutura/adaptadores/email-convite.adaptador';
import { GeradorTokenConviteNode } from './infraestrutura/adaptadores/gerador-token-convite.node';
import { IdentidadeAdaptador } from './infraestrutura/adaptadores/identidade.adaptador';
import { ConviteRepositorioPrisma } from './infraestrutura/convite.repositorio.prisma';
import { MembroRepositorioPrisma } from './infraestrutura/membro.repositorio.prisma';
import { OrganizacaoRepositorioPrisma } from './infraestrutura/organizacao.repositorio.prisma';

type Config = ConfigService<Ambiente, true>;

export const CASOS_DE_USO_ORGANIZACOES = [
  AceitacaoConvite,
  ExecutorAcaoMembro,
  EnvioConvite,
  AceitarConviteCasoDeUso,
  AceitarConviteNoCadastroCasoDeUso,
  AlterarPerfilMembroCasoDeUso,
  AvaliarPermissaoCasoDeUso,
  BloquearOrganizacaoCasoDeUso,
  CancelarConviteCasoDeUso,
  ConsultarConviteCasoDeUso,
  ConsultarMembroCasoDeUso,
  ConsultarSituacaoOrganizacaoCasoDeUso,
  CriarConviteCasoDeUso,
  CriarOrganizacaoInicialCasoDeUso,
  DesativarMembroCasoDeUso,
  DesbloquearOrganizacaoCasoDeUso,
  EditarOrganizacaoCasoDeUso,
  ListarConvitesCasoDeUso,
  ListarMembrosCasoDeUso,
  ListarNomesOrganizacoesCasoDeUso,
  ListarOrganizacoesDoUsuarioCasoDeUso,
  ListarOrganizacoesPlataformaCasoDeUso,
  ListarUsuariosComPermissaoCasoDeUso,
  ObterAcessoDoUsuarioCasoDeUso,
  ObterOrganizacaoCasoDeUso,
  ObterOrganizacaoPlataformaCasoDeUso,
  ReativarMembroCasoDeUso,
  ReenviarConviteCasoDeUso,
  RegistrarAcessoOrganizacaoCasoDeUso,
  RemoverMembroCasoDeUso,
  ValidarConviteParaCadastroCasoDeUso,
];

function opcoesOrganizacoes(config: Config): OpcoesOrganizacoes {
  return {
    appUrl: config.get('APP_URL', { infer: true }),
    conviteValidadeSegundos: config.get('CONVITE_VALIDADE_SEGUNDOS', { infer: true }),
    conviteReenvioIntervaloSegundos: config.get('CONVITE_REENVIO_INTERVALO_SEGUNDOS', {
      infer: true,
    }),
    convitesPendentesMaximo: config.get('CONVITES_PENDENTES_MAXIMO', { infer: true }),
  };
}

/**
 * Organizações, equipe, convites e permissões (núcleo da spec 002, completado pela 003). A
 * `PermissaoGuarda` é global e roda depois da `SessaoGuarda`: o `AppModulo` importa a
 * identidade antes deste módulo (ADR-003.9). Identidade e notificacoes dependem deste módulo
 * e vice-versa, por isso o `forwardRef` (ADR-002.16).
 */
@Module({
  imports: [forwardRef(() => IdentidadeModulo), forwardRef(() => NotificacoesModulo)],
  controllers: [OrganizacaoControlador, MembrosControlador, ConvitesControlador],
  providers: [
    ...CASOS_DE_USO_ORGANIZACOES,
    { provide: OPCOES_ORGANIZACOES, inject: [ConfigService], useFactory: opcoesOrganizacoes },
    { provide: ORGANIZACAO_REPOSITORIO, useClass: OrganizacaoRepositorioPrisma },
    { provide: MEMBRO_REPOSITORIO, useClass: MembroRepositorioPrisma },
    { provide: CONVITE_REPOSITORIO, useClass: ConviteRepositorioPrisma },
    { provide: GERADOR_TOKEN_CONVITE, useClass: GeradorTokenConviteNode },
    { provide: EMAIL_CONVITE, useClass: EmailConviteAdaptador },
    IdentidadeAdaptador,
    { provide: USUARIOS_PORTA, useExisting: IdentidadeAdaptador },
    { provide: SESSOES_PORTA, useExisting: IdentidadeAdaptador },
    { provide: APP_GUARD, useClass: PermissaoGuarda },
  ],
  exports: [
    CriarOrganizacaoInicialCasoDeUso,
    ListarOrganizacoesDoUsuarioCasoDeUso,
    ObterAcessoDoUsuarioCasoDeUso,
    RegistrarAcessoOrganizacaoCasoDeUso,
    ConsultarSituacaoOrganizacaoCasoDeUso,
    ConsultarMembroCasoDeUso,
    ListarUsuariosComPermissaoCasoDeUso,
    ValidarConviteParaCadastroCasoDeUso,
    AceitarConviteNoCadastroCasoDeUso,
    AceitarConviteCasoDeUso,
    ObterOrganizacaoCasoDeUso,
    // Plataforma (spec 010).
    ListarOrganizacoesPlataformaCasoDeUso,
    ListarNomesOrganizacoesCasoDeUso,
    ObterOrganizacaoPlataformaCasoDeUso,
    BloquearOrganizacaoCasoDeUso,
    DesbloquearOrganizacaoCasoDeUso,
  ],
})
export class OrganizacoesModulo {}
