export const META_GRAPH = Symbol('META_GRAPH');

export interface BmGraph {
  id: string;
  nome: string | null;
  limiteMensagens: string | null;
}

export interface WabaGraph {
  id: string;
  nome: string | null;
  saude: string | null;
  limiteMensagens: string | null;
}

export interface NumeroGraph {
  metaNumeroId: string;
  numeroExibicao: string;
  nomeVerificado: string | null;
  statusNome: string | null;
  statusVerificacao: string | null;
  status: string | null;
  qualidade: string | null;
  plataforma: string | null;
  vazao: string | null;
  saude: string | null;
  limiteMensagens: string | null;
}

/**
 * Graph API da Meta (spec 007, tabela "Operações da MetaGraphPorta"). Toda falha vira
 * `FalhaMeta` (domínio), sem o texto da Meta. O token nunca sai do adaptador em log.
 */
export interface MetaGraphPorta {
  trocarCodigoPorToken(codigo: string): Promise<string>;
  lerBm(token: string, metaBmId: string): Promise<BmGraph>;
  lerWaba(token: string, metaWabaId: string): Promise<WabaGraph>;
  assinarWebhooks(token: string, metaWabaId: string): Promise<void>;
  cancelarAssinaturaWebhooks(token: string, metaWabaId: string): Promise<void>;
  listarNumeros(token: string, metaWabaId: string): Promise<NumeroGraph[]>;
  adicionarNumero(
    token: string,
    metaWabaId: string,
    numeroSemPais: string,
    nomeExibicao: string,
  ): Promise<{ metaNumeroId: string }>;
  pedirCodigo(token: string, metaNumeroId: string): Promise<void>;
  confirmarCodigo(token: string, metaNumeroId: string, digitos: string): Promise<void>;
  registrarNumero(token: string, metaNumeroId: string, pin: string): Promise<void>;
}
