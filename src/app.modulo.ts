import { Module } from '@nestjs/common';
import { CompartilhadoModulo } from './compartilhado/compartilhado.modulo';
import { AuditoriaModulo } from './modulos/auditoria/auditoria.modulo';
import { CarteiraModulo } from './modulos/carteira/carteira.modulo';
import { IdentidadeModulo } from './modulos/identidade/identidade.modulo';
import { NotificacoesModulo } from './modulos/notificacoes/notificacoes.modulo';
import { OrganizacoesModulo } from './modulos/organizacoes/organizacoes.modulo';
import { PagamentosModulo } from './modulos/pagamentos/pagamentos.modulo';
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
  ],
})
export class AppModulo {}
