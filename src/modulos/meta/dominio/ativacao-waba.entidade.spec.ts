import { describe, expect, it } from '@jest/globals';
import type { PedidoDaAtivacao, PropsAtivacaoWaba } from './ativacao-waba.entidade';
import { AtivacaoWaba, digitosDoCodigo } from './ativacao-waba.entidade';
import { NomeExibicao } from './nome-exibicao';
import { MENSAGENS_ATIVACAO } from './tradutor-erro-meta';

const AGORA = new Date('2026-12-07T12:00:00.000Z');
const PRAZO_MAXIMO_MS = 24 * 60 * 60 * 1000;
const NUMERO = '+5511988427310';

function emSegundos(segundos: number): Date {
  return new Date(AGORA.getTime() + segundos * 1000);
}

function novaAtivacao(): AtivacaoWaba {
  return AtivacaoWaba.criar({
    id: '0193a3f2-b000-7000-8000-000000000010',
    organizacaoId: '0193a3f2-b000-7000-8000-000000000001',
    pedidoId: '0193a3f2-b000-7000-8000-000000000004',
    wabaId: '0193a3f2-b000-7000-8000-000000000005',
    metaWabaId: '102290129340398',
    nomeExibicao: NomeExibicao.criar('  Loja do Gabriel  '),
    usuarioId: '0193a3f2-b000-7000-8000-000000000002',
    agora: AGORA,
  });
}

function comNumero(): AtivacaoWaba {
  const ativacao = novaAtivacao();
  ativacao.numeroAdicionado(NUMERO, 'meta-numero-1', emSegundos(10));
  return ativacao;
}

function comCodigoSolicitado(): AtivacaoWaba {
  const ativacao = comNumero();
  ativacao.codigoSolicitado(emSegundos(20));
  return ativacao;
}

function comCodigoRecebido(): AtivacaoWaba {
  const ativacao = comCodigoSolicitado();
  ativacao.codigoRecebido(emSegundos(30));
  return ativacao;
}

function comCodigoConfirmado(): AtivacaoWaba {
  const ativacao = comCodigoRecebido();
  ativacao.codigoConfirmado(emSegundos(40));
  return ativacao;
}

function registrada(): AtivacaoWaba {
  const ativacao = comCodigoConfirmado();
  ativacao.definirPin('pin-cifrado');
  ativacao.registrado(emSegundos(50));
  return ativacao;
}

function falha(): AtivacaoWaba {
  const ativacao = comNumero();
  ativacao.falhar('META_NUMERO_RECUSADO', 100, emSegundos(15));
  return ativacao;
}

/** Ativação reconstituída com props alteradas (estados que só vêm do banco). */
function reconstituida(mudancas: Partial<PropsAtivacaoWaba>): AtivacaoWaba {
  return AtivacaoWaba.reconstituir({ ...novaAtivacao().paraProps(), ...mudancas });
}

function pedido(mudancas: Partial<PedidoDaAtivacao> = {}): PedidoDaAtivacao {
  return {
    status: 'AGUARDANDO_CODIGO',
    numeroTelefone: NUMERO,
    codigoRecebido: null,
    codigoRecebidoEm: null,
    ...mudancas,
  };
}

describe('digitosDoCodigo', () => {
  it('mantém só os dígitos do código', () => {
    expect(digitosDoCodigo('123-830')).toBe('123830');
    expect(digitosDoCodigo('abc')).toBe('');
  });
});

describe('AtivacaoWaba', () => {
  describe('criação e reconstituição', () => {
    it('nasce EM_ANDAMENTO aguardando o número, com o nome sem espaços nas pontas', () => {
      const ativacao = novaAtivacao();
      const props = ativacao.paraProps();
      expect(ativacao.id).toBe('0193a3f2-b000-7000-8000-000000000010');
      expect(ativacao.status).toBe('EM_ANDAMENTO');
      expect(ativacao.etapa).toBe('AGUARDANDO_NUMERO');
      expect(ativacao.pinCifrado).toBeNull();
      expect(props).toEqual({
        id: '0193a3f2-b000-7000-8000-000000000010',
        organizacaoId: '0193a3f2-b000-7000-8000-000000000001',
        pedidoId: '0193a3f2-b000-7000-8000-000000000004',
        wabaId: '0193a3f2-b000-7000-8000-000000000005',
        metaWabaId: '102290129340398',
        nomeExibicao: 'Loja do Gabriel',
        numeroTelefone: null,
        metaNumeroId: null,
        etapa: 'AGUARDANDO_NUMERO',
        status: 'EM_ANDAMENTO',
        etapaEmExecucao: false,
        pinCifrado: null,
        erroCodigo: null,
        erroMensagem: null,
        erroMetaCodigo: null,
        tentativasEtapa: 0,
        numeroAdicionadoEm: null,
        codigoSolicitadoEm: null,
        codigoRecebidoEm: null,
        codigoConfirmadoEm: null,
        registradoEm: null,
        falhouEm: null,
        criadoPorUsuarioId: '0193a3f2-b000-7000-8000-000000000002',
        criadoEm: AGORA,
        atualizadoEm: AGORA,
      });
    });

    it('reconstitui a partir de uma cópia das props, sem compartilhar o objeto', () => {
      const props = comNumero().paraProps();
      const copia = AtivacaoWaba.reconstituir(props);
      props.etapa = 'REGISTRADO';
      expect(copia.etapa).toBe('NUMERO_ADICIONADO');
      expect(copia.paraProps()).toEqual({ ...props, etapa: 'NUMERO_ADICIONADO' });
      copia.paraProps().status = 'FALHOU';
      expect(copia.status).toBe('EM_ANDAMENTO');
    });
  });

  describe('execucaoAbandonada', () => {
    it('é falsa quando nenhuma etapa está em execução', () => {
      expect(novaAtivacao().execucaoAbandonada(emSegundos(3600), 1000)).toBe(false);
    });

    it('é verdadeira só depois de passar do limite desde a última atualização', () => {
      const ativacao = novaAtivacao();
      ativacao.iniciarExecucao(emSegundos(10));
      expect(ativacao.execucaoAbandonada(emSegundos(70), 60_000)).toBe(false);
      expect(ativacao.execucaoAbandonada(emSegundos(71), 60_000)).toBe(true);
    });
  });

  describe('decidir', () => {
    it.each([
      ['concluída', registrada],
      ['falha', falha],
    ])('ativação %s não faz mais nada', (_nome, fabrica) => {
      expect(fabrica().decidir(pedido(), emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
        tipo: 'NENHUMA',
      });
    });

    it('falha por prazo só depois de passar do prazo máximo desde a criação', () => {
      const ativacao = novaAtivacao();
      const noLimite = new Date(AGORA.getTime() + PRAZO_MAXIMO_MS);
      const depois = new Date(AGORA.getTime() + PRAZO_MAXIMO_MS + 1);
      expect(ativacao.decidir(pedido(), noLimite, PRAZO_MAXIMO_MS)).toEqual({
        tipo: 'ADICIONAR_NUMERO',
        numeroTelefone: NUMERO,
      });
      expect(ativacao.decidir(pedido(), depois, PRAZO_MAXIMO_MS)).toEqual({
        tipo: 'FALHAR',
        codigo: 'META_ATIVACAO_PRAZO_ESGOTADO',
      });
    });

    describe('em CODIGO_RECEBIDO', () => {
      it('aguarda enquanto o pedido não tem o código', () => {
        expect(comCodigoRecebido().decidir(pedido(), emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
          tipo: 'AGUARDAR',
        });
      });

      it('confirma com só os dígitos do código', () => {
        const acao = comCodigoRecebido().decidir(
          pedido({ codigoRecebido: '123-830', codigoRecebidoEm: emSegundos(25) }),
          emSegundos(60),
          PRAZO_MAXIMO_MS,
        );
        expect(acao).toEqual({ tipo: 'CONFIRMAR_CODIGO', digitos: '123830' });
      });

      it('falha com código recusado quando o código não tem dígitos', () => {
        const acao = comCodigoRecebido().decidir(
          pedido({ codigoRecebido: 'sem-digitos', codigoRecebidoEm: emSegundos(25) }),
          emSegundos(60),
          PRAZO_MAXIMO_MS,
        );
        expect(acao).toEqual({ tipo: 'FALHAR', codigo: 'META_CODIGO_RECUSADO' });
      });
    });

    it('em CODIGO_CONFIRMADO registra o número', () => {
      expect(comCodigoConfirmado().decidir(pedido(), emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
        tipo: 'REGISTRAR_NUMERO',
      });
    });

    it('em REGISTRADO ainda EM_ANDAMENTO (estado vindo do banco) não faz nada', () => {
      const ativacao = reconstituida({ etapa: 'REGISTRADO' });
      expect(ativacao.decidir(pedido(), emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
        tipo: 'NENHUMA',
      });
    });

    describe('antes do código', () => {
      it('recebe o código que chegou no instante do pedido de código ou depois', () => {
        const ativacao = comCodigoSolicitado();
        const noInstante = pedido({ codigoRecebido: '123456', codigoRecebidoEm: emSegundos(20) });
        expect(ativacao.decidir(noInstante, emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
          tipo: 'RECEBER_CODIGO',
        });
        const finalizado = pedido({
          status: 'CONCLUIDO',
          codigoRecebido: '123456',
          codigoRecebidoEm: emSegundos(21),
        });
        expect(ativacao.decidir(finalizado, emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
          tipo: 'RECEBER_CODIGO',
        });
      });

      it('ignora o código que chegou antes do pedido de código e aguarda', () => {
        const antigo = pedido({ codigoRecebido: '123456', codigoRecebidoEm: emSegundos(19) });
        expect(comCodigoSolicitado().decidir(antigo, emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
          tipo: 'AGUARDAR',
        });
      });

      it('ignora o código quando o pedido não tem a data de recebimento', () => {
        const semData = pedido({ codigoRecebido: '123456', codigoRecebidoEm: null });
        expect(comCodigoSolicitado().decidir(semData, emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
          tipo: 'AGUARDAR',
        });
      });

      it('ignora o código quando a ativação não gravou a data do pedido de código', () => {
        const ativacao = AtivacaoWaba.reconstituir({
          ...comCodigoSolicitado().paraProps(),
          codigoSolicitadoEm: null,
        });
        const comCodigo = pedido({ codigoRecebido: '123456', codigoRecebidoEm: emSegundos(25) });
        expect(ativacao.decidir(comCodigo, emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
          tipo: 'AGUARDAR',
        });
      });

      it('não recebe código fora da etapa CODIGO_SOLICITADO', () => {
        const comCodigo = pedido({ codigoRecebido: '123456', codigoRecebidoEm: emSegundos(25) });
        expect(comNumero().decidir(comCodigo, emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
          tipo: 'PEDIR_CODIGO',
        });
      });

      it.each(['CONCLUIDO', 'CANCELADO', 'EXPIRADO'] as const)(
        'falha quando o pedido terminou (%s) sem código válido',
        (status) => {
          expect(
            comCodigoSolicitado().decidir(pedido({ status }), emSegundos(60), PRAZO_MAXIMO_MS),
          ).toEqual({ tipo: 'FALHAR', codigo: 'META_ATIVACAO_PEDIDO_SEM_CODIGO' });
        },
      );

      it('aguarda enquanto o pedido não tem número', () => {
        const semNumero = pedido({ status: 'CRIADO', numeroTelefone: null });
        expect(novaAtivacao().decidir(semNumero, emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
          tipo: 'AGUARDAR',
        });
      });

      it('adiciona o número do pedido quando ainda aguarda o número', () => {
        expect(novaAtivacao().decidir(pedido(), emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
          tipo: 'ADICIONAR_NUMERO',
          numeroTelefone: NUMERO,
        });
      });

      it.each([
        ['NUMERO_ADICIONADO', comNumero],
        ['CODIGO_SOLICITADO', comCodigoSolicitado],
      ])('reinicia em %s quando o pedido trocou de número (RF18)', (_etapa, fabrica) => {
        const outroNumero = pedido({ numeroTelefone: '+5511900000000' });
        expect(fabrica().decidir(outroNumero, emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
          tipo: 'REINICIAR',
        });
      });

      it('pede o código depois de adicionar o número', () => {
        expect(comNumero().decidir(pedido(), emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
          tipo: 'PEDIR_CODIGO',
        });
      });

      it('aguarda o código depois de pedi-lo', () => {
        expect(comCodigoSolicitado().decidir(pedido(), emSegundos(60), PRAZO_MAXIMO_MS)).toEqual({
          tipo: 'AGUARDAR',
        });
      });
    });
  });

  describe('transições', () => {
    it('percorre o caminho feliz até REGISTRADO e CONCLUIDA', () => {
      const ativacao = novaAtivacao();
      ativacao.iniciarExecucao(emSegundos(5));
      ativacao.registrarTentativaFalha(emSegundos(6));
      ativacao.numeroAdicionado(NUMERO, 'meta-numero-1', emSegundos(10));
      expect(ativacao.paraProps()).toMatchObject({
        etapa: 'NUMERO_ADICIONADO',
        numeroTelefone: NUMERO,
        metaNumeroId: 'meta-numero-1',
        numeroAdicionadoEm: emSegundos(10),
        tentativasEtapa: 0,
        etapaEmExecucao: false,
        atualizadoEm: emSegundos(10),
      });

      ativacao.codigoSolicitado(emSegundos(20));
      expect(ativacao.paraProps()).toMatchObject({
        etapa: 'CODIGO_SOLICITADO',
        codigoSolicitadoEm: emSegundos(20),
      });

      ativacao.codigoRecebido(emSegundos(30));
      expect(ativacao.paraProps()).toMatchObject({
        etapa: 'CODIGO_RECEBIDO',
        codigoRecebidoEm: emSegundos(30),
      });

      ativacao.codigoConfirmado(emSegundos(40));
      expect(ativacao.paraProps()).toMatchObject({
        etapa: 'CODIGO_CONFIRMADO',
        codigoConfirmadoEm: emSegundos(40),
      });

      ativacao.definirPin('pin-cifrado');
      ativacao.registrado(emSegundos(50));
      expect(ativacao.status).toBe('CONCLUIDA');
      expect(ativacao.etapa).toBe('REGISTRADO');
      expect(ativacao.paraProps()).toMatchObject({
        registradoEm: emSegundos(50),
        atualizadoEm: emSegundos(50),
        pinCifrado: 'pin-cifrado',
      });
    });

    it('iniciarExecucao marca a etapa em execução e atualiza o instante', () => {
      const ativacao = novaAtivacao();
      ativacao.iniciarExecucao(emSegundos(5));
      expect(ativacao.paraProps()).toMatchObject({
        etapaEmExecucao: true,
        atualizadoEm: emSegundos(5),
      });
    });

    it('confirma o código direto de NUMERO_ADICIONADO (136024: número já verificado)', () => {
      const ativacao = comNumero();
      ativacao.codigoConfirmado(emSegundos(20));
      expect(ativacao.etapa).toBe('CODIGO_CONFIRMADO');
      expect(ativacao.paraProps().codigoConfirmadoEm).toEqual(emSegundos(20));
    });

    it.each([
      ['AGUARDANDO_NUMERO', novaAtivacao],
      ['CODIGO_SOLICITADO', comCodigoSolicitado],
      ['CODIGO_CONFIRMADO', comCodigoConfirmado],
    ])('recusa confirmar o código a partir de %s', (etapa, fabrica) => {
      expect(() => {
        fabrica().codigoConfirmado(emSegundos(60));
      }).toThrow(`transicao invalida de ${etapa} para CODIGO_CONFIRMADO`);
    });

    it('recusa confirmar o código de ativação que já falhou', () => {
      expect(() => {
        falha().codigoConfirmado(emSegundos(60));
      }).toThrow('ativacao FALHOU nao muda mais');
    });

    it.each([
      [
        'numeroAdicionado',
        comNumero,
        (a: AtivacaoWaba) => {
          a.numeroAdicionado(NUMERO, 'meta', emSegundos(60));
        },
        'AGUARDANDO_NUMERO',
      ],
      [
        'codigoSolicitado',
        novaAtivacao,
        (a: AtivacaoWaba) => {
          a.codigoSolicitado(emSegundos(60));
        },
        'NUMERO_ADICIONADO',
      ],
      [
        'codigoRecebido',
        comNumero,
        (a: AtivacaoWaba) => {
          a.codigoRecebido(emSegundos(60));
        },
        'CODIGO_SOLICITADO',
      ],
      [
        'definirPin',
        comCodigoRecebido,
        (a: AtivacaoWaba) => {
          a.definirPin('pin');
        },
        'CODIGO_CONFIRMADO',
      ],
      [
        'registrado',
        comCodigoRecebido,
        (a: AtivacaoWaba) => {
          a.registrado(emSegundos(60));
        },
        'CODIGO_CONFIRMADO',
      ],
    ])('%s recusa a etapa errada', (_nome, fabrica, transicao, esperada) => {
      const ativacao = fabrica();
      expect(() => {
        transicao(ativacao);
      }).toThrow(`transicao invalida: etapa ${ativacao.etapa}, esperada ${esperada}`);
    });

    it('definirPin grava o primeiro PIN e mantém o mesmo na repetição (ADR-006)', () => {
      const ativacao = comCodigoConfirmado();
      ativacao.definirPin('pin-1');
      ativacao.definirPin('pin-2');
      expect(ativacao.pinCifrado).toBe('pin-1');
    });

    it('registrado exige o PIN gravado', () => {
      const ativacao = comCodigoConfirmado();
      expect(() => {
        ativacao.registrado(emSegundos(60));
      }).toThrow('registro sem PIN gravado');
      expect(ativacao.etapa).toBe('CODIGO_CONFIRMADO');
    });

    describe('reiniciar', () => {
      it.each([
        ['AGUARDANDO_NUMERO', novaAtivacao],
        ['NUMERO_ADICIONADO', comNumero],
        ['CODIGO_SOLICITADO', comCodigoSolicitado],
      ])('volta de %s ao início limpando número e pedido de código', (_etapa, fabrica) => {
        const ativacao = fabrica();
        ativacao.iniciarExecucao(emSegundos(25));
        ativacao.registrarTentativaFalha(emSegundos(26));
        ativacao.iniciarExecucao(emSegundos(27));
        ativacao.reiniciar(emSegundos(60));
        expect(ativacao.paraProps()).toMatchObject({
          etapa: 'AGUARDANDO_NUMERO',
          status: 'EM_ANDAMENTO',
          numeroTelefone: null,
          metaNumeroId: null,
          numeroAdicionadoEm: null,
          codigoSolicitadoEm: null,
          tentativasEtapa: 0,
          etapaEmExecucao: false,
          atualizadoEm: emSegundos(60),
        });
      });

      it.each([
        ['CODIGO_RECEBIDO', comCodigoRecebido],
        ['CODIGO_CONFIRMADO', comCodigoConfirmado],
      ])('recusa reiniciar em %s', (etapa, fabrica) => {
        expect(() => {
          fabrica().reiniciar(emSegundos(60));
        }).toThrow(`transicao invalida: etapa ${etapa} ja passou de CODIGO_RECEBIDO`);
      });

      it('recusa reiniciar ativação que já falhou', () => {
        expect(() => {
          falha().reiniciar(emSegundos(60));
        }).toThrow('ativacao FALHOU nao muda mais');
      });
    });

    it('falhar grava código, mensagem simples, código da Meta e libera a etapa', () => {
      const ativacao = comNumero();
      ativacao.iniciarExecucao(emSegundos(12));
      ativacao.falhar('META_NUMERO_JA_NO_WHATSAPP', 2494064, emSegundos(15));
      expect(ativacao.status).toBe('FALHOU');
      expect(ativacao.etapa).toBe('NUMERO_ADICIONADO');
      expect(ativacao.paraProps()).toMatchObject({
        etapaEmExecucao: false,
        erroCodigo: 'META_NUMERO_JA_NO_WHATSAPP',
        erroMensagem: MENSAGENS_ATIVACAO.META_NUMERO_JA_NO_WHATSAPP,
        erroMetaCodigo: 2494064,
        falhouEm: emSegundos(15),
        atualizadoEm: emSegundos(15),
      });
    });

    it('falhar aceita falha sem código da Meta', () => {
      const ativacao = novaAtivacao();
      ativacao.falhar('META_ATIVACAO_PRAZO_ESGOTADO', null, emSegundos(15));
      expect(ativacao.paraProps().erroMetaCodigo).toBeNull();
    });

    it('registrarTentativaFalha conta as tentativas e libera a etapa', () => {
      const ativacao = comNumero();
      ativacao.iniciarExecucao(emSegundos(11));
      expect(ativacao.registrarTentativaFalha(emSegundos(12))).toBe(1);
      ativacao.iniciarExecucao(emSegundos(13));
      expect(ativacao.registrarTentativaFalha(emSegundos(14))).toBe(2);
      expect(ativacao.paraProps()).toMatchObject({
        tentativasEtapa: 2,
        etapaEmExecucao: false,
        atualizadoEm: emSegundos(14),
      });
    });

    it('pausar libera a etapa e mantém a ativação parada onde está', () => {
      const ativacao = comCodigoSolicitado();
      ativacao.iniciarExecucao(emSegundos(25));
      ativacao.pausar(emSegundos(26));
      expect(ativacao.status).toBe('EM_ANDAMENTO');
      expect(ativacao.etapa).toBe('CODIGO_SOLICITADO');
      expect(ativacao.paraProps()).toMatchObject({
        etapaEmExecucao: false,
        tentativasEtapa: 0,
        atualizadoEm: emSegundos(26),
      });
    });

    it.each([
      ['concluída', registrada, 'CONCLUIDA'],
      ['falha', falha, 'FALHOU'],
    ])('ativação %s não muda mais', (_nome, fabrica, status) => {
      const mensagem = `ativacao ${status} nao muda mais`;
      const ativacao = fabrica();
      const acoes: (() => void)[] = [
        () => {
          ativacao.iniciarExecucao(emSegundos(90));
        },
        () => {
          ativacao.numeroAdicionado(NUMERO, 'meta', emSegundos(90));
        },
        () => {
          ativacao.codigoSolicitado(emSegundos(90));
        },
        () => {
          ativacao.codigoRecebido(emSegundos(90));
        },
        () => {
          ativacao.definirPin('pin');
        },
        () => {
          ativacao.registrado(emSegundos(90));
        },
        () => {
          ativacao.falhar('META_INDISPONIVEL', null, emSegundos(90));
        },
        () => {
          ativacao.registrarTentativaFalha(emSegundos(90));
        },
        () => {
          ativacao.pausar(emSegundos(90));
        },
      ];
      for (const acao of acoes) expect(acao).toThrow(mensagem);
    });
  });
});
