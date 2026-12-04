import type { Notificacao } from '../../dominio/notificacao.entidade';

/** Contrato `Notificacao` da spec 003. */
export interface NotificacaoVisao {
  id: string;
  tipo: string;
  titulo: string;
  mensagem: string;
  link: string | null;
  organizacaoId: string | null;
  lida: boolean;
  lidaEm: Date | null;
  criadoEm: Date;
}

export function paraVisao(notificacao: Notificacao): NotificacaoVisao {
  const props = notificacao.paraProps();
  return {
    id: props.id,
    tipo: props.tipo,
    titulo: props.titulo,
    mensagem: props.mensagem,
    link: props.link,
    organizacaoId: props.organizacaoId,
    lida: props.lidaEm !== null,
    lidaEm: props.lidaEm,
    criadoEm: props.criadoEm,
  };
}
