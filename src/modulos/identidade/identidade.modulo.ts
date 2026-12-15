import { BloquearUsuarioCasoDeUso } from './aplicacao/casos-de-uso/bloquear-usuario.caso-de-uso';
import { DesbloquearUsuarioCasoDeUso } from './aplicacao/casos-de-uso/desbloquear-usuario.caso-de-uso';
import { ListarUsuariosPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-usuarios-plataforma.caso-de-uso';
import { ObterUsuarioPlataformaCasoDeUso } from './aplicacao/casos-de-uso/obter-usuario-plataforma.caso-de-uso';
import { forwardRef, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { PinoLogger } from 'nestjs-pino';
import type { Ambiente } from '../../compartilhado/infraestrutura/config/ambiente.esquema';
import { NotificacoesModulo } from '../notificacoes/notificacoes.modulo';
import { OrganizacoesModulo } from '../organizacoes/organizacoes.modulo';
import { AbrirSessaoExtensaoCasoDeUso } from './aplicacao/casos-de-uso/abrir-sessao-extensao.caso-de-uso';
import { AceitarConviteNaSessaoCasoDeUso } from './aplicacao/casos-de-uso/aceitar-convite-na-sessao.caso-de-uso';
import { AtivarDoisFatoresCasoDeUso } from './aplicacao/casos-de-uso/ativar-dois-fatores.caso-de-uso';
import { BuscarUsuarioPorEmailCasoDeUso } from './aplicacao/casos-de-uso/buscar-usuario-por-email.caso-de-uso';
import { BuscarUsuariosPorIdsCasoDeUso } from './aplicacao/casos-de-uso/buscar-usuarios-por-ids.caso-de-uso';
import { CadastrarUsuarioCasoDeUso } from './aplicacao/casos-de-uso/cadastrar-usuario.caso-de-uso';
import { CompletarCadastroCasoDeUso } from './aplicacao/casos-de-uso/completar-cadastro.caso-de-uso';
import { ConcluirAutenticacaoCasoDeUso } from './aplicacao/casos-de-uso/concluir-autenticacao.caso-de-uso';
import { ConcluirLoginGoogleCasoDeUso } from './aplicacao/casos-de-uso/concluir-login-google.caso-de-uso';
import { ConferirCodigoDoisFatoresCasoDeUso } from './aplicacao/casos-de-uso/conferir-codigo-dois-fatores.caso-de-uso';
import { ConfigurarDoisFatoresCasoDeUso } from './aplicacao/casos-de-uso/configurar-dois-fatores.caso-de-uso';
import { ConfirmarEmailCasoDeUso } from './aplicacao/casos-de-uso/confirmar-email.caso-de-uso';
import { CriarSessaoCasoDeUso } from './aplicacao/casos-de-uso/criar-sessao.caso-de-uso';
import { DefinirOrganizacaoAtivaDaSessaoCasoDeUso } from './aplicacao/casos-de-uso/definir-organizacao-ativa-da-sessao.caso-de-uso';
import { DefinirPerfilPlataformaCasoDeUso } from './aplicacao/casos-de-uso/definir-perfil-plataforma.caso-de-uso';
import { DesativarDoisFatoresCasoDeUso } from './aplicacao/casos-de-uso/desativar-dois-fatores.caso-de-uso';
import { EncerrarOutrasSessoesCasoDeUso } from './aplicacao/casos-de-uso/encerrar-outras-sessoes.caso-de-uso';
import { EncerrarSessaoCasoDeUso } from './aplicacao/casos-de-uso/encerrar-sessao.caso-de-uso';
import { EncerrarSessoesDoUsuarioCasoDeUso } from './aplicacao/casos-de-uso/encerrar-sessoes-do-usuario.caso-de-uso';
import { EntrarComSenhaCasoDeUso } from './aplicacao/casos-de-uso/entrar-com-senha.caso-de-uso';
import { GerarCodigosRecuperacaoCasoDeUso } from './aplicacao/casos-de-uso/gerar-codigos-recuperacao.caso-de-uso';
import { IniciarLoginGoogleCasoDeUso } from './aplicacao/casos-de-uso/iniciar-login-google.caso-de-uso';
import { ListarSessoesCasoDeUso } from './aplicacao/casos-de-uso/listar-sessoes.caso-de-uso';
import { ListarUsuariosPorPerfilPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-usuarios-por-perfil-plataforma.caso-de-uso';
import { ObterSessaoAtualCasoDeUso } from './aplicacao/casos-de-uso/obter-sessao-atual.caso-de-uso';
import { RedefinirSenhaCasoDeUso } from './aplicacao/casos-de-uso/redefinir-senha.caso-de-uso';
import { ReenviarConfirmacaoEmailCasoDeUso } from './aplicacao/casos-de-uso/reenviar-confirmacao-email.caso-de-uso';
import { SairCasoDeUso } from './aplicacao/casos-de-uso/sair.caso-de-uso';
import { SolicitarRedefinicaoSenhaCasoDeUso } from './aplicacao/casos-de-uso/solicitar-redefinicao-senha.caso-de-uso';
import { TrocarOrganizacaoAtivaCasoDeUso } from './aplicacao/casos-de-uso/trocar-organizacao-ativa.caso-de-uso';
import { ValidarSessaoCasoDeUso } from './aplicacao/casos-de-uso/validar-sessao.caso-de-uso';
import { VerificarSegundoFatorLoginCasoDeUso } from './aplicacao/casos-de-uso/verificar-segundo-fator-login.caso-de-uso';
import { OPCOES_IDENTIDADE, type OpcoesIdentidade } from './aplicacao/opcoes-identidade';
import { CODIGO_RECUPERACAO_REPOSITORIO } from './aplicacao/portas/codigo-recuperacao.repositorio';
import { CONTADOR_FALHAS_LOGIN } from './aplicacao/portas/contador-falhas-login.porta';
import { CONVITES } from './aplicacao/portas/convites.porta';
import { DESAFIO_SEGUNDO_FATOR_REPOSITORIO } from './aplicacao/portas/desafio-segundo-fator.repositorio';
import { EMAIL_TRANSACIONAL } from './aplicacao/portas/email-transacional.porta';
import { FATOR_DOIS_FATORES_REPOSITORIO } from './aplicacao/portas/fator-dois-fatores.repositorio';
import { GERADOR_TOKEN } from './aplicacao/portas/gerador-token.porta';
import { HASHER_SENHA } from './aplicacao/portas/hasher-senha.porta';
import { HMAC_PORTA } from './aplicacao/portas/hmac.porta';
import { IDENTIDADE_EXTERNA_REPOSITORIO } from './aplicacao/portas/identidade-externa.repositorio';
import { ORGANIZACAO_INICIAL } from './aplicacao/portas/organizacao-inicial.porta';
import { ORGANIZACOES_DO_USUARIO } from './aplicacao/portas/organizacoes-do-usuario.porta';
import { PROVEDOR_OIDC } from './aplicacao/portas/provedor-oidc.porta';
import { SESSAO_REPOSITORIO } from './aplicacao/portas/sessao.repositorio';
import { TENTATIVA_OIDC_REPOSITORIO } from './aplicacao/portas/tentativa-oidc.repositorio';
import { TOKEN_VERIFICACAO_REPOSITORIO } from './aplicacao/portas/token-verificacao.repositorio';
import { USUARIO_REPOSITORIO } from './aplicacao/portas/usuario.repositorio';
import { VERIFICADOR_ROBO } from './aplicacao/portas/verificador-robo.porta';
import { AutenticacaoControlador } from './apresentacao/autenticacao.controlador';
import { ContaControlador } from './apresentacao/conta.controlador';
import { CookiesAutenticacao } from './apresentacao/cookies-autenticacao';
import { GoogleControlador } from './apresentacao/google.controlador';
import { SessaoGuarda } from './apresentacao/sessao.guarda';
import { SessoesControlador } from './apresentacao/sessoes.controlador';
import { ConvitesAdaptador } from './infraestrutura/adaptadores/convites.adaptador';
import { EmailTransacionalAdaptador } from './infraestrutura/adaptadores/email-transacional.adaptador';
import { GeradorTokenNode } from './infraestrutura/adaptadores/gerador-token-node';
import { HasherSenhaArgon2 } from './infraestrutura/adaptadores/hasher-senha-argon2';
import { HmacNode } from './infraestrutura/adaptadores/hmac-node';
import { OrganizacoesAdaptador } from './infraestrutura/adaptadores/organizacoes.adaptador';
import { ProvedorOidcGoogle } from './infraestrutura/adaptadores/provedor-oidc-google';
import { VerificadorRoboTurnstile } from './infraestrutura/adaptadores/verificador-robo-turnstile';
import { CodigoRecuperacaoRepositorioPrisma } from './infraestrutura/repositorios/codigo-recuperacao.repositorio.prisma';
import { ContadorFalhasLoginRedis } from './infraestrutura/repositorios/contador-falhas-login.redis';
import { DesafioSegundoFatorRepositorioRedis } from './infraestrutura/repositorios/desafio-segundo-fator.repositorio.redis';
import { FatorDoisFatoresRepositorioPrisma } from './infraestrutura/repositorios/fator-dois-fatores.repositorio.prisma';
import { IdentidadeExternaRepositorioPrisma } from './infraestrutura/repositorios/identidade-externa.repositorio.prisma';
import { SessaoRepositorioRedis } from './infraestrutura/repositorios/sessao.repositorio.redis';
import { TentativaOidcRepositorioRedis } from './infraestrutura/repositorios/tentativa-oidc.repositorio.redis';
import { TokenVerificacaoRepositorioPrisma } from './infraestrutura/repositorios/token-verificacao.repositorio.prisma';
import { UsuarioRepositorioPrisma } from './infraestrutura/repositorios/usuario.repositorio.prisma';

type Config = ConfigService<Ambiente, true>;

export const CASOS_DE_USO_IDENTIDADE = [
  AbrirSessaoExtensaoCasoDeUso,
  AceitarConviteNaSessaoCasoDeUso,
  BloquearUsuarioCasoDeUso,
  DesbloquearUsuarioCasoDeUso,
  ListarUsuariosPlataformaCasoDeUso,
  ObterUsuarioPlataformaCasoDeUso,
  AtivarDoisFatoresCasoDeUso,
  BuscarUsuarioPorEmailCasoDeUso,
  BuscarUsuariosPorIdsCasoDeUso,
  CadastrarUsuarioCasoDeUso,
  CompletarCadastroCasoDeUso,
  ConcluirAutenticacaoCasoDeUso,
  ConcluirLoginGoogleCasoDeUso,
  ConferirCodigoDoisFatoresCasoDeUso,
  ConfigurarDoisFatoresCasoDeUso,
  ConfirmarEmailCasoDeUso,
  CriarSessaoCasoDeUso,
  DefinirOrganizacaoAtivaDaSessaoCasoDeUso,
  DefinirPerfilPlataformaCasoDeUso,
  DesativarDoisFatoresCasoDeUso,
  EncerrarOutrasSessoesCasoDeUso,
  EncerrarSessaoCasoDeUso,
  EncerrarSessoesDoUsuarioCasoDeUso,
  EntrarComSenhaCasoDeUso,
  GerarCodigosRecuperacaoCasoDeUso,
  IniciarLoginGoogleCasoDeUso,
  ListarSessoesCasoDeUso,
  ListarUsuariosPorPerfilPlataformaCasoDeUso,
  ObterSessaoAtualCasoDeUso,
  RedefinirSenhaCasoDeUso,
  ReenviarConfirmacaoEmailCasoDeUso,
  SairCasoDeUso,
  SolicitarRedefinicaoSenhaCasoDeUso,
  TrocarOrganizacaoAtivaCasoDeUso,
  ValidarSessaoCasoDeUso,
  VerificarSegundoFatorLoginCasoDeUso,
];

function opcoesIdentidade(config: Config): OpcoesIdentidade {
  return {
    appUrl: config.get('APP_URL', { infer: true }),
    sessao: {
      duracaoSegundos: config.get('SESSAO_DURACAO_SEGUNDOS', { infer: true }),
      inatividadeSegundos: config.get('SESSAO_INATIVIDADE_SEGUNDOS', { infer: true }),
    },
    confirmacaoEmailValidadeSegundos: config.get('CONFIRMACAO_EMAIL_VALIDADE_SEGUNDOS', {
      infer: true,
    }),
    redefinicaoSenhaValidadeSegundos: config.get('REDEFINICAO_SENHA_VALIDADE_SEGUNDOS', {
      infer: true,
    }),
    falhasLogin: {
      maximo: config.get('LOGIN_FALHAS_MAXIMAS_POR_CONTA', { infer: true }),
      janelaSegundos: config.get('LOGIN_JANELA_FALHAS_SEGUNDOS', { infer: true }),
      bloqueioSegundos: config.get('LOGIN_BLOQUEIO_SEGUNDOS', { infer: true }),
    },
    reenvioConfirmacaoPorHora: config.get('REENVIO_CONFIRMACAO_POR_HORA', { infer: true }),
    emissorDoisFatores: config.get('DOIS_FATORES_EMISSOR', { infer: true }),
  };
}

function provedorGoogle(config: Config): ProvedorOidcGoogle {
  const clientId = config.get('GOOGLE_OAUTH_CLIENT_ID', { infer: true });
  const clientSecret = config.get('GOOGLE_OAUTH_CLIENT_SECRET', { infer: true });
  const redirectUri = config.get('GOOGLE_OAUTH_REDIRECT_URI', { infer: true });
  if (clientId === undefined || clientSecret === undefined || redirectUri === undefined) {
    return new ProvedorOidcGoogle(null);
  }
  return new ProvedorOidcGoogle({
    emissorUrl: config.get('GOOGLE_OAUTH_EMISSOR_URL', { infer: true }),
    clientId,
    clientSecret,
    redirectUri,
    permitirHttp: config.get('NODE_ENV', { infer: true }) !== 'production',
  });
}

/**
 * Identidade e acesso (spec 002): cadastro, login, sessões, 2FA, Google e a guarda global de
 * sessão. Exporta os casos de uso que a spec 003 usa. Organizacoes e notificacoes também
 * dependem deste módulo, por isso o `forwardRef` (ADR-002.16).
 */
@Module({
  imports: [forwardRef(() => OrganizacoesModulo), forwardRef(() => NotificacoesModulo)],
  controllers: [AutenticacaoControlador, GoogleControlador, SessoesControlador, ContaControlador],
  providers: [
    ...CASOS_DE_USO_IDENTIDADE,
    { provide: OPCOES_IDENTIDADE, inject: [ConfigService], useFactory: opcoesIdentidade },
    { provide: USUARIO_REPOSITORIO, useClass: UsuarioRepositorioPrisma },
    { provide: IDENTIDADE_EXTERNA_REPOSITORIO, useClass: IdentidadeExternaRepositorioPrisma },
    { provide: FATOR_DOIS_FATORES_REPOSITORIO, useClass: FatorDoisFatoresRepositorioPrisma },
    { provide: CODIGO_RECUPERACAO_REPOSITORIO, useClass: CodigoRecuperacaoRepositorioPrisma },
    { provide: TOKEN_VERIFICACAO_REPOSITORIO, useClass: TokenVerificacaoRepositorioPrisma },
    { provide: SESSAO_REPOSITORIO, useClass: SessaoRepositorioRedis },
    { provide: DESAFIO_SEGUNDO_FATOR_REPOSITORIO, useClass: DesafioSegundoFatorRepositorioRedis },
    { provide: TENTATIVA_OIDC_REPOSITORIO, useClass: TentativaOidcRepositorioRedis },
    { provide: CONTADOR_FALHAS_LOGIN, useClass: ContadorFalhasLoginRedis },
    {
      provide: HASHER_SENHA,
      inject: [ConfigService],
      useFactory: (config: Config) =>
        new HasherSenhaArgon2({
          memoriaKib: config.get('SENHA_ARGON2_MEMORIA_KIB', { infer: true }),
          iteracoes: config.get('SENHA_ARGON2_ITERACOES', { infer: true }),
          paralelismo: config.get('SENHA_ARGON2_PARALELISMO', { infer: true }),
        }),
    },
    { provide: HMAC_PORTA, useClass: HmacNode },
    { provide: GERADOR_TOKEN, useClass: GeradorTokenNode },
    {
      provide: VERIFICADOR_ROBO,
      inject: [ConfigService, PinoLogger],
      useFactory: (config: Config, logger: PinoLogger) => {
        logger.setContext(VerificadorRoboTurnstile.name);
        return new VerificadorRoboTurnstile(
          {
            secret: config.get('TURNSTILE_SECRET_KEY', { infer: true }),
            siteverifyUrl: config.get('TURNSTILE_SITEVERIFY_URL', { infer: true }),
            verificarHostname: config.get('TURNSTILE_VERIFICAR_HOSTNAME', { infer: true }),
            hostnamesPermitidos: config.get('TURNSTILE_HOSTNAMES_PERMITIDOS', { infer: true }),
          },
          logger,
        );
      },
    },
    { provide: PROVEDOR_OIDC, inject: [ConfigService], useFactory: provedorGoogle },
    OrganizacoesAdaptador,
    { provide: ORGANIZACAO_INICIAL, useExisting: OrganizacoesAdaptador },
    { provide: ORGANIZACOES_DO_USUARIO, useExisting: OrganizacoesAdaptador },
    { provide: EMAIL_TRANSACIONAL, useClass: EmailTransacionalAdaptador },
    { provide: CONVITES, useClass: ConvitesAdaptador },
    CookiesAutenticacao,
    { provide: APP_GUARD, useClass: SessaoGuarda },
  ],
  exports: [
    ValidarSessaoCasoDeUso,
    EncerrarSessoesDoUsuarioCasoDeUso,
    DefinirOrganizacaoAtivaDaSessaoCasoDeUso,
    BuscarUsuariosPorIdsCasoDeUso,
    BuscarUsuarioPorEmailCasoDeUso,
    ListarUsuariosPorPerfilPlataformaCasoDeUso,
    CadastrarUsuarioCasoDeUso,
    DefinirPerfilPlataformaCasoDeUso,
    // Plataforma (spec 010).
    ListarUsuariosPlataformaCasoDeUso,
    ObterUsuarioPlataformaCasoDeUso,
    BloquearUsuarioCasoDeUso,
    DesbloquearUsuarioCasoDeUso,
    // Extensão de navegador (spec 012).
    AbrirSessaoExtensaoCasoDeUso,
    EncerrarSessaoCasoDeUso,
  ],
})
export class IdentidadeModulo {}
