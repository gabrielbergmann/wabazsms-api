import { Inject, Injectable } from '@nestjs/common';
import { OPCOES_META, type OpcoesMeta } from '../opcoes-meta';

export interface ConfiguracaoMeta {
  habilitado: boolean;
  appId: string | null;
  configId: string | null;
  graphVersao: string | null;
  embeddedSignupVersao: string | null;
}

/** Configuração pública do Embedded Signup (RF01): nunca o segredo do app. */
@Injectable()
export class ObterConfiguracaoMetaCasoDeUso {
  constructor(@Inject(OPCOES_META) private readonly opcoes: OpcoesMeta) {}

  executar(): ConfiguracaoMeta {
    if (!this.opcoes.habilitado) {
      return {
        habilitado: false,
        appId: null,
        configId: null,
        graphVersao: null,
        embeddedSignupVersao: null,
      };
    }
    return {
      habilitado: true,
      appId: this.opcoes.appId,
      configId: this.opcoes.configId,
      graphVersao: this.opcoes.graphVersao,
      embeddedSignupVersao: this.opcoes.embeddedSignupVersao,
    };
  }
}
