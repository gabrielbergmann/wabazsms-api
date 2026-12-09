import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import {
  ENVIADOR_EMAIL,
  type EnviadorEmail,
} from '../../../../compartilhado/aplicacao/enviador-email.porta';
import { renderizarEmail } from '../../dominio/modelos-email';
import { MARCA_EMAIL, type MarcaEmail } from '../marca-email';
import type { TarefaEmail } from '../portas/fila-email.porta';
import { contextoCifraEmail } from './contexto-cifra-email';

/** Lê os parâmetros sensíveis decifrados: só texto, nunca outra coisa. */
function lerSensiveis(json: string): Record<string, string> {
  const valor: unknown = JSON.parse(json);
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    throw new Error('parâmetros sensíveis inválidos');
  }
  const resultado: Record<string, string> = {};
  for (const [chave, item] of Object.entries(valor)) {
    if (typeof item !== 'string') throw new Error('parâmetros sensíveis inválidos');
    resultado[chave] = item;
  }
  return resultado;
}

/** Processa um job de e-mail: decifra, renderiza o modelo e envia pela porta da fundação. */
@Injectable()
export class EnviarEmailCasoDeUso {
  constructor(
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(ENVIADOR_EMAIL) private readonly enviador: EnviadorEmail,
    @Inject(MARCA_EMAIL) private readonly marca: MarcaEmail,
  ) {}

  async executar(entrada: {
    idTarefa: string;
    tarefa: TarefaEmail;
  }): Promise<{ idMensagem: string }> {
    const { tarefa } = entrada;
    const sensiveis =
      tarefa.sensiveisCifrados === null
        ? {}
        : lerSensiveis(
            this.cifrador.decifrar(tarefa.sensiveisCifrados, contextoCifraEmail(entrada.idTarefa)),
          );
    const email = renderizarEmail(
      tarefa.modelo,
      { ...tarefa.parametros, ...sensiveis },
      this.marca,
    );
    return this.enviador.enviar({ para: tarefa.para, ...email });
  }
}
