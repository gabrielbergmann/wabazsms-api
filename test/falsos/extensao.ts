import { createHash } from 'node:crypto';
import type { Relogio } from '../../src/compartilhado/aplicacao/relogio.porta';
import { AutorizarExtensaoCasoDeUso } from '../../src/modulos/extensao/aplicacao/casos-de-uso/autorizar-extensao.caso-de-uso';
import { ConectarExtensaoCasoDeUso } from '../../src/modulos/extensao/aplicacao/casos-de-uso/conectar-extensao.caso-de-uso';
import { DesconectarExtensaoCasoDeUso } from '../../src/modulos/extensao/aplicacao/casos-de-uso/desconectar-extensao.caso-de-uso';
import { ListarPedidosExtensaoCasoDeUso } from '../../src/modulos/extensao/aplicacao/casos-de-uso/listar-pedidos-extensao.caso-de-uso';
import type { OpcoesExtensao } from '../../src/modulos/extensao/aplicacao/opcoes-extensao';
import type { AutorizacaoExtensaoRepositorio } from '../../src/modulos/extensao/aplicacao/portas/autorizacao-extensao.repositorio';
import type { OrganizacoesExtensaoPorta } from '../../src/modulos/extensao/aplicacao/portas/organizacoes-extensao.porta';
import type {
  PedidoExtensao,
  PedidosExtensaoPorta,
} from '../../src/modulos/extensao/aplicacao/portas/pedidos-extensao.porta';
import type { AutorizacaoExtensao } from '../../src/modulos/extensao/dominio/autorizacao-extensao';
import { SegredosExtensaoNode } from '../../src/modulos/extensao/infraestrutura/adaptadores/segredos-extensao.node';
import { SessoesExtensaoAdaptador } from '../../src/modulos/extensao/infraestrutura/adaptadores/sessoes-extensao.adaptador';
import { AbrirSessaoExtensaoCasoDeUso } from '../../src/modulos/identidade/aplicacao/casos-de-uso/abrir-sessao-extensao.caso-de-uso';
import { CriarSessaoCasoDeUso } from '../../src/modulos/identidade/aplicacao/casos-de-uso/criar-sessao.caso-de-uso';
import { EncerrarSessaoCasoDeUso } from '../../src/modulos/identidade/aplicacao/casos-de-uso/encerrar-sessao.caso-de-uso';
import type { KitIdentidade } from './identidade';

export const ID_EXTENSAO = 'abcdefghijklmnopabcdefghijklmnop';
export const OUTRA_EXTENSAO = 'ponmlkjihgfedcbaponmlkjihgfedcba';
export const ESTADO_EXTENSAO = 'estado-da-extensao-0123456789';
/** Verificador de exemplo da RFC 7636 (apêndice B), só de teste. */
export const VERIFICADOR_EXTENSAO = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
export const desafioPkce = (verificador: string): string =>
  createHash('sha256').update(verificador).digest('base64url');

/** Autorizações em memória, com vencimento pelo relógio falso e consumo de uso único. */
export class AutorizacoesExtensaoMemoria implements AutorizacaoExtensaoRepositorio {
  readonly porHash = new Map<string, { autorizacao: AutorizacaoExtensao; venceEm: number }>();

  constructor(private readonly relogio: Relogio) {}

  salvar(hash: string, autorizacao: AutorizacaoExtensao, segundosDeVida: number): Promise<void> {
    const venceEm = this.relogio.agora().getTime() + segundosDeVida * 1000;
    this.porHash.set(hash, { autorizacao, venceEm });
    return Promise.resolve();
  }

  consumir(hash: string): Promise<AutorizacaoExtensao | null> {
    const item = this.porHash.get(hash);
    this.porHash.delete(hash);
    const vale = item !== undefined && this.relogio.agora().getTime() < item.venceEm;
    return Promise.resolve(vale ? item.autorizacao : null);
  }
}

export class OrganizacoesExtensaoFalsas implements OrganizacoesExtensaoPorta {
  podeLer = true;
  podeLerPedidos(): Promise<boolean> {
    return Promise.resolve(this.podeLer);
  }
  nome(): Promise<string> {
    return Promise.resolve('Loja Exemplo');
  }
}

export class PedidosExtensaoFalsos implements PedidosExtensaoPorta {
  itens: PedidoExtensao[] = [];
  readonly chamadas: { organizacaoId: string; maximo: number }[] = [];
  listarAbertos(organizacaoId: string, maximo: number): Promise<PedidoExtensao[]> {
    this.chamadas.push({ organizacaoId, maximo });
    return Promise.resolve(this.itens);
  }
}

/** Sessão do app com 2FA verificada; devolve o id público dela. */
export async function abrirSessaoApp(
  identidade: KitIdentidade,
  usuarioId: string,
  organizacaoAtivaId: string,
): Promise<string> {
  const { sessao } = await identidade.modulo.get(CriarSessaoCasoDeUso).executar({
    usuarioId,
    segundoFatorVerificado: true,
    organizacaoAtivaId,
    ip: '203.0.113.10',
    agenteUsuario: 'app',
  });
  return sessao.id;
}

/** Casos de uso da extensão sobre a identidade real do kit (sessões, usuários e relógio). */
export function montarExtensao(
  identidade: KitIdentidade,
  opcoes: OpcoesExtensao = { idsAceitos: [ID_EXTENSAO, OUTRA_EXTENSAO] },
) {
  const { falsos, modulo } = identidade;
  const autorizacoes = new AutorizacoesExtensaoMemoria(falsos.relogio);
  const segredos = new SegredosExtensaoNode();
  const organizacoes = new OrganizacoesExtensaoFalsas();
  const pedidos = new PedidosExtensaoFalsos();
  const sessoes = new SessoesExtensaoAdaptador(
    modulo.get(AbrirSessaoExtensaoCasoDeUso),
    modulo.get(EncerrarSessaoCasoDeUso),
  );
  return {
    opcoes,
    autorizacoes,
    segredos,
    organizacoes,
    pedidos,
    autorizar: new AutorizarExtensaoCasoDeUso(autorizacoes, segredos, falsos.relogio, opcoes),
    conectar: new ConectarExtensaoCasoDeUso(
      autorizacoes,
      segredos,
      sessoes,
      organizacoes,
      falsos.auditoria,
      falsos.transacao,
      opcoes,
    ),
    listar: new ListarPedidosExtensaoCasoDeUso(pedidos),
    desconectar: new DesconectarExtensaoCasoDeUso(sessoes, falsos.auditoria),
  };
}

export type KitExtensao = ReturnType<typeof montarExtensao>;
