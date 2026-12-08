import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';

/** Tipos da linha do tempo do pedido (RF22). */
export const TIPOS_EVENTO_PEDIDO = [
  'CRIADO',
  'NUMERO_OBTIDO',
  'AGUARDANDO_CODIGO',
  'NOVO_NUMERO',
  'CODIGO_RECEBIDO',
  'NOVO_SMS_SOLICITADO',
  'NOVO_CODIGO_RECEBIDO',
  'CONCLUIDO',
  'CANCELADO',
  'EXPIRADO',
  'ESTORNADO',
] as const;

export type TipoEventoPedido = (typeof TIPOS_EVENTO_PEDIDO)[number];

/**
 * Dados guardados com o evento. Nunca o código recebido (RNF06): a descrição é gerada na
 * leitura a partir destes campos.
 */
export interface DadosEventoPedido {
  numeroTelefone?: string;
  ordemTentativa?: number;
  motivo?: string;
  valorCentavos?: string;
}

export interface EventoPedido {
  id: string;
  pedidoId: string;
  tipo: TipoEventoPedido;
  ocorridoEm: Date;
  dados: DadosEventoPedido;
}

/** Evento ainda sem id, registrado pela entidade e gravado pelo caso de uso. */
export type NovoEventoPedido = Omit<EventoPedido, 'id' | 'pedidoId'>;

/** `+5511988427310` → `+55 11 98842-7310`; outros formatos voltam como vieram. */
export function formatarTelefone(numero: string): string {
  return numero.replace(/^\+55(\d{2})(\d{4,5})(\d{4})$/, '+55 $1 $2-$3');
}

const MOTIVOS_CANCELAMENTO_TEXTO: Readonly<Record<string, string>> = {
  CLIENTE: 'Pedido cancelado pelo cliente',
  SEM_NUMERO_DISPONIVEL: 'Pedido cancelado: sem número disponível',
};

/** Descrição em português de cada etapa da linha do tempo (RF22). */
export function descreverEventoPedido(evento: Pick<EventoPedido, 'tipo' | 'dados'>): string {
  const numero = formatarTelefone(evento.dados.numeroTelefone ?? '');
  switch (evento.tipo) {
    case 'CRIADO':
      return 'Pedido criado';
    case 'NUMERO_OBTIDO':
      return `Número obtido: ${numero}`;
    case 'AGUARDANDO_CODIGO':
      return 'Aguardando o código';
    case 'NOVO_NUMERO':
      return `Novo número: ${numero}`;
    case 'CODIGO_RECEBIDO':
      return 'Código recebido';
    case 'NOVO_SMS_SOLICITADO':
      return 'Novo SMS solicitado';
    case 'NOVO_CODIGO_RECEBIDO':
      return 'Novo código recebido';
    case 'CONCLUIDO':
      return 'Pedido concluído';
    case 'CANCELADO':
      return MOTIVOS_CANCELAMENTO_TEXTO[evento.dados.motivo ?? ''] ?? 'Pedido cancelado';
    case 'EXPIRADO':
      return 'Pedido expirado: o valor voltou para o saldo';
    case 'ESTORNADO':
      return `Estorno de ${Dinheiro.deCentavos(BigInt(evento.dados.valorCentavos ?? '0')).formatar()}`;
  }
}
