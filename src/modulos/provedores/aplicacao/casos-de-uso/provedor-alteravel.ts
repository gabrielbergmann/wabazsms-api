import type { GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import { type CodigoProvedor, ehCodigoProvedor } from '../../dominio/codigo-provedor';
import { Provedor } from '../../dominio/provedor.entidade';
import { ProvedoresErros } from '../../dominio/provedores.erros';
import type { ProvedorRepositorio } from '../portas/provedor.repositorio';
import type { ValidadorConfiguracaoPorta } from '../portas/validador-configuracao.porta';

/** Código recebido de fora (rota da 010): fora do catálogo = 404. */
export function exigirCodigoProvedor(codigo: string): CodigoProvedor {
  if (!ehCodigoProvedor(codigo)) throw ProvedoresErros.provedorNaoEncontrado(codigo);
  return codigo;
}

/**
 * Lê e bloqueia a linha do provedor na transação corrente; sem linha, cria uma inativa com a
 * configuração padrão do protocolo ("não configurado" vira configurado na primeira alteração).
 */
export async function bloquearOuCriarProvedor(
  dependencias: {
    provedores: ProvedorRepositorio;
    validador: ValidadorConfiguracaoPorta;
    geradorId: GeradorId;
  },
  codigo: CodigoProvedor,
  agora: Date,
): Promise<Provedor> {
  const existente = await dependencias.provedores.bloquearPorCodigo(codigo);
  if (existente !== null) return existente;
  return Provedor.criar({
    id: dependencias.geradorId.gerar(),
    codigo,
    configuracao: dependencias.validador.normalizar(codigo, {}, {}),
    agora,
  });
}
