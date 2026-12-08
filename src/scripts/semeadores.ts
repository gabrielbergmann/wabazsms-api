import { BucketLocalSemeador } from '../compartilhado/infraestrutura/armazenamento/bucket-local.semeador';
import type { Semeador } from '../compartilhado/infraestrutura/semeadores/semeador';
import { CarteiraLocalSemeador } from '../modulos/carteira/infraestrutura/carteira-local.semeador';
import { UsuariosLocaisSemeador } from '../modulos/identidade/infraestrutura/usuarios-locais.semeador';
import { NotificacoesLocaisSemeador } from '../modulos/notificacoes/infraestrutura/notificacoes-locais.semeador';
import { EquipeLocalSemeador } from '../modulos/organizacoes/infraestrutura/equipe-local.semeador';
import { RecargasLocaisSemeador } from '../modulos/pagamentos/infraestrutura/recargas-locais.semeador';
import { PrecosLocaisSemeador } from '../modulos/pedidos/infraestrutura/precos-locais.semeador';
import { ProvedoresSemeador } from '../modulos/provedores/infraestrutura/provedores.semeador';

/**
 * Semeadores na ordem de execução. Specs novas acrescentam o seu no ponto certo (ex.:
 * usuários e organizações antes da carteira; preços antes de pedidos).
 */
export const SEMEADORES: readonly Semeador[] = [
  new BucketLocalSemeador(),
  new UsuariosLocaisSemeador(),
  new EquipeLocalSemeador(),
  new NotificacoesLocaisSemeador(),
  new ProvedoresSemeador(),
  new CarteiraLocalSemeador(),
  new RecargasLocaisSemeador(),
  new PrecosLocaisSemeador(),
];
