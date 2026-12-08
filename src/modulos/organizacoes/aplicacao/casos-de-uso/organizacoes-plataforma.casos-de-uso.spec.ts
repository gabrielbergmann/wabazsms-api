import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  criarKitOrganizacoes,
  type FalsosOrganizacoes,
  type KitOrganizacoes,
  semearMembro,
  semearOrganizacao,
} from '../../../../../test/falsos/organizacoes';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { BloquearOrganizacaoCasoDeUso } from './bloquear-organizacao.caso-de-uso';
import { ConsultarSituacaoOrganizacaoCasoDeUso } from './consultar-situacao-organizacao.caso-de-uso';
import { DesbloquearOrganizacaoCasoDeUso } from './desbloquear-organizacao.caso-de-uso';
import { ListarNomesOrganizacoesCasoDeUso } from './listar-nomes-organizacoes.caso-de-uso';
import { ListarOrganizacoesPlataformaCasoDeUso } from './listar-organizacoes-plataforma.caso-de-uso';
import { ObterOrganizacaoPlataformaCasoDeUso } from './obter-organizacao-plataforma.caso-de-uso';

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  throw new Error('deveria lançar');
}

const MOTIVO = 'Fraude confirmada pelo suporte';

describe('organizações pela plataforma (spec 010)', () => {
  let kit: KitOrganizacoes;
  let falsos: FalsosOrganizacoes;

  beforeEach(async () => {
    kit = await criarKitOrganizacoes();
    falsos = kit.falsos;
  });

  it('lista com busca por nome, e-mail ou documento (só dígitos) e filtro de status', async () => {
    await semearOrganizacao(falsos, {
      nome: 'Loja Azul',
      emailContato: 'azul@exemplo.com.br',
      criadoEm: new Date('2026-12-01T10:00:00Z'),
    });
    await semearOrganizacao(falsos, {
      nome: 'Mercado Verde',
      documentoNumero: '52998224725',
      status: 'BLOQUEADA',
      criadoEm: new Date('2026-12-02T10:00:00Z'),
    });
    const listar = kit.modulo.get(ListarOrganizacoesPlataformaCasoDeUso);

    const todas = await listar.executar({ pagina: 1, tamanho: 20 });
    expect(todas.itens.map((o) => o.nome)).toEqual(['Mercado Verde', 'Loja Azul']);
    expect(todas).toMatchObject({ total: 2, pagina: 1, tamanho: 20 });
    const porNome = await listar.executar({ busca: 'azul', pagina: 1, tamanho: 20 });
    expect(porNome.itens.map((o) => o.nome)).toEqual(['Loja Azul']);
    const porDocumento = await listar.executar({ busca: '529.982.247-25', pagina: 1, tamanho: 20 });
    expect(porDocumento.itens.map((o) => o.nome)).toEqual(['Mercado Verde']);
    const bloqueadas = await listar.executar({ status: 'BLOQUEADA', pagina: 1, tamanho: 20 });
    expect(bloqueadas.total).toBe(1);
    const segunda = await listar.executar({ pagina: 2, tamanho: 1 });
    expect(segunda.itens.map((o) => o.nome)).toEqual(['Loja Azul']);
  });

  it('devolve o nome de cada organização existente entre os ids', async () => {
    const azul = await semearOrganizacao(falsos, { nome: 'Loja Azul' });
    const listar = kit.modulo.get(ListarNomesOrganizacoesCasoDeUso);

    expect(await listar.executar([])).toEqual(new Map());
    expect(await listar.executar([azul.id, azul.id, 'nao-existe'])).toEqual(
      new Map([[azul.id, 'Loja Azul']]),
    );
  });

  it('detalha com membros e perfis; inexistente: ORGANIZACAO_NAO_ENCONTRADA', async () => {
    const organizacao = await semearOrganizacao(falsos);
    await semearMembro(falsos, organizacao.id, { usuarioId: 'u-admin', perfil: 'ADMIN' });
    await semearMembro(falsos, organizacao.id, { usuarioId: 'u-op', perfil: 'OPERADOR' });
    const obter = kit.modulo.get(ObterOrganizacaoPlataformaCasoDeUso);

    const detalhe = await obter.executar({ organizacaoId: organizacao.id });
    expect(detalhe.organizacao.id).toBe(organizacao.id);
    expect(detalhe.totalMembros).toBe(2);
    expect(detalhe.membros.map((m) => [m.usuarioId, m.perfil, m.voce])).toEqual([
      ['u-admin', 'ADMIN', false],
      ['u-op', 'OPERADOR', false],
    ]);
    expect(await codigoDoErro(obter.executar({ organizacaoId: 'nao-existe' }))).toBe(
      'ORGANIZACAO_NAO_ENCONTRADA',
    );
  });

  it('bloqueia e desbloqueia com auditoria e aviso ao app; repetir não muda nada (RF19)', async () => {
    const organizacao = await semearOrganizacao(falsos);
    const bloquear = kit.modulo.get(BloquearOrganizacaoCasoDeUso);
    const desbloquear = kit.modulo.get(DesbloquearOrganizacaoCasoDeUso);
    const situacao = kit.modulo.get(ConsultarSituacaoOrganizacaoCasoDeUso);
    const entrada = {
      organizacaoId: organizacao.id,
      motivo: MOTIVO,
      autorUsuarioId: 'u-sa',
      ip: '203.0.113.9',
      rastreio: 'r-1',
    };

    const bloqueada = await bloquear.executar(entrada);
    expect(bloqueada).toMatchObject({ status: 'BLOQUEADA', bloqueioMotivo: MOTIVO });
    await bloquear.executar(entrada);
    expect(await situacao.executar(organizacao.id)).toEqual({ status: 'BLOQUEADA' });
    expect(falsos.auditoria.registros).toEqual([
      expect.objectContaining({
        acao: 'plataforma.organizacao_bloqueada',
        atorId: 'u-sa',
        organizacaoId: organizacao.id,
        ip: '203.0.113.9',
        rastreio: 'r-1',
        dados: { motivo: MOTIVO, antes: 'ATIVA', depois: 'BLOQUEADA' },
      }),
    ]);
    expect(falsos.hub.tipos()).toEqual(['organizacao.atualizada']);

    const semRede = {
      organizacaoId: entrada.organizacaoId,
      motivo: entrada.motivo,
      autorUsuarioId: entrada.autorUsuarioId,
    };
    const ativa = await desbloquear.executar(semRede);
    expect(ativa).toMatchObject({ status: 'ATIVA', bloqueadaEm: null, bloqueioMotivo: null });
    await desbloquear.executar(semRede);
    expect(falsos.auditoria.acoes()).toEqual([
      'plataforma.organizacao_bloqueada',
      'plataforma.organizacao_desbloqueada',
    ]);
    expect(await codigoDoErro(bloquear.executar({ ...entrada, organizacaoId: 'x' }))).toBe(
      'ORGANIZACAO_NAO_ENCONTRADA',
    );
  });
});
