import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ErroDominio, ErroValidacao } from '../../../../compartilhado/dominio/erro-dominio';
import type { PropsPedido } from '../../dominio/pedido.entidade';
import {
  criarPedido,
  type KitPedidos,
  montarPedidos,
  ORGANIZACAO_ID,
  OUTRA_ORGANIZACAO_ID,
  SUPER_ADMIN_ID,
  USUARIO_ID,
} from '../../../../../test/falsos/pedidos';
import { AGORA } from '../../../../../test/falsos/provedores.falsos';

function em(segundos: number): Date {
  return new Date(AGORA.getTime() + segundos * 1000);
}

/** Grava um pedido com as props de um existente mais as mudanças (casos de borda). */
function gravarVariante(kit: KitPedidos, base: string, mudancas: Partial<PropsPedido>): string {
  const id = `${base.slice(0, -4)}ffff`;
  kit.pedidos.linhas.set(id, { ...kit.pedidos.props(base), ...mudancas, id });
  return id;
}

let kit: KitPedidos;

beforeEach(() => {
  kit = montarPedidos();
});

describe('CriarPedidoCasoDeUso', () => {
  it('reserva, grava, compra o número e agenda o fim da tentativa e a expiração', async () => {
    const detalhe = await criarPedido(kit);
    const id = detalhe.dados.id;

    expect(detalhe.dados).toMatchObject({
      status: 'AGUARDANDO_CODIGO',
      tentativaAtualOrdem: 1,
      tentativasMaximas: 2,
      tentativaPrazoEm: em(600),
      janelaExpiraEm: em(1200),
      cancelavelApos: em(120),
    });
    expect(detalhe.criadoPor).toEqual({ usuarioId: USUARIO_ID, nome: 'Maria Souza' });
    expect(detalhe.origem).toBe('APP');
    expect(detalhe.podeCancelar).toBe(false);
    expect(detalhe.linhaDoTempo.map((etapa) => etapa.tipo)).toEqual([
      'CRIADO',
      'NUMERO_OBTIDO',
      'AGUARDANDO_CODIGO',
    ]);
    expect(kit.carteira.movimentos).toEqual([
      {
        tipo: 'RESERVA',
        pedidoId: id,
        dados: expect.objectContaining({
          descricao: 'Pedido Silver: valor reservado',
          autor: { tipo: 'USUARIO', id: USUARIO_ID },
        }),
      },
    ]);
    expect(kit.numeros.solicitacoes).toEqual([
      expect.objectContaining({ ordemTentativa: 1, prazoOrcamentoEm: em(10), nivel: 'SILVER' }),
    ]);
    expect(kit.agendador.expiracoes).toEqual([{ pedidoId: id, em: em(1200) }]);
    expect(kit.agendador.fins).toEqual([{ pedidoId: id, ordem: 1, em: em(600), final: false }]);
    expect(kit.auditoria.entradas).toEqual([
      expect.objectContaining({
        acao: 'pedido.criado',
        atorTipo: 'USUARIO',
        ip: '10.0.0.1',
        rastreio: 'req-1',
        dados: { nivel: 'SILVER', precoCentavos: '1300', origem: 'APP', ativacaoWaba: false },
      }),
    ]);
    expect(kit.publicador.eventos.map((evento) => evento.nome)).toEqual(['pedido.numero_obtido']);
    expect(kit.tempoReal.tipos()).toEqual(['pedido.atualizado', 'pedido.atualizado']);
  });

  it('pela chave de API registra o autor CHAVE_API e a origem API', async () => {
    const detalhe = await kit.criar.executar({
      organizacaoId: ORGANIZACAO_ID,
      usuarioId: USUARIO_ID,
      chaveApiId: 'chave-1',
      nivel: 'BRONZE',
      aceiteVendaConcluida: true,
      ativacaoWaba: null,
    });
    expect(detalhe.origem).toBe('API');
    expect(detalhe.dados.tentativaPrazoEm).toEqual(em(1200));
    const auditoria = kit.auditoria.entradas[0];
    expect(auditoria).toMatchObject({ atorTipo: 'CHAVE_API', atorId: 'chave-1' });
    expect(auditoria).not.toHaveProperty('ip');
  });

  it('sem número no orçamento cancela e libera a reserva (201 CANCELADO)', async () => {
    kit.numeros.proximos = [null];
    const detalhe = await criarPedido(kit);
    expect(detalhe.dados).toMatchObject({
      status: 'CANCELADO',
      motivoCancelamento: 'SEM_NUMERO_DISPONIVEL',
    });
    expect(kit.carteira.tipos(detalhe.dados.id)).toEqual(['RESERVA', 'LIBERACAO']);
    expect(kit.agendador.fins).toEqual([]);
  });

  it('exige o aceite da venda concluída', async () => {
    await expect(
      kit.criar.executar({
        organizacaoId: ORGANIZACAO_ID,
        usuarioId: USUARIO_ID,
        chaveApiId: null,
        nivel: 'SILVER',
        aceiteVendaConcluida: false,
        ativacaoWaba: null,
      }),
    ).rejects.toBeInstanceOf(ErroValidacao);
  });

  it('recusa nível sem preço e nível sem candidato antes de reservar', async () => {
    kit.precos.definir('GOLD', null);
    await expect(criarPedido(kit, 'GOLD')).rejects.toThrow('PEDIDO_NIVEL_INDISPONIVEL');
    kit.precos.precos.delete('BRONZE');
    await expect(criarPedido(kit, 'BRONZE')).rejects.toThrow('PEDIDO_NIVEL_INDISPONIVEL');
    kit.numeros.disponivel.SILVER = false;
    await expect(criarPedido(kit)).rejects.toThrow('PEDIDO_SEM_NUMERO_DISPONIVEL');
    expect(kit.carteira.movimentos).toEqual([]);
  });

  it('respeita o limite de pedidos em andamento', async () => {
    kit = montarPedidos({ limiteEmAndamento: 1 });
    await criarPedido(kit);
    await expect(criarPedido(kit)).rejects.toThrow('PEDIDO_LIMITE_EM_ANDAMENTO');
    expect(kit.agendador.expiracoes).toHaveLength(1);
    expect(kit.numeros.solicitacoes).toHaveLength(1);
  });

  it('prepara a ativação na WABA; recusa da porta desfaz a criação', async () => {
    const ativacaoWaba = { wabaId: 'waba-1', nomeExibicao: 'Loja Exemplo' };
    const entrada = {
      organizacaoId: ORGANIZACAO_ID,
      usuarioId: USUARIO_ID,
      chaveApiId: null,
      nivel: 'SILVER' as const,
      aceiteVendaConcluida: true,
      ativacaoWaba,
    };
    const detalhe = await kit.criar.executar(entrada);
    expect(kit.ativacaoWaba.preparadas).toEqual([
      {
        organizacaoId: ORGANIZACAO_ID,
        pedidoId: detalhe.dados.id,
        usuarioId: USUARIO_ID,
        ...ativacaoWaba,
      },
    ]);
    expect(kit.publicador.eventos[0]).toMatchObject({ ativacaoWaba });

    kit.ativacaoWaba.erro = new Error('PEDIDO_ATIVACAO_WABA_INDISPONIVEL');
    await expect(kit.criar.executar(entrada)).rejects.toThrow('PEDIDO_ATIVACAO_WABA_INDISPONIVEL');
    expect(kit.numeros.solicitacoes).toHaveLength(1);
  });
});

describe('AplicarNumeroPedido', () => {
  it('pedido inexistente', async () => {
    await expect(kit.aplicarNumero.aplicar('nao-existe', 0, null)).rejects.toThrow(
      'PEDIDO_NAO_ENCONTRADO',
    );
  });

  it('pedido que mudou no meio: cancela o número que sobrou e não mexe no dinheiro', async () => {
    const { dados } = await criarPedido(kit);
    const numero = await kit.numeros.solicitar({
      pedidoId: dados.id,
      organizacaoId: ORGANIZACAO_ID,
      nivel: 'SILVER',
      ordemTentativa: 1,
      precoVendaCentavos: 1300n,
      prazoOrcamentoEm: em(10),
    });
    const final = await kit.aplicarNumero.aplicar(dados.id, 0, numero);
    expect(final.tentativaAtualId).toBe(dados.tentativaAtualId);
    expect(kit.numeros.cancelamentos).toEqual([
      { tentativaId: numero?.tentativaId, motivo: 'EXPIRACAO' },
    ]);
    await kit.aplicarNumero.aplicar(dados.id, 0, null);
    expect(kit.numeros.cancelamentos).toHaveLength(1);
    expect(kit.carteira.tipos(dados.id)).toEqual(['RESERVA']);
  });
});

describe('RegistrarCodigoPedidoCasoDeUso', () => {
  it('primeiro código captura e notifica quem criou pelo app', async () => {
    const { dados } = await criarPedido(kit);
    const tentativaId = dados.tentativaAtualId ?? '';
    kit.numeros.entregarCodigo(tentativaId, '482913', em(25));
    kit.relogio.avancarSegundos(30);

    expect(await kit.registrarCodigo.executar({ pedidoId: dados.id, tentativaId })).toBe(
      'PRIMEIRO',
    );
    expect(kit.pedidos.props(dados.id)).toMatchObject({
      status: 'CODIGO_RECEBIDO',
      codigoRecebido: '482913',
      codigoRecebidoEm: em(25),
    });
    expect(kit.carteira.tipos(dados.id)).toEqual(['RESERVA', 'CAPTURA']);
    expect(kit.notificador.notificacoes).toEqual([
      {
        organizacaoId: ORGANIZACAO_ID,
        usuarioId: USUARIO_ID,
        pedidoId: dados.id,
        tipo: 'pedido.codigo_recebido',
        titulo: 'Código recebido',
        mensagem: 'O código do número +55 11 98842-7301 chegou.',
      },
    ]);
    expect(JSON.stringify(kit.eventos.eventos)).not.toContain('482913');
  });

  it('novo código não cobra de novo; código repetido e pedido encerrado são ignorados', async () => {
    const { dados } = await criarPedido(kit, 'SILVER', 'chave-1');
    const tentativaId = dados.tentativaAtualId ?? '';
    kit.numeros.entregarCodigo(tentativaId, '111111');
    kit.numeros.mudar(tentativaId, { codigoRecebidoEm: null });
    kit.relogio.avancarSegundos(10);
    expect(await kit.registrarCodigo.executar({ pedidoId: dados.id, tentativaId })).toBe(
      'PRIMEIRO',
    );
    expect(kit.pedidos.props(dados.id).codigoRecebidoEm).toEqual(em(10));
    expect(kit.notificador.notificacoes).toEqual([]);

    expect(await kit.registrarCodigo.executar({ pedidoId: dados.id, tentativaId })).toBe(
      'IGNORADO',
    );
    kit.numeros.entregarCodigo(tentativaId, '222222');
    expect(await kit.registrarCodigo.executar({ pedidoId: dados.id, tentativaId })).toBe('NOVO');
    expect(kit.carteira.tipos(dados.id)).toEqual(['RESERVA', 'CAPTURA']);

    kit.relogio.avancarSegundos(1200);
    await kit.expirar.executar({ pedidoId: dados.id });
    kit.numeros.entregarCodigo(tentativaId, '333333');
    expect(await kit.registrarCodigo.executar({ pedidoId: dados.id, tentativaId })).toBe(
      'IGNORADO',
    );
  });

  it('sem código na tentativa ou sem pedido', async () => {
    const { dados } = await criarPedido(kit);
    const tentativaId = dados.tentativaAtualId ?? '';
    expect(await kit.registrarCodigo.executar({ pedidoId: dados.id, tentativaId })).toBe(
      'SEM_CODIGO',
    );
    kit.numeros.entregarCodigo(tentativaId, '1');
    expect(await kit.registrarCodigo.executar({ pedidoId: 'outro', tentativaId })).toBe(
      'SEM_PEDIDO',
    );
  });
});

describe('ExpirarPedidoCasoDeUso', () => {
  it('janela acabou sem código: cancela no fornecedor, libera e notifica', async () => {
    const { dados } = await criarPedido(kit);
    kit.relogio.avancarSegundos(1200);
    expect(await kit.expirar.executar({ pedidoId: dados.id })).toBe('EXPIRADO');
    expect(kit.numeros.cancelamentos).toEqual([
      { tentativaId: dados.tentativaAtualId, motivo: 'EXPIRACAO' },
    ]);
    expect(kit.carteira.tipos(dados.id)).toEqual(['RESERVA', 'LIBERACAO']);
    expect(kit.notificador.notificacoes).toEqual([
      expect.objectContaining({
        tipo: 'pedido.expirado',
        mensagem:
          'O pedido Silver do número +55 11 98842-7301 terminou sem código. R$ 13,00 voltaram para o seu saldo.',
      }),
    ]);
    expect(kit.eventos.tipos(dados.id).at(-1)).toBe('EXPIRADO');
    expect(await kit.expirar.executar({ pedidoId: dados.id })).toBe('IGNORADO');
  });

  it('pedido da API não gera notificação', async () => {
    const { dados } = await criarPedido(kit, 'SILVER', 'chave-1');
    kit.relogio.avancarSegundos(1200);
    expect(await kit.expirar.executar({ pedidoId: dados.id })).toBe('EXPIRADO');
    expect(kit.notificador.notificacoes).toEqual([]);
  });

  it('com código: conclui só depois da janela e avisa o fornecedor', async () => {
    const { dados } = await criarPedido(kit);
    const tentativaId = dados.tentativaAtualId ?? '';
    kit.numeros.entregarCodigo(tentativaId, '1');
    await kit.registrarCodigo.executar({ pedidoId: dados.id, tentativaId });
    expect(await kit.expirar.executar({ pedidoId: dados.id })).toBe('IGNORADO');
    kit.relogio.avancarSegundos(1200);
    expect(await kit.expirar.executar({ pedidoId: dados.id })).toBe('CONCLUIDO');
    expect(kit.numeros.conclusoes).toEqual([tentativaId]);
    expect(kit.pedidos.props(dados.id).status).toBe('CONCLUIDO');
  });

  it('código chegou na hora de cancelar: captura e conclui se a janela fechou', async () => {
    const { dados } = await criarPedido(kit);
    const tentativaId = dados.tentativaAtualId ?? '';
    kit.numeros.entregarCodigo(tentativaId, '1');
    expect(await kit.expirar.executar({ pedidoId: dados.id })).toBe('CODIGO_RECEBIDO');

    const outro = (await criarPedido(kit)).dados;
    kit.numeros.entregarCodigo(outro.tentativaAtualId ?? '', '2');
    kit.relogio.avancarSegundos(1200);
    expect(await kit.expirar.executar({ pedidoId: outro.id })).toBe('CONCLUIDO');
    expect(kit.carteira.tipos(outro.id)).toEqual(['RESERVA', 'CAPTURA']);
  });

  it('ignora pedido inexistente, cancelado ou que mudou durante o cancelamento', async () => {
    expect(await kit.expirar.executar({ pedidoId: 'nao-existe' })).toBe('IGNORADO');
    kit.numeros.proximos = [null];
    const cancelado = (await criarPedido(kit)).dados;
    expect(await kit.expirar.executar({ pedidoId: cancelado.id })).toBe('IGNORADO');

    const trocado = (await criarPedido(kit)).dados;
    const cancelar = kit.numeros.cancelar.bind(kit.numeros);
    jest.spyOn(kit.numeros, 'cancelar').mockImplementationOnce(async (id, motivo) => {
      kit.pedidos.props(trocado.id).tentativaAtualId = 'outra';
      return cancelar(id, motivo);
    });
    expect(await kit.expirar.executar({ pedidoId: trocado.id })).toBe('IGNORADO');

    const encerrado = (await criarPedido(kit)).dados;
    jest.spyOn(kit.numeros, 'cancelar').mockImplementationOnce(async (id, motivo) => {
      kit.pedidos.props(encerrado.id).status = 'CANCELADO';
      return cancelar(id, motivo);
    });
    expect(await kit.expirar.executar({ pedidoId: encerrado.id })).toBe('IGNORADO');
  });

  it('conclusão que perdeu a corrida não avisa o fornecedor', async () => {
    const { dados } = await criarPedido(kit);
    kit.numeros.entregarCodigo(dados.tentativaAtualId ?? '', '1');
    await kit.registrarCodigo.executar({
      pedidoId: dados.id,
      tentativaId: dados.tentativaAtualId ?? '',
    });
    kit.relogio.avancarSegundos(1200);
    jest.spyOn(kit.pedidos, 'bloquearPorId').mockResolvedValueOnce(null);
    expect(await kit.expirar.executar({ pedidoId: dados.id })).toBe('IGNORADO');
    expect(kit.numeros.conclusoes).toEqual([]);
  });
});

describe('EncerrarTentativaPedidoCasoDeUso', () => {
  it('ignora pedido inexistente, encerrado, de outra ordem ou outra tentativa', async () => {
    expect(await kit.encerrar.executar({ pedidoId: 'x', origem: 'JOB', ordem: 1 })).toBe(
      'IGNORADO',
    );
    const { dados } = await criarPedido(kit);
    kit.relogio.avancarSegundos(600);
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'JOB', ordem: 2 })).toBe(
      'IGNORADO',
    );
    expect(
      await kit.encerrar.executar({ pedidoId: dados.id, origem: 'PROVEDOR', tentativaId: 'outra' }),
    ).toBe('IGNORADO');
    kit.numeros.proximos = [null];
    const cancelado = (await criarPedido(kit)).dados;
    expect(await kit.encerrar.executar({ pedidoId: cancelado.id, origem: 'VARREDURA' })).toBe(
      'IGNORADO',
    );
  });

  it('ignora pedido que já recebeu o código', async () => {
    const { dados } = await criarPedido(kit);
    const tentativaId = dados.tentativaAtualId ?? '';
    kit.numeros.entregarCodigo(tentativaId, '1');
    await kit.registrarCodigo.executar({ pedidoId: dados.id, tentativaId });
    expect(
      await kit.encerrar.executar({ pedidoId: dados.id, origem: 'PROVEDOR', tentativaId }),
    ).toBe('IGNORADO');
  });

  it('job antes do prazo (prazo já estendido) é ignorado', async () => {
    const { dados } = await criarPedido(kit);
    kit.relogio.avancarSegundos(300);
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'JOB', ordem: 1 })).toBe(
      'IGNORADO',
    );
  });

  it('com código na tentativa aplica o código', async () => {
    const { dados } = await criarPedido(kit);
    kit.numeros.entregarCodigo(dados.tentativaAtualId ?? '', '9');
    kit.relogio.avancarSegundos(600);
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'JOB', ordem: 1 })).toBe(
      'CODIGO_RECEBIDO',
    );
    expect(kit.pedidos.props(dados.id).status).toBe('CODIGO_RECEBIDO');
  });

  it('Silver no fim da tentativa 1 troca de fornecedor', async () => {
    const { dados } = await criarPedido(kit);
    kit.relogio.avancarSegundos(600);
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'JOB', ordem: 1 })).toBe(
      'TROCADA',
    );
    expect(kit.numeros.cancelamentos).toEqual([
      { tentativaId: dados.tentativaAtualId, motivo: 'TROCA' },
    ]);
    expect(kit.numeros.consultasDisponibilidade.at(-1)).toEqual({
      precos: { SILVER: 1300n },
      pedidoId: dados.id,
    });
    expect(kit.numeros.solicitacoes.at(-1)).toMatchObject({
      ordemTentativa: 2,
      prazoOrcamentoEm: em(610),
    });
    expect(kit.pedidos.props(dados.id)).toMatchObject({
      tentativaAtualOrdem: 2,
      tentativaPrazoEm: em(1200),
      numeroTelefone: '+5511988427302',
    });
    expect(kit.eventos.tipos(dados.id).at(-1)).toBe('NOVO_NUMERO');
    expect(kit.agendador.fins.at(-1)).toEqual({
      pedidoId: dados.id,
      ordem: 2,
      em: em(1200),
      final: false,
    });
  });

  it('código chega na troca: aplica o código', async () => {
    const { dados } = await criarPedido(kit);
    kit.relogio.avancarSegundos(600);
    kit.numeros.resultadoCancelamento = 'CODIGO_JA_RECEBIDO';
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'JOB', ordem: 1 })).toBe(
      'CODIGO_RECEBIDO',
    );
    expect(kit.numeros.solicitacoes).toHaveLength(1);
  });

  it('troca sem número cancela o pedido e libera', async () => {
    const { dados } = await criarPedido(kit);
    kit.relogio.avancarSegundos(600);
    kit.numeros.proximos = [null];
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'JOB', ordem: 1 })).toBe(
      'CANCELADO',
    );
    expect(kit.carteira.tipos(dados.id)).toEqual(['RESERVA', 'LIBERACAO']);
  });

  it('sem troca possível estende a tentativa até a janela (job final)', async () => {
    const { dados } = await criarPedido(kit);
    kit.relogio.avancarSegundos(600);
    kit.numeros.disponivel.SILVER = false;
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'JOB', ordem: 1 })).toBe(
      'ESTENDIDA',
    );
    expect(kit.pedidos.props(dados.id).tentativaPrazoEm).toEqual(em(1200));
    expect(kit.agendador.fins.at(-1)).toEqual({
      pedidoId: dados.id,
      ordem: 1,
      em: em(1200),
      final: true,
    });

    // Varredura com o prazo já estendido: nada a gravar, reagenda o job final.
    kit.relogio.avancarSegundos(500);
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'VARREDURA' })).toBe(
      'ESTENDIDA',
    );
    expect(kit.agendador.fins).toHaveLength(3);
  });

  it('menos de 120 s de janela não troca; estende', async () => {
    const { dados } = await criarPedido(kit);
    kit.relogio.avancarSegundos(1100);
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'PROVEDOR' })).toBe(
      'ESTENDIDA',
    );
    expect(kit.numeros.consultasDisponibilidade).toHaveLength(1);
  });

  it('extensão que perdeu a corrida não grava nem agenda', async () => {
    const { dados } = await criarPedido(kit);
    kit.relogio.avancarSegundos(600);
    kit.numeros.disponivel.SILVER = false;
    const buscar = kit.pedidos.buscarPorId.bind(kit.pedidos);
    jest.spyOn(kit.pedidos, 'bloquearPorId').mockResolvedValueOnce(null);
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'JOB', ordem: 1 })).toBe(
      'ESTENDIDA',
    );
    expect(kit.agendador.fins).toHaveLength(1);
    expect((await buscar(dados.id))?.tentativaPrazoEm).toEqual(em(600));
  });

  it('Bronze no fim da janela expira', async () => {
    const { dados } = await criarPedido(kit, 'BRONZE');
    kit.relogio.avancarSegundos(1200);
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'JOB', ordem: 1 })).toBe(
      'EXPIRADO',
    );
  });

  it('tentativa encerrada pelo fornecedor ou sem prazo do fornecedor expira o pedido', async () => {
    const bronze = (await criarPedido(kit, 'BRONZE')).dados;
    kit.numeros.mudar(bronze.tentativaAtualId ?? '', { status: 'CANCELADA' });
    expect(await kit.encerrar.executar({ pedidoId: bronze.id, origem: 'PROVEDOR' })).toBe(
      'EXPIRADO',
    );
    const semPrazo = (await criarPedido(kit, 'BRONZE')).dados;
    kit.numeros.mudar(semPrazo.tentativaAtualId ?? '', { prazoMaximoProvedorEm: null });
    expect(await kit.encerrar.executar({ pedidoId: semPrazo.id, origem: 'PROVEDOR' })).toBe(
      'EXPIRADO',
    );
  });

  it('traduz o resultado da expiração', async () => {
    const { dados } = await criarPedido(kit, 'BRONZE');
    kit.relogio.avancarSegundos(1200);
    jest.spyOn(kit.expirar, 'executar').mockResolvedValueOnce('CONCLUIDO');
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'VARREDURA' })).toBe(
      'CODIGO_RECEBIDO',
    );
    jest.spyOn(kit.expirar, 'executar').mockResolvedValueOnce('CODIGO_RECEBIDO');
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'VARREDURA' })).toBe(
      'CODIGO_RECEBIDO',
    );
    jest.spyOn(kit.expirar, 'executar').mockResolvedValueOnce('IGNORADO');
    expect(await kit.encerrar.executar({ pedidoId: dados.id, origem: 'VARREDURA' })).toBe(
      'IGNORADO',
    );
  });
});

describe('CancelarPedidoCasoDeUso', () => {
  const cancelar = (pedidoId: string, organizacaoId = ORGANIZACAO_ID) =>
    kit.cancelar.executar({
      organizacaoId,
      pedidoId,
      usuarioId: USUARIO_ID,
      chaveApiId: null,
      ip: '10.0.0.1',
      rastreio: 'req-2',
    });

  it('depois do tempo mínimo cancela no fornecedor, libera e audita', async () => {
    const { dados } = await criarPedido(kit);
    kit.relogio.avancarSegundos(120);
    const detalhe = await cancelar(dados.id);
    expect(detalhe.dados).toMatchObject({ status: 'CANCELADO', motivoCancelamento: 'CLIENTE' });
    expect(kit.numeros.cancelamentos).toEqual([
      { tentativaId: dados.tentativaAtualId, motivo: 'CLIENTE' },
    ]);
    expect(kit.carteira.movimentos.at(-1)).toMatchObject({
      tipo: 'LIBERACAO',
      dados: { descricao: 'Pedido Silver cancelado: valor liberado' },
    });
    expect(kit.auditoria.entradas.at(-1)).toMatchObject({
      acao: 'pedido.cancelado',
      atorTipo: 'USUARIO',
      ip: '10.0.0.1',
      dados: { cancelamentoNoFornecedor: 'CANCELADA' },
    });
  });

  it('pela chave de API, sem ip', async () => {
    const { dados } = await criarPedido(kit, 'SILVER', 'chave-1');
    kit.relogio.avancarSegundos(120);
    await kit.cancelar.executar({
      organizacaoId: ORGANIZACAO_ID,
      pedidoId: dados.id,
      usuarioId: USUARIO_ID,
      chaveApiId: 'chave-1',
    });
    const auditoria = kit.auditoria.entradas.at(-1);
    expect(auditoria).toMatchObject({ atorTipo: 'CHAVE_API', atorId: 'chave-1' });
    expect(auditoria).not.toHaveProperty('ip');
  });

  it('recusa antes do tempo, de outra organização e sem tentativa', async () => {
    const { dados } = await criarPedido(kit);
    await expect(cancelar(dados.id)).rejects.toThrow('PEDIDO_CANCELAMENTO_ANTES_DO_TEMPO');
    await expect(cancelar(dados.id, OUTRA_ORGANIZACAO_ID)).rejects.toThrow('PEDIDO_NAO_ENCONTRADO');
    const semTentativa = gravarVariante(kit, dados.id, {
      tentativaAtualId: null,
      cancelavelApos: null,
    });
    await expect(cancelar(semTentativa)).rejects.toThrow('PEDIDO_CANCELAMENTO_NAO_PERMITIDO');
  });

  it('código já recebido no fornecedor: aplica o código e recusa', async () => {
    const { dados } = await criarPedido(kit);
    kit.relogio.avancarSegundos(120);
    kit.numeros.entregarCodigo(dados.tentativaAtualId ?? '', '7');
    await expect(cancelar(dados.id)).rejects.toThrow('PEDIDO_CODIGO_JA_RECEBIDO');
    expect(kit.pedidos.props(dados.id).status).toBe('CODIGO_RECEBIDO');
    expect(kit.carteira.tipos(dados.id)).toEqual(['RESERVA', 'CAPTURA']);
  });

  it('pedido que mudou durante o cancelamento no fornecedor', async () => {
    const { dados } = await criarPedido(kit);
    kit.relogio.avancarSegundos(120);
    const original = kit.numeros.cancelar.bind(kit.numeros);
    const mudarDuranteCancelamento = (mudancas: Partial<PropsPedido>) =>
      jest.spyOn(kit.numeros, 'cancelar').mockImplementationOnce(async (id, motivo) => {
        Object.assign(kit.pedidos.props(dados.id), mudancas);
        return original(id, motivo);
      });

    mudarDuranteCancelamento({ status: 'CODIGO_RECEBIDO' });
    await expect(cancelar(dados.id)).rejects.toThrow('PEDIDO_CODIGO_JA_RECEBIDO');

    Object.assign(kit.pedidos.props(dados.id), { status: 'AGUARDANDO_CODIGO' });
    mudarDuranteCancelamento({ tentativaAtualId: 'outra' });
    await expect(cancelar(dados.id)).rejects.toThrow('PEDIDO_CANCELAMENTO_NAO_PERMITIDO');

    Object.assign(kit.pedidos.props(dados.id), { tentativaAtualId: dados.tentativaAtualId });
    jest.spyOn(kit.pedidos, 'bloquearPorId').mockResolvedValueOnce(null);
    await expect(cancelar(dados.id)).rejects.toThrow('PEDIDO_NAO_ENCONTRADO');
  });
});

describe('SolicitarNovoSmsCasoDeUso', () => {
  async function comCodigo() {
    const { dados } = await criarPedido(kit);
    const tentativaId = dados.tentativaAtualId ?? '';
    kit.numeros.entregarCodigo(tentativaId, '1');
    await kit.registrarCodigo.executar({ pedidoId: dados.id, tentativaId });
    return dados;
  }

  it('pede ao fornecedor e registra na linha do tempo, sem cobrança', async () => {
    const dados = await comCodigo();
    kit.relogio.avancarSegundos(60);
    const detalhe = await kit.novoSms.executar({
      organizacaoId: ORGANIZACAO_ID,
      pedidoId: dados.id,
    });
    expect(kit.numeros.novosSms).toEqual([dados.tentativaAtualId]);
    expect(detalhe.podeSolicitarNovoSms).toBe(false);
    expect(detalhe.linhaDoTempo.at(-1)?.tipo).toBe('NOVO_SMS_SOLICITADO');
    expect(kit.carteira.tipos(dados.id)).toEqual(['RESERVA', 'CAPTURA']);
    await expect(
      kit.novoSms.executar({ organizacaoId: ORGANIZACAO_ID, pedidoId: dados.id }),
    ).rejects.toThrow('PEDIDO_NOVO_SMS_INDISPONIVEL');
  });

  it('recusa sem código, sem tentativa e repassa a recusa do fornecedor', async () => {
    const { dados } = await criarPedido(kit);
    await expect(
      kit.novoSms.executar({ organizacaoId: ORGANIZACAO_ID, pedidoId: dados.id }),
    ).rejects.toThrow('PEDIDO_NOVO_SMS_INDISPONIVEL');

    const comCodigoDados = await comCodigo();
    const semTentativa = gravarVariante(kit, comCodigoDados.id, { tentativaAtualId: null });
    await expect(
      kit.novoSms.executar({ organizacaoId: ORGANIZACAO_ID, pedidoId: semTentativa }),
    ).rejects.toThrow(expect.objectContaining({ contexto: { motivo: 'SEM_TENTATIVA' } }));

    kit.numeros.erroNovoSms = new Error('PEDIDO_NOVO_SMS_INDISPONIVEL');
    await expect(
      kit.novoSms.executar({ organizacaoId: ORGANIZACAO_ID, pedidoId: comCodigoDados.id }),
    ).rejects.toThrow('PEDIDO_NOVO_SMS_INDISPONIVEL');

    kit.numeros.erroNovoSms = null;
    jest.spyOn(kit.pedidos, 'bloquearPorId').mockResolvedValueOnce(null);
    await expect(
      kit.novoSms.executar({ organizacaoId: ORGANIZACAO_ID, pedidoId: comCodigoDados.id }),
    ).rejects.toThrow('PEDIDO_NAO_ENCONTRADO');
  });
});

describe('consultas', () => {
  it('detalhe com linha do tempo em ordem e nome de quem criou', async () => {
    const { dados } = await criarPedido(kit);
    const detalhe = await kit.obter.executar({ organizacaoId: ORGANIZACAO_ID, pedidoId: dados.id });
    expect(detalhe.linhaDoTempo.map((etapa) => etapa.descricao)).toEqual([
      'Pedido criado',
      'Número obtido: +55 11 98842-7301',
      'Aguardando o código',
    ]);
    kit.usuarios.nomesPorId.clear();
    expect(
      (await kit.obter.executar({ organizacaoId: ORGANIZACAO_ID, pedidoId: dados.id })).criadoPor
        .nome,
    ).toBe('');
    await expect(
      kit.obter.executar({ organizacaoId: OUTRA_ORGANIZACAO_ID, pedidoId: dados.id }),
    ).rejects.toThrow('PEDIDO_NAO_ENCONTRADO');
  });

  it('listagem com filtros e período de São Paulo', async () => {
    await criarPedido(kit);
    await criarPedido(kit, 'GOLD');
    const pagina = await kit.listar.executar({
      organizacaoId: ORGANIZACAO_ID,
      pagina: 1,
      tamanho: 1,
      status: ['AGUARDANDO_CODIGO'],
      nivel: 'GOLD',
      usuarioId: USUARIO_ID,
      de: '2026-12-01',
      ate: '2026-12-03',
    });
    expect(pagina).toMatchObject({ total: 2, pagina: 1, tamanho: 1 });
    expect(pagina.itens[0]?.criadoPor.nome).toBe('Maria Souza');
    expect(kit.pedidos.ultimoFiltro).toEqual({
      organizacaoId: ORGANIZACAO_ID,
      pagina: 1,
      tamanho: 1,
      status: ['AGUARDANDO_CODIGO'],
      nivel: 'GOLD',
      usuarioId: USUARIO_ID,
      inicio: new Date('2026-12-01T03:00:00.000Z'),
      fim: new Date('2026-12-04T03:00:00.000Z'),
    });
    await kit.listar.executar({
      organizacaoId: ORGANIZACAO_ID,
      pagina: 1,
      tamanho: 20,
      status: [],
    });
    expect(kit.pedidos.ultimoFiltro).toEqual({
      organizacaoId: ORGANIZACAO_ID,
      pagina: 1,
      tamanho: 20,
    });
  });

  it('listagem da plataforma com e sem organização', async () => {
    await criarPedido(kit);
    expect((await kit.listarPlataforma.executar({ pagina: 1, tamanho: 20 })).total).toBe(1);
    expect(kit.pedidos.ultimoFiltro?.organizacaoId).toBeNull();
    await kit.listarPlataforma.executar({
      pagina: 1,
      tamanho: 20,
      organizacaoId: OUTRA_ORGANIZACAO_ID,
    });
    expect(kit.pedidos.ultimoFiltro?.organizacaoId).toBe(OUTRA_ORGANIZACAO_ID);
  });

  it('consulta interna para a 007 e a 009', async () => {
    const { dados } = await criarPedido(kit);
    expect(await kit.interno.executar({ pedidoId: dados.id })).toEqual({
      id: dados.id,
      organizacaoId: ORGANIZACAO_ID,
      usuarioId: USUARIO_ID,
      chaveApiId: null,
      nivel: 'SILVER',
      status: 'AGUARDANDO_CODIGO',
      precoCentavos: 1300n,
      numeroTelefone: '+5511988427301',
      codigoRecebido: null,
      codigoRecebidoEm: null,
      janelaExpiraEm: em(1200),
      tentativaAtual: 1,
      ativacaoWaba: null,
      criadoEm: AGORA,
      atualizadoEm: AGORA,
    });
    await expect(kit.interno.executar({ pedidoId: 'x' })).rejects.toThrow('PEDIDO_NAO_ENCONTRADO');
  });
});

describe('EstornarPedidoCasoDeUso', () => {
  async function capturado() {
    const { dados } = await criarPedido(kit);
    const tentativaId = dados.tentativaAtualId ?? '';
    kit.numeros.entregarCodigo(tentativaId, '1');
    await kit.registrarCodigo.executar({ pedidoId: dados.id, tentativaId });
    return dados.id;
  }

  it('estorna o valor inteiro por padrão e audita', async () => {
    const id = await capturado();
    const detalhe = await kit.estornar.executar({
      pedidoId: id,
      motivo: 'Número bloqueado',
      autorUsuarioId: SUPER_ADMIN_ID,
      ip: '10.0.0.9',
      rastreio: 'req-9',
    });
    expect(detalhe.dados).toMatchObject({ status: 'CODIGO_RECEBIDO' });
    expect(detalhe.dados.estorno?.centavos).toBe(1300n);
    expect(kit.carteira.movimentos.at(-1)).toMatchObject({
      tipo: 'ESTORNO',
      dados: { motivo: 'Número bloqueado', autorUsuarioId: SUPER_ADMIN_ID, ip: '10.0.0.9' },
    });
    expect(kit.auditoria.entradas.at(-1)).toMatchObject({
      acao: 'pedido.estornado',
      dados: { motivo: 'Número bloqueado', valorCentavos: '1300' },
    });
    await expect(
      kit.estornar.executar({ pedidoId: id, motivo: 'de novo', autorUsuarioId: SUPER_ADMIN_ID }),
    ).rejects.toThrow('PEDIDO_ESTORNO_NAO_PERMITIDO');
  });

  it('estorno parcial sem ip e pedido inexistente', async () => {
    const id = await capturado();
    await kit.estornar.executar({
      pedidoId: id,
      motivo: 'parcial',
      valorCentavos: 500,
      autorUsuarioId: SUPER_ADMIN_ID,
    });
    expect(kit.auditoria.entradas.at(-1)).not.toHaveProperty('ip');
    expect(kit.carteira.movimentos.at(-1)?.dados).not.toHaveProperty('ip');
    await expect(
      kit.estornar.executar({ pedidoId: 'x', motivo: 'm', autorUsuarioId: SUPER_ADMIN_ID }),
    ).rejects.toThrow('PEDIDO_NAO_ENCONTRADO');
  });

  it('spec 010: estornos parciais somam até o capturado e conferem a organização', async () => {
    const id = await capturado();
    const primeiro = await kit.estornar.executar({
      pedidoId: id,
      organizacaoId: ORGANIZACAO_ID,
      motivo: 'parcial um',
      valorCentavos: 500,
      autorUsuarioId: SUPER_ADMIN_ID,
    });
    expect(primeiro.estornoCarteira.lancamentoId).toMatch(/^lancamento-/);
    expect(primeiro.estornoCarteira.saldoDisponivel.centavos).toBe(10_000n);
    expect(await kit.consultarEstorno.executar({ pedidoId: id })).toMatchObject({
      organizacaoId: ORGANIZACAO_ID,
      capturado: expect.objectContaining({ centavos: 1300n }),
      estornado: expect.objectContaining({ centavos: 500n }),
      estornavel: expect.objectContaining({ centavos: 800n }),
    });
    await expect(
      kit.estornar.executar({
        pedidoId: id,
        organizacaoId: ORGANIZACAO_ID,
        motivo: 'alto demais',
        valorCentavos: 900,
        autorUsuarioId: SUPER_ADMIN_ID,
      }),
    ).rejects.toThrow('PEDIDO_ESTORNO_ACIMA_DO_ESTORNAVEL');
    await expect(
      kit.estornar.executar({
        pedidoId: id,
        organizacaoId: OUTRA_ORGANIZACAO_ID,
        motivo: 'outra organizacao',
        autorUsuarioId: SUPER_ADMIN_ID,
      }),
    ).rejects.toThrow('PEDIDO_NAO_ENCONTRADO');
    const resto = await kit.estornar.executar({
      pedidoId: id,
      motivo: 'o restante',
      autorUsuarioId: SUPER_ADMIN_ID,
    });
    expect(resto.dados.estorno?.centavos).toBe(1300n);
    expect(await kit.consultarEstorno.executar({ pedidoId: 'nao-existe' })).toBeNull();
  });
});

describe('consultas da plataforma (spec 010)', () => {
  it('obtém pedido de qualquer organização, conta em andamento e resume por status', async () => {
    const { dados } = await criarPedido(kit);
    expect((await kit.obterPlataforma.executar({ pedidoId: dados.id })).dados.id).toBe(dados.id);
    await expect(kit.obterPlataforma.executar({ pedidoId: 'x' })).rejects.toThrow(
      'PEDIDO_NAO_ENCONTRADO',
    );
    expect(await kit.contarEmAndamento.executar({ organizacaoId: ORGANIZACAO_ID })).toBe(1);
    const resumo = await kit.resumirPeriodo.executar({ inicio: em(-60), fim: em(60) });
    expect(resumo.total).toBe(1);
    expect(resumo.porStatus).toMatchObject({ AGUARDANDO_CODIGO: 1, CONCLUIDO: 0 });
    expect((await kit.resumirPeriodo.executar({ inicio: em(60), fim: em(120) })).total).toBe(0);
  });

  it('lista o preço dos três níveis, com nulo para nível sem linha', async () => {
    kit.precos.precos.delete('BRONZE');
    const itens = await kit.listarPrecos.executar();
    expect(itens.map((item) => item.nivel)).toEqual(['BRONZE', 'SILVER', 'GOLD']);
    expect(itens[0]).toEqual({
      nivel: 'BRONZE',
      preco: null,
      atualizadoPorUsuarioId: null,
      atualizadoEm: null,
    });
    expect(itens[1]?.preco?.centavos).toBe(1300n);
  });
});

describe('preços', () => {
  it('consulta preço, disponibilidade, tentativas e janela de cada nível', async () => {
    kit.precos.definir('GOLD', null);
    kit.precos.precos.delete('BRONZE');
    kit.numeros.disponivel.SILVER = false;
    const precos = await kit.consultarPrecos.executar();
    expect(precos.itens).toEqual([
      {
        nivel: 'BRONZE',
        precoCentavos: null,
        disponivel: false,
        tentativasMaximas: 1,
        janelaMinutos: 20,
      },
      {
        nivel: 'SILVER',
        precoCentavos: 1300,
        disponivel: false,
        tentativasMaximas: 2,
        janelaMinutos: 20,
      },
      {
        nivel: 'GOLD',
        precoCentavos: null,
        disponivel: false,
        tentativasMaximas: 3,
        janelaMinutos: 20,
      },
    ]);
    expect(kit.numeros.consultasDisponibilidade).toEqual([{ precos: { SILVER: 1300n } }]);
    expect(precos.avisoVendaConcluida).toContain('o valor volta inteiro');
  });

  it('Super Admin define e remove o preço com auditoria', async () => {
    kit.precos.precos.delete('GOLD');
    const definido = await kit.definirPreco.executar({
      nivel: 'GOLD',
      precoCentavos: 2500,
      usuarioId: SUPER_ADMIN_ID,
      ip: '10.0.0.9',
      rastreio: 'req-3',
    });
    expect(definido).toMatchObject({ nivel: 'GOLD', atualizadoPorUsuarioId: SUPER_ADMIN_ID });
    expect(kit.auditoria.entradas.at(-1)).toMatchObject({
      acao: 'pedidos.preco_definido',
      ip: '10.0.0.9',
      dados: { nivel: 'GOLD', anteriorCentavos: null, novoCentavos: '2500' },
    });
    await kit.definirPreco.executar({
      nivel: 'GOLD',
      precoCentavos: null,
      usuarioId: SUPER_ADMIN_ID,
    });
    expect(kit.auditoria.entradas.at(-1)).toMatchObject({
      dados: { anteriorCentavos: '2500', novoCentavos: null },
    });
    expect(kit.auditoria.entradas.at(-1)).not.toHaveProperty('ip');
    await kit.definirPreco.executar({
      nivel: 'GOLD',
      precoCentavos: 100,
      usuarioId: SUPER_ADMIN_ID,
    });
    expect(kit.auditoria.entradas.at(-1)?.dados).toMatchObject({ anteriorCentavos: null });
    await expect(
      kit.definirPreco.executar({ nivel: 'GOLD', precoCentavos: 50, usuarioId: SUPER_ADMIN_ID }),
    ).rejects.toThrow('PEDIDO_PRECO_INVALIDO');
  });
});

describe('LimparCodigosPedidosCasoDeUso', () => {
  it('apaga o código recebido há mais de 30 dias', async () => {
    const { dados } = await criarPedido(kit);
    const tentativaId = dados.tentativaAtualId ?? '';
    kit.numeros.entregarCodigo(tentativaId, '1');
    await kit.registrarCodigo.executar({ pedidoId: dados.id, tentativaId });
    kit.relogio.avancarSegundos(29 * 86_400);
    expect(await kit.limpar.executar()).toEqual({ apagados: 0 });
    kit.relogio.avancarSegundos(2 * 86_400);
    expect(await kit.limpar.executar()).toEqual({ apagados: 1 });
    expect(kit.pedidos.apagados?.limite).toEqual(em(86_400));
  });
});

describe('VarrerPedidosCasoDeUso', () => {
  async function criadoParado(): Promise<string> {
    kit.numeros.erroSolicitar = new Error('queda');
    await expect(criarPedido(kit)).rejects.toThrow('queda');
    kit.numeros.erroSolicitar = null;
    const id = [...kit.pedidos.linhas.keys()].at(-1) ?? '';
    expect(kit.pedidos.props(id).status).toBe('CRIADO');
    return id;
  }

  it('pedido CRIADO parado recebe o número da tentativa da 005', async () => {
    const id = await criadoParado();
    await kit.numeros.solicitar({
      pedidoId: id,
      organizacaoId: ORGANIZACAO_ID,
      nivel: 'SILVER',
      ordemTentativa: 1,
      precoVendaCentavos: 1300n,
      prazoOrcamentoEm: em(10),
    });
    kit.relogio.avancarSegundos(31);
    expect(await kit.varrer.executar()).toEqual({
      criadosResolvidos: 1,
      codigosAplicados: 0,
      prazosVencidos: 0,
      janelasVencidas: 0,
      falhas: 0,
    });
    expect(kit.pedidos.props(id).status).toBe('AGUARDANDO_CODIGO');
  });

  it('pedido CRIADO parado com código já recebido aplica o código', async () => {
    const id = await criadoParado();
    const numero = await kit.numeros.solicitar({
      pedidoId: id,
      organizacaoId: ORGANIZACAO_ID,
      nivel: 'SILVER',
      ordemTentativa: 1,
      precoVendaCentavos: 1300n,
      prazoOrcamentoEm: em(10),
    });
    kit.numeros.entregarCodigo(numero?.tentativaId ?? '', '5');
    kit.numeros.mudar(numero?.tentativaId ?? '', {
      cancelavelApos: null,
      prazoMaximoProvedorEm: null,
    });
    kit.relogio.avancarSegundos(31);
    const resultado = await kit.varrer.executar();
    expect(resultado.criadosResolvidos).toBe(1);
    expect(kit.pedidos.props(id)).toMatchObject({
      status: 'CODIGO_RECEBIDO',
      cancelavelApos: AGORA,
    });
  });

  it('pedido CRIADO parado sem número é cancelado e liberado', async () => {
    const id = await criadoParado();
    const semTelefone = await criadoParado();
    await kit.numeros.solicitar({
      pedidoId: semTelefone,
      organizacaoId: ORGANIZACAO_ID,
      nivel: 'SILVER',
      ordemTentativa: 1,
      precoVendaCentavos: 1300n,
      prazoOrcamentoEm: em(10),
    });
    const tentativa = [...kit.numeros.tentativas.values()].at(-1);
    kit.numeros.mudar(tentativa?.id ?? '', { numeroTelefone: null });
    kit.relogio.avancarSegundos(31);
    expect((await kit.varrer.executar()).criadosResolvidos).toBe(2);
    expect(kit.pedidos.props(id).status).toBe('CANCELADO');
    expect(kit.pedidos.props(semTelefone).status).toBe('CANCELADO');
    expect(kit.carteira.tipos(id)).toEqual(['RESERVA', 'LIBERACAO']);
  });

  it('aplica código que não chegou pelo evento', async () => {
    const { dados } = await criarPedido(kit);
    await criarPedido(kit);
    gravarVariante(kit, dados.id, { tentativaAtualId: null });
    kit.numeros.entregarCodigo(dados.tentativaAtualId ?? '', '3');
    const resultado = await kit.varrer.executar();
    expect(resultado.codigosAplicados).toBe(1);
    expect(kit.pedidos.props(dados.id).status).toBe('CODIGO_RECEBIDO');
  });

  it('trata prazo de tentativa e janela vencidos sem job', async () => {
    const aguardando = (await criarPedido(kit)).dados;
    const comCodigo = (await criarPedido(kit, 'GOLD')).dados;
    const tentativaId = comCodigo.tentativaAtualId ?? '';
    kit.numeros.entregarCodigo(tentativaId, '4');
    await kit.registrarCodigo.executar({ pedidoId: comCodigo.id, tentativaId });
    kit.relogio.avancarSegundos(640);
    expect((await kit.varrer.executar()).prazosVencidos).toBe(1);
    expect(kit.pedidos.props(aguardando.id).tentativaAtualOrdem).toBe(2);

    kit.relogio.avancarSegundos(600);
    jest.spyOn(kit.encerrar, 'executar').mockResolvedValueOnce('IGNORADO');
    const resultado = await kit.varrer.executar();
    expect(resultado).toMatchObject({ prazosVencidos: 0, janelasVencidas: 1 });
    expect(kit.pedidos.props(comCodigo.id).status).toBe('CONCLUIDO');
  });

  it('falha num pedido não impede os outros', async () => {
    const id = await criadoParado();
    jest.spyOn(kit.numeros, 'listarTentativas').mockRejectedValueOnce(new Error('fora'));
    kit.relogio.avancarSegundos(31);
    expect(await kit.varrer.executar()).toMatchObject({ criadosResolvidos: 0, falhas: 1 });
    expect(kit.pedidos.props(id).status).toBe('CRIADO');
  });
});

describe('RegistrosPedido', () => {
  it('um só pedido.atualizado por pedido e transação', async () => {
    const { dados } = await criarPedido(kit);
    const antes = kit.tempoReal.publicados.length;
    const pedido = await kit.pedidos.buscarPorId(dados.id);
    if (pedido === null)
      throw new ErroDominio({ codigo: 'X', tipo: 'NAO_ENCONTRADO', mensagemUsuario: 'x' });
    await kit.transacao.emTransacao(async () => {
      await kit.registros.gravar(pedido);
      await kit.registros.gravar(pedido);
    });
    expect(kit.tempoReal.publicados.slice(antes)).toEqual([
      {
        organizacaoId: ORGANIZACAO_ID,
        evento: { tipo: 'pedido.atualizado', dados: { id: dados.id } },
      },
    ]);
  });
});
