import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Ambiente } from '../../compartilhado/infraestrutura/config/ambiente.esquema';
import { IdentidadeModulo } from '../identidade/identidade.modulo';
import { OrganizacoesModulo } from '../organizacoes/organizacoes.modulo';
import { PedidosModulo } from '../pedidos/pedidos.modulo';
import { AutorizarExtensaoCasoDeUso } from './aplicacao/casos-de-uso/autorizar-extensao.caso-de-uso';
import { ConectarExtensaoCasoDeUso } from './aplicacao/casos-de-uso/conectar-extensao.caso-de-uso';
import { DesconectarExtensaoCasoDeUso } from './aplicacao/casos-de-uso/desconectar-extensao.caso-de-uso';
import { ListarPedidosExtensaoCasoDeUso } from './aplicacao/casos-de-uso/listar-pedidos-extensao.caso-de-uso';
import { OPCOES_EXTENSAO, type OpcoesExtensao } from './aplicacao/opcoes-extensao';
import { AUTORIZACAO_EXTENSAO_REPOSITORIO } from './aplicacao/portas/autorizacao-extensao.repositorio';
import { ORGANIZACOES_EXTENSAO } from './aplicacao/portas/organizacoes-extensao.porta';
import { PEDIDOS_EXTENSAO } from './aplicacao/portas/pedidos-extensao.porta';
import { SEGREDOS_EXTENSAO } from './aplicacao/portas/segredos-extensao.porta';
import { SESSOES_EXTENSAO } from './aplicacao/portas/sessoes-extensao.porta';
import { ExtensaoControlador } from './apresentacao/extensao.controlador';
import { OrganizacoesExtensaoAdaptador } from './infraestrutura/adaptadores/organizacoes-extensao.adaptador';
import { PedidosExtensaoAdaptador } from './infraestrutura/adaptadores/pedidos-extensao.adaptador';
import { SegredosExtensaoNode } from './infraestrutura/adaptadores/segredos-extensao.node';
import { SessoesExtensaoAdaptador } from './infraestrutura/adaptadores/sessoes-extensao.adaptador';
import { AutorizacaoExtensaoRepositorioRedis } from './infraestrutura/repositorios/autorizacao-extensao.repositorio.redis';

/**
 * Extensão de navegador (spec 012): autorização com código de uso único e PKCE, e leitura dos
 * códigos dos pedidos abertos. A sessão é da identidade (002), a permissão da 003 e os pedidos
 * da 006. Com `EXTENSAO_IDS` vazio, nenhuma extensão é aceita.
 */
@Module({
  imports: [IdentidadeModulo, OrganizacoesModulo, PedidosModulo],
  controllers: [ExtensaoControlador],
  providers: [
    {
      provide: OPCOES_EXTENSAO,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Ambiente, true>): OpcoesExtensao => ({
        idsAceitos: config.get('EXTENSAO_IDS', { infer: true }),
      }),
    },
    { provide: AUTORIZACAO_EXTENSAO_REPOSITORIO, useClass: AutorizacaoExtensaoRepositorioRedis },
    { provide: SEGREDOS_EXTENSAO, useClass: SegredosExtensaoNode },
    { provide: SESSOES_EXTENSAO, useClass: SessoesExtensaoAdaptador },
    { provide: ORGANIZACOES_EXTENSAO, useClass: OrganizacoesExtensaoAdaptador },
    { provide: PEDIDOS_EXTENSAO, useClass: PedidosExtensaoAdaptador },
    AutorizarExtensaoCasoDeUso,
    ConectarExtensaoCasoDeUso,
    ListarPedidosExtensaoCasoDeUso,
    DesconectarExtensaoCasoDeUso,
  ],
})
export class ExtensaoModulo {}
