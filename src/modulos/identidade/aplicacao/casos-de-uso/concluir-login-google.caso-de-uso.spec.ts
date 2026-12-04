import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  ativarDoisFatores,
  criarKitIdentidade,
  type FalsosIdentidade,
  type KitIdentidade,
  semearUsuario,
} from '../../../../../test/falsos/identidade';
import { ConcluirLoginGoogleCasoDeUso } from './concluir-login-google.caso-de-uso';
import { IniciarLoginGoogleCasoDeUso } from './iniciar-login-google.caso-de-uso';

const RETORNO = '?code=abc&state=estado';

describe('login com Google', () => {
  let kit: KitIdentidade;
  let falsos: FalsosIdentidade;
  let iniciar: IniciarLoginGoogleCasoDeUso;
  let concluir: ConcluirLoginGoogleCasoDeUso;

  beforeEach(async () => {
    kit = await criarKitIdentidade();
    falsos = kit.falsos;
    iniciar = kit.modulo.get(IniciarLoginGoogleCasoDeUso);
    concluir = kit.modulo.get(ConcluirLoginGoogleCasoDeUso);
  });

  async function tentativa(retorno = '/pedidos'): Promise<string> {
    const inicio = await iniciar.executar({ retorno });
    if (inicio.tipo !== 'REDIRECIONAR') throw new Error('Google desativado');
    return inicio.idTentativa;
  }

  const retorno = (idTentativa: string | undefined) =>
    concluir.executar({ idTentativa, parametrosRetorno: RETORNO, ip: 'ip', agenteUsuario: 'a' });

  it('início grava a tentativa (com o retorno) e devolve a URL do Google', async () => {
    const inicio = await iniciar.executar({ retorno: '/pedidos' });
    expect(inicio).toMatchObject({ tipo: 'REDIRECIONAR', url: expect.stringContaining('google') });
    if (inicio.tipo !== 'REDIRECIONAR') return;
    expect(falsos.tentativas.porId.get(inicio.idTentativa)).toEqual({
      codeVerifier: 'verificador',
      state: 'estado',
      nonce: 'nonce',
      retorno: '/pedidos',
    });
  });

  it('desativado sem credenciais', async () => {
    falsos.oidc.habilitadoValor = false;
    expect(await iniciar.executar({ retorno: '/' })).toEqual({ tipo: 'DESATIVADO' });
    expect(await retorno('x')).toEqual({ tipo: 'ERRO', erro: 'GOOGLE_DESATIVADO' });
  });

  it('sem cookie, tentativa vencida ou já usada, ou troca recusada: GOOGLE_FALHOU', async () => {
    expect(await retorno(undefined)).toEqual({ tipo: 'ERRO', erro: 'GOOGLE_FALHOU' });
    expect(await retorno('desconhecida')).toEqual({ tipo: 'ERRO', erro: 'GOOGLE_FALHOU' });
    const id = await tentativa();
    falsos.oidc.identidade = new Error('state errado');
    expect(await retorno(id)).toEqual({ tipo: 'ERRO', erro: 'GOOGLE_FALHOU' });
    // Uso único: a tentativa foi consumida mesmo com a falha.
    expect(await retorno(id)).toEqual({ tipo: 'ERRO', erro: 'GOOGLE_FALHOU' });
  });

  it('sem vínculo e com e-mail não verificado: recusa', async () => {
    semearUsuario(falsos);
    falsos.oidc.identidade = {
      sujeito: 's',
      email: 'maria@exemplo.com.br',
      emailVerificado: false,
      nome: null,
    };
    expect(await retorno(await tentativa())).toEqual({
      tipo: 'ERRO',
      erro: 'GOOGLE_EMAIL_NAO_VERIFICADO',
    });
    expect(falsos.identidades.itens).toHaveLength(0);
  });

  it('vincula a conta existente com o mesmo e-mail verificado e entra', async () => {
    const usuario = semearUsuario(falsos);
    const resultado = await retorno(await tentativa('/pedidos'));
    expect(resultado).toMatchObject({ tipo: 'AUTENTICADO', destino: '/pedidos' });
    expect(falsos.identidades.itens[0]).toMatchObject({
      usuarioId: usuario.id,
      provedor: 'GOOGLE',
      sujeito: 'google-sub-1',
    });
    expect(falsos.auditoria.acoes()).toEqual(['usuario.google_vinculado']);
    expect(usuario.ultimoLoginEm).toEqual(falsos.relogio.agora());

    // Segunda vez entra pelo vínculo, mesmo que o e-mail do Google mude.
    falsos.oidc.identidade = {
      sujeito: 'google-sub-1',
      email: 'novo@gmail.com',
      emailVerificado: false,
      nome: null,
    };
    expect(await retorno(await tentativa('/'))).toMatchObject({
      tipo: 'AUTENTICADO',
      destino: '/',
    });
    expect(falsos.identidades.itens).toHaveLength(1);
  });

  it('sem conta cria a conta confirmada, sem senha, e manda completar o cadastro', async () => {
    const resultado = await retorno(await tentativa('/pedidos'));
    expect(resultado).toMatchObject({ tipo: 'AUTENTICADO', destino: '/completar-cadastro' });
    const [usuario] = [...falsos.usuarios.porId.values()];
    expect(usuario?.nome).toBe('Maria Google');
    expect(usuario?.temSenha()).toBe(false);
    expect(usuario?.ehEmailConfirmado()).toBe(true);
    expect(usuario?.estaCompleto()).toBe(false);
    expect(falsos.organizacoes.criadas).toHaveLength(0);
    expect(falsos.auditoria.acoes()).toEqual(['usuario.cadastrado_google']);
  });

  it('sem nome no Google usa a parte local do e-mail', async () => {
    falsos.oidc.identidade = {
      sujeito: 's2',
      email: 'joao.silva@gmail.com',
      emailVerificado: true,
      nome: null,
    };
    await retorno(await tentativa());
    expect([...falsos.usuarios.porId.values()][0]?.nome).toBe('joao.silva');
  });

  it('usuário bloqueado não entra', async () => {
    semearUsuario(falsos, { bloqueado: true });
    expect(await retorno(await tentativa())).toEqual({ tipo: 'ERRO', erro: 'USUARIO_BLOQUEADO' });
  });

  it('com 2FA ativa devolve o desafio, guardando o destino', async () => {
    const usuario = semearUsuario(falsos);
    await ativarDoisFatores(kit, usuario.id);
    const resultado = await retorno(await tentativa('/carteira'));
    if (resultado.tipo !== 'SEGUNDO_FATOR_EXIGIDO') throw new Error('esperava desafio');
    const desafio = falsos.desafios.porHash.get(falsos.geradorToken.hash(resultado.tokenDesafio));
    expect(desafio).toEqual({ usuarioId: usuario.id, retorno: '/carteira', erros: 0 });
  });
});
