import type { Provider } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { PinoLogger } from 'nestjs-pino';
import { CIFRADOR, type Cifrador } from '../../src/compartilhado/aplicacao/cifrador.porta';
import { GERADOR_ID, type GeradorId } from '../../src/compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../src/compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  LIMITADOR_REQUISICOES,
  type LimitadorRequisicoes,
  type ResultadoLimite,
} from '../../src/compartilhado/aplicacao/limitador-requisicoes.porta';
import {
  type EntradaAuditoria,
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../src/compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../src/compartilhado/aplicacao/relogio.porta';
import {
  ehPermissaoOrganizacao,
  ehPermissaoPlataforma,
} from '../../src/compartilhado/dominio/permissoes';
import { calcularAcesso } from '../../src/modulos/organizacoes/dominio/catalogo-permissoes';
import { OrganizacoesErros } from '../../src/modulos/organizacoes/dominio/organizacoes.erros';
import { AtivarDoisFatoresCasoDeUso } from '../../src/modulos/identidade/aplicacao/casos-de-uso/ativar-dois-fatores.caso-de-uso';
import { ConfigurarDoisFatoresCasoDeUso } from '../../src/modulos/identidade/aplicacao/casos-de-uso/configurar-dois-fatores.caso-de-uso';
import {
  OPCOES_IDENTIDADE,
  type OpcoesIdentidade,
} from '../../src/modulos/identidade/aplicacao/opcoes-identidade';
import {
  CODIGO_RECUPERACAO_REPOSITORIO,
  type CodigoRecuperacaoGuardado,
  type CodigoRecuperacaoRepositorio,
  type NovoCodigoRecuperacao,
} from '../../src/modulos/identidade/aplicacao/portas/codigo-recuperacao.repositorio';
import {
  CONTADOR_FALHAS_LOGIN,
  type ContadorFalhasLoginPorta,
  type RegraFalhasLogin,
} from '../../src/modulos/identidade/aplicacao/portas/contador-falhas-login.porta';
import {
  DESAFIO_SEGUNDO_FATOR_REPOSITORIO,
  type DesafioSegundoFator,
  type DesafioSegundoFatorRepositorio,
} from '../../src/modulos/identidade/aplicacao/portas/desafio-segundo-fator.repositorio';
import {
  EMAIL_TRANSACIONAL,
  type EmailIdentidade,
  type EmailTransacionalPorta,
} from '../../src/modulos/identidade/aplicacao/portas/email-transacional.porta';
import {
  FATOR_DOIS_FATORES_REPOSITORIO,
  type FatorDoisFatores,
  type FatorDoisFatoresRepositorio,
} from '../../src/modulos/identidade/aplicacao/portas/fator-dois-fatores.repositorio';
import {
  type AceiteConvite,
  CONVITES,
  type ConvitesPorta,
} from '../../src/modulos/identidade/aplicacao/portas/convites.porta';
import { GERADOR_TOKEN } from '../../src/modulos/identidade/aplicacao/portas/gerador-token.porta';
import {
  HASHER_SENHA,
  type HasherSenhaPorta,
} from '../../src/modulos/identidade/aplicacao/portas/hasher-senha.porta';
import { HMAC_PORTA } from '../../src/modulos/identidade/aplicacao/portas/hmac.porta';
import {
  IDENTIDADE_EXTERNA_REPOSITORIO,
  type IdentidadeExterna,
  type IdentidadeExternaRepositorio,
  type ProvedorIdentidade,
} from '../../src/modulos/identidade/aplicacao/portas/identidade-externa.repositorio';
import {
  type DadosOrganizacaoInicial,
  ORGANIZACAO_INICIAL,
  type OrganizacaoInicialPorta,
} from '../../src/modulos/identidade/aplicacao/portas/organizacao-inicial.porta';
import {
  type OrganizacaoDoUsuario,
  type AcessoNaSessao,
  type EntradaAcesso,
  ORGANIZACOES_DO_USUARIO,
  type OrganizacoesDoUsuarioPorta,
} from '../../src/modulos/identidade/aplicacao/portas/organizacoes-do-usuario.porta';
import {
  type IdentidadeOidc,
  type InicioOidc,
  PROVEDOR_OIDC,
  type ProvedorOidcPorta,
} from '../../src/modulos/identidade/aplicacao/portas/provedor-oidc.porta';
import {
  SESSAO_REPOSITORIO,
  type SessaoRepositorio,
} from '../../src/modulos/identidade/aplicacao/portas/sessao.repositorio';
import {
  type TentativaOidc,
  TENTATIVA_OIDC_REPOSITORIO,
  type TentativaOidcRepositorio,
} from '../../src/modulos/identidade/aplicacao/portas/tentativa-oidc.repositorio';
import {
  TOKEN_VERIFICACAO_REPOSITORIO,
  type TipoTokenVerificacao,
  type TokenVerificacao,
  type TokenVerificacaoRepositorio,
} from '../../src/modulos/identidade/aplicacao/portas/token-verificacao.repositorio';
import {
  type FiltroUsuariosPlataforma,
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
} from '../../src/modulos/identidade/aplicacao/portas/usuario.repositorio';
import {
  type AcaoTurnstile,
  VERIFICADOR_ROBO,
  type VerificadorRoboPorta,
} from '../../src/modulos/identidade/aplicacao/portas/verificador-robo.porta';
import { decodificarBase32 } from '../../src/modulos/identidade/dominio/base32';
import { Documento } from '../../src/compartilhado/dominio/documento.valor';
import { IdentidadeErros } from '../../src/modulos/identidade/dominio/identidade.erros';
import { Sessao } from '../../src/modulos/identidade/dominio/sessao.entidade';
import { Totp } from '../../src/modulos/identidade/dominio/totp';
import {
  type PerfilPlataforma,
  type Usuario,
  Usuario as UsuarioEntidade,
} from '../../src/modulos/identidade/dominio/usuario.entidade';
import { CASOS_DE_USO_IDENTIDADE } from '../../src/modulos/identidade/identidade.modulo';
import { GeradorTokenNode } from '../../src/modulos/identidade/infraestrutura/adaptadores/gerador-token-node';
import { HmacNode } from '../../src/modulos/identidade/infraestrutura/adaptadores/hmac-node';

export const AGORA_INICIAL = new Date('2026-12-03T12:00:00.000Z');

export class RelogioFalso implements Relogio {
  constructor(private atual: Date = AGORA_INICIAL) {}
  agora(): Date {
    return new Date(this.atual.getTime());
  }
  avancar(segundos: number): void {
    this.atual = new Date(this.atual.getTime() + segundos * 1000);
  }
}

export class GeradorIdSequencial implements GeradorId {
  private contador = 0;
  gerar(): string {
    this.contador += 1;
    return `0193a3f2-0000-7000-8000-${this.contador.toString().padStart(12, '0')}`;
  }
}

/** Executa na hora e roda as ações de "depois do commit" ao fim da transação externa. */
export class TransacaoFalsa implements GerenciadorTransacao {
  private profundidade = 0;
  private pendentes: (() => void | Promise<void>)[] = [];
  confirmadas = 0;

  async emTransacao<T>(operacao: () => Promise<T>): Promise<T> {
    this.profundidade += 1;
    try {
      const resultado = await operacao();
      this.profundidade -= 1;
      if (this.profundidade === 0) {
        this.confirmadas += 1;
        const acoes = this.pendentes;
        this.pendentes = [];
        for (const acao of acoes) await acao();
      }
      return resultado;
    } catch (erro) {
      this.profundidade -= 1;
      if (this.profundidade === 0) this.pendentes = [];
      throw erro;
    }
  }

  aposConfirmar(acao: () => void | Promise<void>): void {
    if (this.profundidade === 0) {
      void acao();
      return;
    }
    this.pendentes.push(acao);
  }
}

/** "Cifra" reversível e amarrada ao contexto, só para teste. */
export class CifradorFalso implements Cifrador {
  cifrar(texto: string, contexto = ''): string {
    return `cifrado(${contexto})${Buffer.from(texto).toString('base64')}`;
  }
  decifrar(cifrado: string, contexto = ''): string {
    const prefixo = `cifrado(${contexto})`;
    if (!cifrado.startsWith(prefixo)) throw new Error('contexto errado');
    return Buffer.from(cifrado.slice(prefixo.length), 'base64').toString();
  }
}

export class AuditoriaFalsa implements RegistradorAuditoria {
  readonly registros: EntradaAuditoria[] = [];
  registrar(entrada: EntradaAuditoria): Promise<void> {
    this.registros.push(entrada);
    return Promise.resolve();
  }
  acoes(): string[] {
    return this.registros.map((registro) => registro.acao);
  }
}

export class LimitadorFalso implements LimitadorRequisicoes {
  private readonly contagens = new Map<string, number>();
  consumir(chave: string, limite: number, janelaSegundos: number): Promise<ResultadoLimite> {
    const contagem = (this.contagens.get(chave) ?? 0) + 1;
    this.contagens.set(chave, contagem);
    return Promise.resolve({
      permitido: contagem <= limite,
      restante: Math.max(0, limite - contagem),
      reiniciaEmSegundos: janelaSegundos,
    });
  }
}

/** Hash rápido e reconhecível (o argon2 real é testado no próprio adaptador). */
export class HasherFalso implements HasherSenhaPorta {
  parametros = 'v1';
  gerar(texto: string): Promise<string> {
    return Promise.resolve(`hash:${this.parametros}:${texto}`);
  }
  verificar(hash: string, texto: string): Promise<boolean> {
    return Promise.resolve(hash.endsWith(`:${texto}`) && hash.startsWith('hash:'));
  }
  precisaRehash(hash: string): boolean {
    return !hash.startsWith(`hash:${this.parametros}:`);
  }
}

export class UsuariosMemoria implements UsuarioRepositorio {
  readonly porId = new Map<string, Usuario>();
  buscarPorId(id: string): Promise<Usuario | null> {
    return Promise.resolve(this.porId.get(id) ?? null);
  }
  buscarPorIdComBloqueio(id: string): Promise<Usuario | null> {
    return this.buscarPorId(id);
  }
  buscarPorIds(ids: readonly string[]): Promise<Usuario[]> {
    return Promise.resolve(ids.flatMap((id) => this.porId.get(id) ?? []));
  }
  buscarPorEmail(email: string): Promise<Usuario | null> {
    return Promise.resolve([...this.porId.values()].find((u) => u.email === email) ?? null);
  }
  listarAtivosPorPerfilPlataforma(perfil: PerfilPlataforma): Promise<Usuario[]> {
    return Promise.resolve(
      [...this.porId.values()].filter((u) => u.perfilPlataforma === perfil && u.status === 'ATIVO'),
    );
  }
  listarPlataforma(filtro: FiltroUsuariosPlataforma): Promise<{ itens: Usuario[]; total: number }> {
    const termo = filtro.busca?.trim().toLowerCase() ?? '';
    const filtrados = [...this.porId.values()]
      .filter(
        (u) =>
          (termo === '' || u.nome.toLowerCase().includes(termo) || u.email.includes(termo)) &&
          (filtro.status === undefined || u.status === filtro.status) &&
          (filtro.perfilPlataforma === undefined || u.perfilPlataforma === filtro.perfilPlataforma),
      )
      .reverse();
    const inicio = (filtro.pagina - 1) * filtro.tamanho;
    return Promise.resolve({
      itens: filtrados.slice(inicio, inicio + filtro.tamanho),
      total: filtrados.length,
    });
  }
  async inserir(usuario: Usuario): Promise<void> {
    if ((await this.buscarPorEmail(usuario.email)) !== null)
      throw IdentidadeErros.emailJaCadastrado();
    this.porId.set(usuario.id, usuario);
  }
  salvar(usuario: Usuario): Promise<void> {
    this.porId.set(usuario.id, usuario);
    return Promise.resolve();
  }
}

export class IdentidadesExternasMemoria implements IdentidadeExternaRepositorio {
  readonly itens: IdentidadeExterna[] = [];
  private readonly chaves = new Set<string>();
  buscarPorSujeito(
    provedor: ProvedorIdentidade,
    sujeito: string,
  ): Promise<IdentidadeExterna | null> {
    const chave = `${provedor}:${sujeito}`;
    return Promise.resolve(
      this.itens.find((item) => `${item.provedor}:${item.sujeito}` === chave) ?? null,
    );
  }
  existeParaUsuario(usuarioId: string, provedor: ProvedorIdentidade): Promise<boolean> {
    return Promise.resolve(this.chaves.has(`${provedor}:${usuarioId}`));
  }
  inserir(identidade: IdentidadeExterna): Promise<void> {
    this.itens.push(identidade);
    this.chaves.add(`${identidade.provedor}:${identidade.usuarioId}`);
    return Promise.resolve();
  }
}

export class FatoresMemoria implements FatorDoisFatoresRepositorio {
  readonly porUsuario = new Map<string, FatorDoisFatores>();
  buscarPorUsuario(usuarioId: string): Promise<FatorDoisFatores | null> {
    const fator = this.porUsuario.get(usuarioId);
    return Promise.resolve(fator === undefined ? null : { ...fator });
  }
  buscarPorUsuarioComBloqueio(usuarioId: string): Promise<FatorDoisFatores | null> {
    return this.buscarPorUsuario(usuarioId);
  }
  usuariosComFatorAtivo(usuarioIds: readonly string[]): Promise<Set<string>> {
    return Promise.resolve(
      new Set(usuarioIds.filter((id) => this.porUsuario.get(id)?.ativadoEm != null)),
    );
  }
  salvar(fator: FatorDoisFatores): Promise<void> {
    this.porUsuario.set(fator.usuarioId, { ...fator });
    return Promise.resolve();
  }
  removerDoUsuario(usuarioId: string): Promise<void> {
    this.porUsuario.delete(usuarioId);
    return Promise.resolve();
  }
}

interface CodigoGuardadoMemoria extends CodigoRecuperacaoGuardado {
  usuarioId: string;
  usadoEm: Date | null;
}

export class CodigosMemoria implements CodigoRecuperacaoRepositorio {
  itens: CodigoGuardadoMemoria[] = [];
  substituir(usuarioId: string, codigos: readonly NovoCodigoRecuperacao[]): Promise<void> {
    this.itens = this.itens.filter((item) => item.usuarioId !== usuarioId);
    this.itens.push(...codigos.map((codigo) => ({ ...codigo, usuarioId, usadoEm: null })));
    return Promise.resolve();
  }
  listarNaoUsados(usuarioId: string): Promise<CodigoRecuperacaoGuardado[]> {
    return Promise.resolve(
      this.itens
        .filter((item) => item.usuarioId === usuarioId && item.usadoEm === null)
        .map(({ id, hash }) => ({ id, hash })),
    );
  }
  marcarUsado(id: string, agora: Date): Promise<boolean> {
    const item = this.itens.find((codigo) => codigo.id === id && codigo.usadoEm === null);
    if (item === undefined) return Promise.resolve(false);
    item.usadoEm = agora;
    return Promise.resolve(true);
  }
  removerDoUsuario(usuarioId: string): Promise<void> {
    this.itens = this.itens.filter((item) => item.usuarioId !== usuarioId);
    return Promise.resolve();
  }
}

export class TokensMemoria implements TokenVerificacaoRepositorio {
  readonly itens: TokenVerificacao[] = [];
  inserir(token: TokenVerificacao): Promise<void> {
    this.itens.push({ ...token });
    return Promise.resolve();
  }
  buscarPorHashComBloqueio(
    hash: string,
    tipo: TipoTokenVerificacao,
  ): Promise<TokenVerificacao | null> {
    const token = this.itens.find((item) => item.hash === hash && item.tipo === tipo);
    return Promise.resolve(token === undefined ? null : { ...token });
  }
  marcarUsado(id: string, agora: Date): Promise<void> {
    const token = this.itens.find((item) => item.id === id);
    if (token !== undefined) token.usadoEm = agora;
    return Promise.resolve();
  }
  invalidarPendentes(usuarioId: string, tipo: TipoTokenVerificacao, agora: Date): Promise<void> {
    for (const item of this.itens) {
      if (item.usuarioId === usuarioId && item.tipo === tipo && item.usadoEm === null) {
        item.usadoEm = agora;
      }
    }
    return Promise.resolve();
  }
}

export class SessoesMemoria implements SessaoRepositorio {
  readonly porHash = new Map<string, { sessao: Sessao; segundos: number }>();
  salvar(sessao: Sessao, segundosDeVida: number): Promise<void> {
    this.porHash.set(sessao.hashToken, {
      sessao: Sessao.reconstituir(sessao.paraProps()),
      segundos: segundosDeVida,
    });
    return Promise.resolve();
  }
  buscarPorHash(hashToken: string): Promise<Sessao | null> {
    const item = this.porHash.get(hashToken);
    return Promise.resolve(
      item === undefined ? null : Sessao.reconstituir(item.sessao.paraProps()),
    );
  }
  listarDoUsuario(usuarioId: string): Promise<Sessao[]> {
    return Promise.resolve(
      [...this.porHash.values()]
        .filter((item) => item.sessao.usuarioId === usuarioId)
        .map((item) => Sessao.reconstituir(item.sessao.paraProps())),
    );
  }
  remover(sessao: Pick<Sessao, 'hashToken' | 'usuarioId'>): Promise<void> {
    this.porHash.delete(sessao.hashToken);
    return Promise.resolve();
  }
  async removerTodasDoUsuario(usuarioId: string): Promise<number> {
    const sessoes = await this.listarDoUsuario(usuarioId);
    for (const sessao of sessoes) this.porHash.delete(sessao.hashToken);
    return sessoes.length;
  }
  doUsuario(usuarioId: string): Sessao[] {
    return [...this.porHash.values()]
      .filter((item) => item.sessao.usuarioId === usuarioId)
      .map((item) => item.sessao);
  }
}

export class DesafiosMemoria implements DesafioSegundoFatorRepositorio {
  readonly porHash = new Map<string, DesafioSegundoFator>();
  criar(hashToken: string, desafio: DesafioSegundoFator): Promise<void> {
    this.porHash.set(hashToken, { ...desafio });
    return Promise.resolve();
  }
  buscar(hashToken: string): Promise<DesafioSegundoFator | null> {
    const desafio = this.porHash.get(hashToken);
    return Promise.resolve(desafio === undefined ? null : { ...desafio });
  }
  registrarErro(hashToken: string): Promise<number> {
    const desafio = this.porHash.get(hashToken);
    if (desafio === undefined) return Promise.resolve(1);
    desafio.erros += 1;
    return Promise.resolve(desafio.erros);
  }
  remover(hashToken: string): Promise<void> {
    this.porHash.delete(hashToken);
    return Promise.resolve();
  }
  removerTodosDoUsuario(usuarioId: string): Promise<void> {
    for (const [hash, desafio] of this.porHash) {
      if (desafio.usuarioId === usuarioId) this.porHash.delete(hash);
    }
    return Promise.resolve();
  }
}

export class TentativasMemoria implements TentativaOidcRepositorio {
  readonly porId = new Map<string, TentativaOidc>();
  salvar(id: string, tentativa: TentativaOidc): Promise<void> {
    this.porId.set(id, tentativa);
    return Promise.resolve();
  }
  consumir(id: string): Promise<TentativaOidc | null> {
    const tentativa = this.porId.get(id) ?? null;
    this.porId.delete(id);
    return Promise.resolve(tentativa);
  }
}

export class ContadorFalhasMemoria implements ContadorFalhasLoginPorta {
  readonly falhas = new Map<string, number>();
  estaBloqueado(chave: string, regra: RegraFalhasLogin): Promise<boolean> {
    return Promise.resolve((this.falhas.get(chave) ?? 0) >= regra.maximo);
  }
  registrarFalha(chave: string): Promise<void> {
    this.falhas.set(chave, (this.falhas.get(chave) ?? 0) + 1);
    return Promise.resolve();
  }
  zerar(chave: string): Promise<void> {
    this.falhas.delete(chave);
    return Promise.resolve();
  }
}

export class RoboFalso implements VerificadorRoboPorta {
  aprova = true;
  readonly chamadas: { token: string; acaoEsperada: AcaoTurnstile }[] = [];
  verificar(entrada: { token: string; ip: string; acaoEsperada: AcaoTurnstile }): Promise<boolean> {
    this.chamadas.push({ token: entrada.token, acaoEsperada: entrada.acaoEsperada });
    return Promise.resolve(this.aprova && entrada.token !== '');
  }
}

export class ProvedorOidcFalso implements ProvedorOidcPorta {
  habilitadoValor = true;
  identidade: IdentidadeOidc | Error = {
    sujeito: 'google-sub-1',
    email: 'maria@exemplo.com.br',
    emailVerificado: true,
    nome: 'Maria Google',
  };
  habilitado(): boolean {
    return this.habilitadoValor;
  }
  montarUrlAutorizacao(): Promise<InicioOidc> {
    return Promise.resolve({
      url: 'https://accounts.google.test/autorizar?state=estado',
      tentativa: { codeVerifier: 'verificador', state: 'estado', nonce: 'nonce' },
    });
  }
  concluir(): Promise<IdentidadeOidc> {
    return this.identidade instanceof Error
      ? Promise.reject(this.identidade)
      : Promise.resolve(this.identidade);
  }
}

export class OrganizacoesFalsas implements OrganizacaoInicialPorta, OrganizacoesDoUsuarioPorta {
  readonly criadas: DadosOrganizacaoInicial[] = [];
  readonly porUsuario = new Map<string, OrganizacaoDoUsuario[]>();
  criar(dados: DadosOrganizacaoInicial): Promise<{ organizacaoId: string }> {
    this.criadas.push(dados);
    const organizacaoId = `org-${String(this.criadas.length)}`;
    const lista = this.porUsuario.get(dados.usuarioId) ?? [];
    lista.push({ id: organizacaoId, nome: dados.nome, perfil: 'ADMIN', status: 'ATIVA' });
    this.porUsuario.set(dados.usuarioId, lista);
    return Promise.resolve({ organizacaoId });
  }
  listar(usuarioId: string): Promise<OrganizacaoDoUsuario[]> {
    return Promise.resolve([...(this.porUsuario.get(usuarioId) ?? [])]);
  }
  /** Catálogo real de permissões (spec 003) sobre o vínculo guardado aqui. */
  acesso(entrada: EntradaAcesso): Promise<AcessoNaSessao> {
    const vinculo = (this.porUsuario.get(entrada.usuarioId) ?? []).find(
      (organizacao) => organizacao.id === entrada.organizacaoId,
    );
    const fator = {
      doisFatoresAtivo: entrada.doisFatoresAtivo,
      segundoFatorVerificado: entrada.segundoFatorVerificado,
    };
    const organizacao = calcularAcesso(vinculo?.status === 'ATIVA' ? vinculo.perfil : null, fator);
    return Promise.resolve({
      permissoes: organizacao.permissoes.filter(ehPermissaoOrganizacao),
      exigeSegundoFator: organizacao.exigeSegundoFator,
      permissoesPlataforma: calcularAcesso(entrada.perfilPlataforma, fator).permissoes.filter(
        ehPermissaoPlataforma,
      ),
    });
  }
  readonly acessosRegistrados: { usuarioId: string; organizacaoId: string }[] = [];
  registrarAcesso(usuarioId: string, organizacaoId: string): Promise<void> {
    const vinculo = (this.porUsuario.get(usuarioId) ?? []).find(
      (organizacao) => organizacao.id === organizacaoId,
    );
    if (vinculo === undefined) return Promise.reject(OrganizacoesErros.organizacaoNaoEncontrada());
    this.acessosRegistrados.push({ usuarioId, organizacaoId });
    return Promise.resolve();
  }
}

/** Convites falsos: o token `convite|<organizacaoId>|<email>` vale para aquele e-mail. */
export class ConvitesFalsos implements ConvitesPorta {
  readonly aceites: AceiteConvite[] = [];
  private conviteDe(token: string, email: string): { organizacaoId: string } {
    const [, organizacaoId, emailConvite] = token.split('|');
    if (organizacaoId === undefined || emailConvite === undefined) {
      throw OrganizacoesErros.conviteInvalido();
    }
    if (emailConvite !== email) throw OrganizacoesErros.conviteEmailDivergente();
    return { organizacaoId };
  }
  validarParaCadastro(token: string, email: string): Promise<{ organizacaoId: string }> {
    try {
      return Promise.resolve(this.conviteDe(token, email));
    } catch (erro) {
      return Promise.reject(erro instanceof Error ? erro : new Error(String(erro)));
    }
  }
  aceitarNoCadastro(aceite: AceiteConvite): Promise<{ organizacaoId: string }> {
    this.aceites.push(aceite);
    return this.validarParaCadastro(aceite.token, aceite.email);
  }
  aceitar(aceite: Omit<AceiteConvite, 'email'>): Promise<{ organizacaoId: string }> {
    const [, organizacaoId] = aceite.token.split('|');
    if (organizacaoId === undefined) return Promise.reject(OrganizacoesErros.conviteInvalido());
    this.aceites.push({ ...aceite, email: '' });
    return Promise.resolve({ organizacaoId });
  }
}

export class EmailsFalsos implements EmailTransacionalPorta {
  readonly enviados: EmailIdentidade[] = [];
  enfileirar(email: EmailIdentidade): Promise<void> {
    this.enviados.push(email);
    return Promise.resolve();
  }
}

/** HMAC-SHA1 real (adaptador `node:crypto`), para os testes do domínio que não podem importá-lo. */
export const hmacSha1Real = new HmacNode();

export function loggerFalso(): Pick<
  PinoLogger,
  'setContext' | 'warn' | 'info' | 'error' | 'debug'
> {
  const nada = (): void => undefined;
  return { setContext: nada, warn: nada, info: nada, error: nada, debug: nada };
}

export const OPCOES_TESTE: OpcoesIdentidade = {
  appUrl: 'http://localhost:5180',
  sessao: { duracaoSegundos: 604800, inatividadeSegundos: 86400 },
  confirmacaoEmailValidadeSegundos: 86400,
  redefinicaoSenhaValidadeSegundos: 1800,
  falhasLogin: { maximo: 10, janelaSegundos: 900, bloqueioSegundos: 900 },
  reenvioConfirmacaoPorHora: 3,
  emissorDoisFatores: 'WabazSMS',
};

/** Todos os falsos do módulo identidade, prontos para inspeção nos testes. */
export function criarFalsos() {
  return {
    relogio: new RelogioFalso(),
    geradorId: new GeradorIdSequencial(),
    transacao: new TransacaoFalsa(),
    cifrador: new CifradorFalso(),
    auditoria: new AuditoriaFalsa(),
    limitador: new LimitadorFalso(),
    hasher: new HasherFalso(),
    usuarios: new UsuariosMemoria(),
    identidades: new IdentidadesExternasMemoria(),
    fatores: new FatoresMemoria(),
    codigos: new CodigosMemoria(),
    tokens: new TokensMemoria(),
    sessoes: new SessoesMemoria(),
    desafios: new DesafiosMemoria(),
    tentativas: new TentativasMemoria(),
    falhas: new ContadorFalhasMemoria(),
    robo: new RoboFalso(),
    oidc: new ProvedorOidcFalso(),
    organizacoes: new OrganizacoesFalsas(),
    convites: new ConvitesFalsos(),
    emails: new EmailsFalsos(),
    geradorToken: new GeradorTokenNode(),
    hmac: new HmacNode(),
  };
}

export type FalsosIdentidade = ReturnType<typeof criarFalsos>;

export interface KitIdentidade {
  modulo: TestingModule;
  falsos: FalsosIdentidade;
}

/** Monta os casos de uso reais da identidade sobre os falsos (injeção do Nest, sem HTTP). */
export async function criarKitIdentidade(
  opcoes: OpcoesIdentidade = OPCOES_TESTE,
): Promise<KitIdentidade> {
  const falsos = criarFalsos();
  const providers: Provider[] = [
    ...CASOS_DE_USO_IDENTIDADE,
    { provide: OPCOES_IDENTIDADE, useValue: opcoes },
    { provide: RELOGIO, useValue: falsos.relogio },
    { provide: GERADOR_ID, useValue: falsos.geradorId },
    { provide: GERENCIADOR_TRANSACAO, useValue: falsos.transacao },
    { provide: CIFRADOR, useValue: falsos.cifrador },
    { provide: REGISTRADOR_AUDITORIA, useValue: falsos.auditoria },
    { provide: LIMITADOR_REQUISICOES, useValue: falsos.limitador },
    { provide: HASHER_SENHA, useValue: falsos.hasher },
    { provide: USUARIO_REPOSITORIO, useValue: falsos.usuarios },
    { provide: IDENTIDADE_EXTERNA_REPOSITORIO, useValue: falsos.identidades },
    { provide: FATOR_DOIS_FATORES_REPOSITORIO, useValue: falsos.fatores },
    { provide: CODIGO_RECUPERACAO_REPOSITORIO, useValue: falsos.codigos },
    { provide: TOKEN_VERIFICACAO_REPOSITORIO, useValue: falsos.tokens },
    { provide: SESSAO_REPOSITORIO, useValue: falsos.sessoes },
    { provide: DESAFIO_SEGUNDO_FATOR_REPOSITORIO, useValue: falsos.desafios },
    { provide: TENTATIVA_OIDC_REPOSITORIO, useValue: falsos.tentativas },
    { provide: CONTADOR_FALHAS_LOGIN, useValue: falsos.falhas },
    { provide: VERIFICADOR_ROBO, useValue: falsos.robo },
    { provide: PROVEDOR_OIDC, useValue: falsos.oidc },
    { provide: ORGANIZACAO_INICIAL, useValue: falsos.organizacoes },
    { provide: ORGANIZACOES_DO_USUARIO, useValue: falsos.organizacoes },
    { provide: EMAIL_TRANSACIONAL, useValue: falsos.emails },
    { provide: CONVITES, useValue: falsos.convites },
    { provide: GERADOR_TOKEN, useValue: falsos.geradorToken },
    { provide: HMAC_PORTA, useValue: falsos.hmac },
    { provide: PinoLogger, useValue: loggerFalso() },
  ];
  const modulo = await Test.createTestingModule({ providers }).compile();
  return { modulo, falsos };
}

export interface DadosUsuarioTeste {
  id?: string;
  nome?: string;
  email?: string;
  senha?: string | null;
  documento?: string | null;
  emailConfirmado?: boolean;
  bloqueado?: boolean;
  perfilPlataforma?: 'SUPER_ADMIN' | 'SUPORTE';
}

export const SENHA_VALIDA = 'senha-forte-de-teste';

/** Grava um usuário direto no repositório falso (senha com o hash falso). */
export function semearUsuario(falsos: FalsosIdentidade, dados: DadosUsuarioTeste = {}): Usuario {
  const senha = dados.senha === undefined ? SENHA_VALIDA : dados.senha;
  const documento = dados.documento === undefined ? '52998224725' : dados.documento;
  const usuario = UsuarioEntidade.reconstituir({
    id: dados.id ?? falsos.geradorId.gerar(),
    nome: dados.nome ?? 'Maria Souza',
    email: dados.email ?? 'maria@exemplo.com.br',
    senhaHash: senha === null ? null : `hash:${falsos.hasher.parametros}:${senha}`,
    documento: documento === null ? null : Documento.criar(documento),
    emailConfirmadoEm: dados.emailConfirmado === false ? null : AGORA_INICIAL,
    status: dados.bloqueado === true ? 'BLOQUEADO' : 'ATIVO',
    perfilPlataforma: dados.perfilPlataforma ?? null,
    criadoEm: AGORA_INICIAL,
    atualizadoEm: AGORA_INICIAL,
    ultimoLoginEm: null,
    bloqueadoEm: dados.bloqueado === true ? AGORA_INICIAL : null,
    bloqueioMotivo: dados.bloqueado === true ? 'Bloqueio de teste' : null,
  });
  falsos.usuarios.porId.set(usuario.id, usuario);
  return usuario;
}

/** Código TOTP do instante atual do relógio falso para um segredo em base32. */
export function codigoTotp(
  falsos: FalsosIdentidade,
  segredoBase32: string,
  desvioPassos = 0n,
): string {
  const segredo = decodificarBase32(segredoBase32);
  if (segredo === null) throw new Error('segredo base32 inválido');
  const totp = new Totp(falsos.hmac);
  return totp.gerar(segredo, totp.passoDe(falsos.relogio.agora()) + desvioPassos);
}

/** Configura e ativa a 2FA pelos casos de uso reais; devolve o segredo e os códigos. */
export async function ativarDoisFatores(
  kit: KitIdentidade,
  usuarioId: string,
): Promise<{ segredoBase32: string; codigosRecuperacao: string[]; tokenSessao: string }> {
  const { segredoBase32 } = await kit.modulo
    .get(ConfigurarDoisFatoresCasoDeUso)
    .executar({ usuarioId });
  const { codigosRecuperacao, tokenSessao } = await kit.modulo
    .get(AtivarDoisFatoresCasoDeUso)
    .executar({
      usuarioId,
      sessaoIdAtual: 'nenhuma',
      codigo: codigoTotp(kit.falsos, segredoBase32),
      ip: '127.0.0.1',
      agenteUsuario: 'jest',
    });
  // O próximo código precisa ser de outro passo (anti-reuso).
  kit.falsos.relogio.avancar(30);
  return { segredoBase32, codigosRecuperacao, tokenSessao };
}
