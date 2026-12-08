import { describe, expect, it } from '@jest/globals';
import { kitIntegracoes } from '../../../../../test/falsos/integracoes';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import type { EscopoChaveApi } from '../../dominio/escopo-chave-api';

async function codigoDe(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  return 'SEM_ERRO';
}

function preparar() {
  const kit = kitIntegracoes();
  kit.acesso.admins.add('o1:u1');
  const criar = (
    escopos: EscopoChaveApi[] = ['NUMEROS_COMPRAR', 'PEDIDOS_LER', 'CARTEIRA_LER'],
    ipsPermitidos: string[] = [],
  ) =>
    kit.casos.criarChave.executar({
      organizacaoId: 'o1',
      usuarioId: 'u1',
      nome: 'Integração WABAZ',
      escopos,
      ipsPermitidos,
      ip: '203.0.113.1',
      rastreio: 'req-1',
    });
  const autenticar = (
    autorizacao: string | undefined,
    escopos: EscopoChaveApi[] = [],
    ip = '203.0.113.9',
  ) => kit.casos.autenticar.executar({ autorizacao, ip, escopos });
  return { kit, criar, autenticar };
}

describe('CriarChaveApi, ListarChavesApi e RevogarChaveApi', () => {
  it('devolve a chave uma vez e guarda só prefixo e hash (RF01, RF02)', async () => {
    const { kit, criar } = preparar();
    const criada = await criar(['PEDIDOS_LER'], ['198.51.100.0/24']);
    expect(criada.chave).toMatch(/^wsms_[0-9a-f]{12}_[A-Za-z0-9_-]{43}$/);
    expect(criada.visao).toMatchObject({
      nome: 'Integração WABAZ',
      prefixo: 'wsms_000000000001',
      escopos: ['PEDIDOS_LER'],
      ipsPermitidos: ['198.51.100.0/24'],
      situacao: 'ATIVA',
      criadaPor: { id: 'u1', nome: 'Ana Admin' },
      revogadaEm: null,
    });
    const segredo = criada.chave.split('_').slice(2).join('_');
    const guardada = [...kit.chaves.porId.values()][0]?.paraProps();
    const colunas = { ...guardada, ipsPermitidos: guardada?.ipsPermitidos.paraTextos() };
    expect(JSON.stringify(colunas)).not.toContain(segredo);
    expect(guardada?.hashSegredo).toBe(kit.segredos.hashSegredoChave(segredo));
    expect(kit.auditoria.registros[0]).toMatchObject({
      acao: 'integracoes.chave_criada',
      atorTipo: 'USUARIO',
      atorId: 'u1',
      ip: '203.0.113.1',
      rastreio: 'req-1',
      dados: { prefixo: 'wsms_000000000001', escopos: ['PEDIDOS_LER'] },
    });

    const lista = await kit.casos.listarChaves.executar({ organizacaoId: 'o1' });
    expect(lista).toHaveLength(1);
    expect(JSON.stringify(lista)).not.toContain(segredo);
    expect(JSON.stringify(lista)).not.toContain(guardada?.hashSegredo);
    expect(await kit.casos.listarChaves.executar({ organizacaoId: 'o2' })).toEqual([]);
  });

  it('sorteia outro prefixo se o primeiro já existe e desiste depois de 3', async () => {
    const { kit, criar } = preparar();
    await criar();
    kit.segredos.prefixosForcados.push('000000000001');
    expect((await criar()).visao.prefixo).toBe('wsms_000000000002');
    kit.segredos.prefixosForcados.push('000000000001', '000000000002', '000000000001');
    await expect(criar()).rejects.toThrow('nenhum prefixo');
  });

  it('recusa a chave acima do limite de ativas (RF04); revogada não conta', async () => {
    const { kit, criar } = preparar();
    const primeira = await criar();
    await criar();
    await criar();
    expect(await codigoDe(criar())).toBe('API_LIMITE_CHAVES');
    await kit.casos.revogarChave.executar({
      organizacaoId: 'o1',
      chaveId: primeira.visao.id,
      usuarioId: 'u1',
    });
    expect(await codigoDe(criar())).toBe('SEM_ERRO');
  });

  it('revoga com data e autor, uma vez só, e a chave deixa de autenticar (RF03)', async () => {
    const { kit, criar, autenticar } = preparar();
    const criada = await criar();
    expect(await codigoDe(autenticar(`Bearer ${criada.chave}`))).toBe('SEM_ERRO');
    const revogada = await kit.casos.revogarChave.executar({
      organizacaoId: 'o1',
      chaveId: criada.visao.id,
      usuarioId: 'u1',
      ip: '203.0.113.1',
    });
    expect(revogada.situacao).toBe('REVOGADA');
    expect(revogada.revogadaEm).toEqual(kit.relogio.agora());
    expect(await codigoDe(autenticar(`Bearer ${criada.chave}`))).toBe('API_CHAVE_INVALIDA');
    await kit.casos.revogarChave.executar({
      organizacaoId: 'o1',
      chaveId: criada.visao.id,
      usuarioId: 'u2',
    });
    expect(
      kit.auditoria.acoes().filter((acao) => acao === 'integracoes.chave_revogada'),
    ).toHaveLength(1);
    expect(
      await codigoDe(
        kit.casos.revogarChave.executar({
          organizacaoId: 'o2',
          chaveId: criada.visao.id,
          usuarioId: 'u9',
        }),
      ),
    ).toBe('API_CHAVE_NAO_ENCONTRADA');
  });
});

describe('AutenticarChaveApi', () => {
  it('chave válida age em nome do criador na organização dona (RF05, ADR-003)', async () => {
    const { criar, autenticar } = preparar();
    const criada = await criar();
    expect(await autenticar(`bearer   ${criada.chave}`, ['CARTEIRA_LER'])).toEqual({
      organizacaoId: 'o1',
      usuarioId: 'u1',
      chaveApiId: criada.visao.id,
    });
  });

  it('formato errado, prefixo inexistente e segredo trocado dão o mesmo 401 (RF06)', async () => {
    const { criar, autenticar, kit } = preparar();
    const criada = await criar();
    const trocada = `${criada.chave.slice(0, -1)}${criada.chave.endsWith('A') ? 'B' : 'A'}`;
    const outroPrefixo = criada.chave.replace('000000000001', 'ffffffffffff');
    expect(await codigoDe(autenticar(undefined))).toBe('API_CHAVE_AUSENTE');
    expect(await codigoDe(autenticar('Basic abc'))).toBe('API_CHAVE_AUSENTE');
    expect(await codigoDe(autenticar('Bearer wsms_errado'))).toBe('API_CHAVE_INVALIDA');
    expect(await codigoDe(autenticar(`Bearer ${outroPrefixo}`))).toBe('API_CHAVE_INVALIDA');
    expect(await codigoDe(autenticar(`Bearer ${trocada}`))).toBe('API_CHAVE_INVALIDA');
    expect(kit.contador.falhas.get('203.0.113.9')).toBe(5);
  });

  it('IP fora da lista dá 403 e avisa no log com o prefixo, sem o segredo (RF07)', async () => {
    const { criar, autenticar, kit } = preparar();
    const criada = await criar(['PEDIDOS_LER'], ['203.0.113.0/24']);
    expect(await codigoDe(autenticar(`Bearer ${criada.chave}`, [], '198.51.100.7'))).toBe(
      'API_IP_NAO_PERMITIDO',
    );
    const log = kit.linhas.join('\n');
    expect(log).toContain('wsms_000000000001');
    expect(log).not.toContain(criada.chave);
    expect(kit.contador.falhas.size).toBe(0);
    expect(await codigoDe(autenticar(`Bearer ${criada.chave}`, [], '203.0.113.50'))).toBe(
      'SEM_ERRO',
    );
  });

  it('escopo faltando dá 403 com os escopos exigidos (RF08)', async () => {
    const { criar, autenticar } = preparar();
    const criada = await criar(['PEDIDOS_LER']);
    expect(await codigoDe(autenticar(`Bearer ${criada.chave}`, ['NUMEROS_COMPRAR']))).toBe(
      'API_ESCOPO_INSUFICIENTE',
    );
  });

  it('criador sem perfil Admin ativo dá 401 e organização bloqueada dá 403 (RF09)', async () => {
    const { criar, autenticar, kit } = preparar();
    const criada = await criar();
    kit.acesso.bloqueadas.add('o1');
    expect(await codigoDe(autenticar(`Bearer ${criada.chave}`))).toBe('ORGANIZACAO_BLOQUEADA');
    kit.acesso.bloqueadas.clear();
    kit.acesso.admins.clear();
    expect(await codigoDe(autenticar(`Bearer ${criada.chave}`))).toBe('API_CHAVE_INVALIDA');
  });

  it('IP acima do limite de falhas recebe 429 antes de consultar a chave (RF10)', async () => {
    const { criar, autenticar, kit } = preparar();
    const criada = await criar();
    kit.contador.falhas.set('203.0.113.9', 30);
    expect(await codigoDe(autenticar(`Bearer ${criada.chave}`))).toBe(
      'LIMITE_REQUISICOES_EXCEDIDO',
    );
    expect(kit.contador.falhas.get('203.0.113.9')).toBe(30);
  });

  it('registra o último uso no máximo uma vez por minuto (RF11)', async () => {
    const { criar, autenticar, kit } = preparar();
    const criada = await criar();
    await autenticar(`Bearer ${criada.chave}`);
    kit.relogio.avancar(30);
    await autenticar(`Bearer ${criada.chave}`);
    expect(kit.chaves.usos).toHaveLength(1);
    kit.relogio.avancar(30);
    await autenticar(`Bearer ${criada.chave}`, [], '203.0.113.77');
    expect(kit.chaves.usos).toHaveLength(2);
    const [visao] = await kit.casos.listarChaves.executar({ organizacaoId: 'o1' });
    expect(visao?.ultimoUsoIp).toBe('203.0.113.77');
  });

  it('erro que não é de autenticação passa sem contar falha', async () => {
    const { criar, autenticar, kit } = preparar();
    const criada = await criar();
    kit.chaves.buscarPorPrefixo = () => Promise.reject(new Error('banco fora'));
    await expect(autenticar(`Bearer ${criada.chave}`)).rejects.toThrow('banco fora');
    expect(kit.contador.falhas.size).toBe(0);
  });
});

describe('casos de uso públicos', () => {
  it('repassam para a 006 e a 004 com o autor da chave', async () => {
    const { kit } = preparar();
    const autor = { organizacaoId: 'o1', usuarioId: 'u1', chaveApiId: 'c1' };
    expect((await kit.casos.criarPedido.executar({ autor, nivel: 'GOLD' })).id).toBe('p-novo');
    expect((await kit.casos.obterPedido.executar({ organizacaoId: 'o1', pedidoId: 'p1' })).id).toBe(
      'p1',
    );
    await kit.casos.listarPedidos.executar({
      organizacaoId: 'o1',
      filtro: { pagina: 1, tamanho: 20 },
    });
    await kit.casos.novoSms.executar({ organizacaoId: 'o1', pedidoId: 'p1' });
    await kit.casos.cancelarPedido.executar({ autor, pedidoId: 'p1' });
    expect(kit.pedidos.chamadas.map((chamada) => chamada.operacao)).toEqual([
      'criar',
      'obter',
      'listar',
      'solicitarNovoSms',
      'cancelar',
    ]);
    expect(kit.pedidos.chamadas[0]?.argumentos).toEqual([autor, 'GOLD']);
    expect(await kit.casos.saldo.executar({ organizacaoId: 'o1' })).toEqual({
      saldoDisponivelCentavos: 5000,
      saldoReservadoCentavos: 1300,
    });
    expect(await kit.casos.precos.executar()).toEqual({
      itens: [{ nivel: 'BRONZE', precoCentavos: 900, disponivel: true }],
    });
  });
});
