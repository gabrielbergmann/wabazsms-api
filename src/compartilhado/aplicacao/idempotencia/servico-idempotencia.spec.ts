import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ErroDominio } from '../../dominio/erro-dominio';
import type {
  ChaveIdempotenciaRepositorio,
  NovaChaveIdempotencia,
  ResultadoReserva,
} from './chave-idempotencia.repositorio';
import { type RequisicaoIdempotente, ServicoIdempotencia } from './servico-idempotencia';

const agora = new Date('2026-12-03T10:00:00.000Z');
const requisicao: RequisicaoIdempotente = {
  organizacaoId: '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61',
  chave: '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e62',
  metodo: 'POST',
  rota: '/v1/recargas',
  hashRequisicao: 'hash-a',
};

describe('ServicoIdempotencia', () => {
  let repositorio: jest.Mocked<ChaveIdempotenciaRepositorio>;
  let servico: ServicoIdempotencia;

  beforeEach(() => {
    repositorio = {
      reservar: jest.fn<ChaveIdempotenciaRepositorio['reservar']>(),
      concluir: jest.fn<ChaveIdempotenciaRepositorio['concluir']>(),
      remover: jest.fn<ChaveIdempotenciaRepositorio['remover']>(),
      removerVencidas: jest.fn<ChaveIdempotenciaRepositorio['removerVencidas']>(),
    };
    servico = new ServicoIdempotencia(
      repositorio,
      { gerar: () => 'id-novo' },
      { agora: () => agora },
      { validadeHoras: 24, travaSegundos: 60 },
    );
  });

  const reservaExistente = (
    parcial: Partial<Extract<ResultadoReserva, { tipo: 'existente' }>['registro']>,
  ): ResultadoReserva => ({
    tipo: 'existente',
    registro: {
      id: 'id-antigo',
      hashRequisicao: 'hash-a',
      estado: 'CONCLUIDA',
      statusResposta: 201,
      corpoResposta: { id: 'r1' },
      ...parcial,
    },
  });

  it('reserva a chave com trava e validade calculadas a partir do relogio', async () => {
    repositorio.reservar.mockResolvedValue({ tipo: 'reservada', id: 'id-novo' });

    const inicio = await servico.iniciar(requisicao);

    expect(inicio).toEqual({ tipo: 'executar', registroId: 'id-novo' });
    const [nova, quando] = repositorio.reservar.mock.calls[0] as [NovaChaveIdempotencia, Date];
    expect(quando).toBe(agora);
    expect(nova.travadaAte.toISOString()).toBe('2026-12-03T10:01:00.000Z');
    expect(nova.expiraEm.toISOString()).toBe('2026-12-04T10:00:00.000Z');
    expect(nova.id).toBe('id-novo');
  });

  it('repete a resposta guardada quando a chave ja foi concluida com o mesmo corpo', async () => {
    repositorio.reservar.mockResolvedValue(reservaExistente({}));
    await expect(servico.iniciar(requisicao)).resolves.toEqual({
      tipo: 'repetir',
      statusResposta: 201,
      corpoResposta: { id: 'r1' },
    });
  });

  it('recusa a mesma chave com corpo diferente', async () => {
    repositorio.reservar.mockResolvedValue(reservaExistente({ hashRequisicao: 'hash-b' }));
    await expect(servico.iniciar(requisicao)).rejects.toMatchObject({
      codigo: 'IDEMPOTENCIA_CORPO_DIFERENTE',
    });
  });

  it('recusa enquanto a primeira execucao esta em andamento', async () => {
    repositorio.reservar.mockResolvedValue(
      reservaExistente({ estado: 'EM_PROCESSAMENTO', statusResposta: null }),
    );
    await expect(servico.iniciar(requisicao)).rejects.toBeInstanceOf(ErroDominio);
    repositorio.reservar.mockResolvedValue(reservaExistente({ statusResposta: null }));
    await expect(servico.iniciar(requisicao)).rejects.toMatchObject({
      codigo: 'IDEMPOTENCIA_EM_PROCESSAMENTO',
    });
  });

  it('conclui, libera e limpa pelo repositorio', async () => {
    repositorio.removerVencidas.mockResolvedValue(3);
    await servico.concluir('id', 201, { ok: true });
    await servico.liberar('id');
    await expect(servico.limparVencidas()).resolves.toBe(3);
    expect(repositorio.concluir).toHaveBeenCalledWith('id', 201, { ok: true });
    expect(repositorio.remover).toHaveBeenCalledWith('id');
    expect(repositorio.removerVencidas).toHaveBeenCalledWith(agora);
  });
});
