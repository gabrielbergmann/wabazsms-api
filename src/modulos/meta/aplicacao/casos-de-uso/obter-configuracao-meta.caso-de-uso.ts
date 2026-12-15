import { Inject, Injectable } from '@nestjs/common';
import { OPCOES_META, type OpcoesMeta } from '../opcoes-meta';

export interface ConfiguracaoMeta {
  habilitado: boolean;
}

/** Diz ao app se a integração está ativa (RF01); a URL do login vem de `IniciarConexaoMeta`. */
@Injectable()
export class ObterConfiguracaoMetaCasoDeUso {
  constructor(@Inject(OPCOES_META) private readonly opcoes: OpcoesMeta) {}

  executar(): ConfiguracaoMeta {
    return { habilitado: this.opcoes.habilitado };
  }
}
