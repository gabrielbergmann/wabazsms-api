import { HttpException, HttpStatus } from '@nestjs/common';
import { redigirCamposSensiveis } from '../../dominio/campos-sensiveis';
import {
  type CampoInvalido,
  ErroDominio,
  ErroValidacao,
  type TipoErro,
} from '../../dominio/erro-dominio';

export const TIPO_CONTEUDO_PROBLEMA = 'application/problem+json';

/**
 * Corpo do Problem Details (RFC 9457) do contrato API↔app. Membros de extensão (ex.:
 * `faltaCentavos`, ADR-011 da spec 004) vêm de `ErroDominio.extensoes`.
 */
export interface ProblemaDetalhado {
  [extensao: string]: unknown;
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  codigo: string;
  rastreio: string;
  erros?: CampoInvalido[];
}

export type GravidadeLog = 'erro' | 'aviso' | 'nenhuma';

export interface ConversaoProblema {
  problema: ProblemaDetalhado;
  gravidade: GravidadeLog;
  /** Detalhes técnicos sem segredo, só para o log. */
  contextoLog: Record<string, unknown>;
}

const STATUS_POR_TIPO: Record<TipoErro, number> = {
  VALIDACAO: HttpStatus.BAD_REQUEST,
  NAO_AUTENTICADO: HttpStatus.UNAUTHORIZED,
  PROIBIDO: HttpStatus.FORBIDDEN,
  NAO_ENCONTRADO: HttpStatus.NOT_FOUND,
  CONFLITO: HttpStatus.CONFLICT,
  REGRA_NEGOCIO: HttpStatus.UNPROCESSABLE_ENTITY,
  LIMITE_EXCEDIDO: HttpStatus.TOO_MANY_REQUESTS,
  INTEGRACAO: HttpStatus.BAD_GATEWAY,
  INDISPONIVEL: HttpStatus.SERVICE_UNAVAILABLE,
};

const TITULO_POR_STATUS: Record<number, string> = {
  400: 'Requisição inválida',
  401: 'Não autenticado',
  403: 'Acesso negado',
  404: 'Não encontrado',
  409: 'Conflito',
  413: 'Conteúdo muito grande',
  422: 'Não foi possível concluir',
  429: 'Muitas requisições',
  500: 'Erro interno',
  502: 'Falha em serviço externo',
  503: 'Serviço indisponível',
};

const MENSAGEM_ERRO_INTERNO =
  'Algo deu errado do nosso lado. Tente de novo em instantes; se continuar, fale com o suporte e informe o código de rastreio.';

interface ErroCorpoRequisicao {
  type: string;
  status: number;
}

/** Erros do body-parser do Express (JSON inválido, corpo grande demais). */
function ehErroCorpoRequisicao(erro: unknown): erro is ErroCorpoRequisicao {
  return (
    erro instanceof Error &&
    'type' in erro &&
    typeof erro.type === 'string' &&
    erro.type.startsWith('entity.') &&
    'status' in erro &&
    typeof erro.status === 'number'
  );
}

function tituloDoStatus(status: number): string {
  return TITULO_POR_STATUS[status] ?? (status >= 500 ? 'Erro interno' : 'Requisição inválida');
}

interface Base {
  instancia: string;
  rastreio: string;
}

function montar(
  base: Base,
  status: number,
  codigo: string,
  detalhe: string,
  erros?: CampoInvalido[],
  extensoes: Readonly<Record<string, number | string>> = {},
): ProblemaDetalhado {
  // As extensões vêm primeiro: nunca sobrescrevem os membros do contrato.
  return {
    ...extensoes,
    type: 'about:blank',
    title: tituloDoStatus(status),
    status,
    detail: detalhe,
    instance: base.instancia,
    codigo,
    rastreio: base.rastreio,
    ...(erros === undefined ? {} : { erros }),
  };
}

function deErroDominio(erro: ErroDominio, base: Base): ConversaoProblema {
  const status = STATUS_POR_TIPO[erro.tipo];
  const erros = erro instanceof ErroValidacao ? [...erro.erros] : undefined;
  return {
    problema: montar(base, status, erro.codigo, erro.mensagemUsuario, erros, erro.extensoes),
    gravidade: status >= 500 ? 'erro' : 'nenhuma',
    contextoLog: {
      codigoErro: erro.codigo,
      detalhes: redigirCamposSensiveis(erro.contexto),
    },
  };
}

function deErroHttp(status: number, base: Base, origem: string): ConversaoProblema {
  if (status >= 500) return deErroDesconhecido(base, { origem });
  const [codigo, detalhe] =
    status === 404
      ? ['RECURSO_NAO_ENCONTRADO', 'O endereço pedido não existe.']
      : status === 413
        ? ['REQUISICAO_MUITO_GRANDE', 'O conteúdo enviado é grande demais.']
        : status === 400
          ? [
              'REQUISICAO_MALFORMADA',
              'Não entendemos o conteúdo enviado. Confira o formato e tente de novo.',
            ]
          : ['REQUISICAO_RECUSADA', 'A requisição não pôde ser atendida.'];
  return {
    problema: montar(base, status, codigo, detalhe),
    gravidade: 'nenhuma',
    contextoLog: { codigoErro: codigo, origem },
  };
}

function deErroDesconhecido(base: Base, contextoLog: Record<string, unknown>): ConversaoProblema {
  return {
    problema: montar(base, 500, 'ERRO_INTERNO', MENSAGEM_ERRO_INTERNO),
    gravidade: 'erro',
    contextoLog: { codigoErro: 'ERRO_INTERNO', ...contextoLog },
  };
}

/**
 * Converte qualquer erro em Problem Details (RF07 a RF09; ADR-001.4 da spec 001). Erro
 * desconhecido nunca vaza detalhe técnico para o cliente.
 */
export function converterParaProblema(
  erro: unknown,
  instancia: string,
  rastreio: string,
): ConversaoProblema {
  const base = { instancia, rastreio };
  if (erro instanceof ErroDominio) return deErroDominio(erro, base);
  if (erro instanceof HttpException) return deErroHttp(erro.getStatus(), base, 'http');
  if (ehErroCorpoRequisicao(erro)) return deErroHttp(erro.status, base, erro.type);
  return deErroDesconhecido(base, {});
}
