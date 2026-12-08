import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import {
  VALIDADOR_CONFIGURACAO,
  type ValidadorConfiguracaoPorta,
} from '../portas/validador-configuracao.porta';
import { type AtorPlataforma, dadosAtor } from './ator-plataforma';
import { bloquearOuCriarProvedor, exigirCodigoProvedor } from './provedor-alteravel';

export interface ConfigurarProvedorEntrada {
  codigo: string;
  credencial?: string;
  segredoWebhook?: string;
  configuracao?: Record<string, unknown>;
  ator: AtorPlataforma;
}

export interface ProvedorConfigurado {
  codigo: CodigoProvedor;
  credencialConfigurada: boolean;
  segredoWebhookConfigurado: boolean;
  configuracao: Record<string, unknown>;
  /** Momento da gravação (spec 010: `credenciaisAtualizadasEm`). */
  atualizadoEm: Date;
}

/** Contexto (AAD) da cifra: o segredo só decifra na linha do próprio provedor. */
export const contextoCredencial = (codigo: CodigoProvedor): string =>
  `provedores:credencial:${codigo}`;
export const contextoSegredoWebhook = (codigo: CodigoProvedor): string =>
  `provedores:segredo-webhook:${codigo}`;

/**
 * Super Admin grava credencial, segredo de webhook e configuração (RF25, RNF-05): valida pelo
 * esquema do protocolo, cifra os segredos e audita só os nomes dos campos alterados.
 */
@Injectable()
export class ConfigurarProvedorCasoDeUso {
  constructor(
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(VALIDADOR_CONFIGURACAO) private readonly validador: ValidadorConfiguracaoPorta,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
  ) {}

  async executar(entrada: ConfigurarProvedorEntrada): Promise<ProvedorConfigurado> {
    const codigo = exigirCodigoProvedor(entrada.codigo);
    return this.transacao.emTransacao(async () => {
      const agora = this.relogio.agora();
      const provedor = await bloquearOuCriarProvedor(
        { provedores: this.provedores, validador: this.validador, geradorId: this.geradorId },
        codigo,
        agora,
      );
      const configuracao = this.validador.normalizar(
        codigo,
        provedor.dados.configuracao,
        entrada.configuracao ?? {},
      );
      provedor.configurar(
        {
          configuracao,
          ...(entrada.credencial === undefined
            ? {}
            : {
                credencialCifrada: this.cifrador.cifrar(
                  entrada.credencial,
                  contextoCredencial(codigo),
                ),
              }),
          ...(entrada.segredoWebhook === undefined
            ? {}
            : {
                segredoWebhookCifrado: this.cifrador.cifrar(
                  entrada.segredoWebhook,
                  contextoSegredoWebhook(codigo),
                ),
              }),
        },
        agora,
      );
      await this.provedores.salvar(provedor);
      await this.auditoria.registrar({
        acao: 'provedores.configurado',
        ...dadosAtor(entrada.ator),
        recursoTipo: 'provedor',
        recursoId: codigo,
        dados: {
          camposAlterados: [
            ...(entrada.credencial === undefined ? [] : ['credencial']),
            ...(entrada.segredoWebhook === undefined ? [] : ['segredoWebhook']),
            ...Object.keys(entrada.configuracao ?? {}).map((campo) => `configuracao.${campo}`),
          ],
        },
      });
      return {
        codigo,
        credencialConfigurada: provedor.dados.credencialCifrada !== null,
        segredoWebhookConfigurado: provedor.dados.segredoWebhookCifrado !== null,
        configuracao,
        atualizadoEm: agora,
      };
    });
  }
}
