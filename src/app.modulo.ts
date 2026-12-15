import { Module } from '@nestjs/common';
import { CompartilhadoModulo } from './compartilhado/compartilhado.modulo';
import { AdministracaoModulo } from './modulos/administracao/administracao.modulo';
import { AuditoriaModulo } from './modulos/auditoria/auditoria.modulo';
import { CarteiraModulo } from './modulos/carteira/carteira.modulo';
import { ExtensaoModulo } from './modulos/extensao/extensao.modulo';
import { IdentidadeModulo } from './modulos/identidade/identidade.modulo';
import { IntegracoesModulo } from './modulos/integracoes/integracoes.modulo';
import { LandingsModulo } from './modulos/landings/landings.modulo';
import { MetaModulo } from './modulos/meta/meta.modulo';
import { NotificacoesModulo } from './modulos/notificacoes/notificacoes.modulo';
import { OrganizacoesModulo } from './modulos/organizacoes/organizacoes.modulo';
import { PagamentosModulo } from './modulos/pagamentos/pagamentos.modulo';
import { PedidosModulo } from './modulos/pedidos/pedidos.modulo';
import { ProvedoresModulo } from './modulos/provedores/provedores.modulo';
import { SaudeModulo } from './modulos/saude/saude.modulo';

/**
 * Módulo raiz. Cada spec acrescenta o seu módulo de negócio aqui (ver README).
 *
 * A ordem importa: as guardas globais (`APP_GUARD`) rodam na ordem em que os módulos são
 * registrados, e a `SessaoGuarda` (identidade) precisa rodar antes da `PermissaoGuarda`
 * (organizacoes), por isso a identidade vem antes (ADR-003.9).
 */
@Module({
  imports: [
    CompartilhadoModulo,
    AuditoriaModulo,
    SaudeModulo,
    IdentidadeModulo,
    OrganizacoesModulo,
    NotificacoesModulo,
    ProvedoresModulo,
    CarteiraModulo,
    PagamentosModulo,
    PedidosModulo,
    MetaModulo,
    LandingsModulo,
    IntegracoesModulo,
    ExtensaoModulo,
    AdministracaoModulo,
  ],
})
export class AppModulo {}
