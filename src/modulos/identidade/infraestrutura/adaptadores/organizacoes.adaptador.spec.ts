import { describe, expect, it } from '@jest/globals';
import { CifradorFalso, TransacaoFalsa } from '../../../../../test/falsos/identidade';
import { criarKitOrganizacoes } from '../../../../../test/falsos/organizacoes';
import { EnfileirarEmailCasoDeUso } from '../../../notificacoes/aplicacao/casos-de-uso/enfileirar-email.caso-de-uso';
import type {
  FilaEmailPorta,
  TarefaEmail,
} from '../../../notificacoes/aplicacao/portas/fila-email.porta';
import { CriarOrganizacaoInicialCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/criar-organizacao-inicial.caso-de-uso';
import { ListarOrganizacoesDoUsuarioCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/listar-organizacoes-do-usuario.caso-de-uso';
import { ObterAcessoDoUsuarioCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/obter-acesso-do-usuario.caso-de-uso';
import { RegistrarAcessoOrganizacaoCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/registrar-acesso-organizacao.caso-de-uso';
import { EmailTransacionalAdaptador } from './email-transacional.adaptador';
import { OrganizacoesAdaptador } from './organizacoes.adaptador';

describe('pontes da identidade para outros módulos', () => {
  it('OrganizacoesAdaptador cria, lista, calcula o acesso e registra o acesso', async () => {
    const { modulo, falsos } = await criarKitOrganizacoes();
    const adaptador = new OrganizacoesAdaptador(
      modulo.get(CriarOrganizacaoInicialCasoDeUso),
      modulo.get(ListarOrganizacoesDoUsuarioCasoDeUso),
      modulo.get(ObterAcessoDoUsuarioCasoDeUso),
      modulo.get(RegistrarAcessoOrganizacaoCasoDeUso),
    );
    const { organizacaoId } = await adaptador.criar({
      usuarioId: 'u1',
      nome: 'Ana',
      documentoTipo: 'CPF',
      documentoNumero: '52998224725',
      email: 'ana@x.com',
    });
    expect(organizacaoId).toMatch(/^0193a3f2/);
    expect(falsos.membros.itens.size).toBe(1);
    expect(await adaptador.listar('u1')).toEqual([
      { id: organizacaoId, nome: 'Ana', perfil: 'ADMIN', status: 'ATIVA' },
    ]);
    const acesso = await adaptador.acesso({
      usuarioId: 'u1',
      organizacaoId,
      perfilPlataforma: null,
      doisFatoresAtivo: false,
      segundoFatorVerificado: false,
    });
    expect(acesso.permissoes).toContain('organizacao:ler');
    expect(acesso.permissoes).not.toContain('equipe:gerenciar');
    expect(acesso.exigeSegundoFator).toBe(true);
    await adaptador.registrarAcesso('u1', organizacaoId);
    expect([...falsos.membros.itens.values()][0]?.paraProps().ultimoAcessoEm).not.toBeNull();
  });

  it('EmailTransacionalAdaptador manda o link só como parâmetro sensível', async () => {
    const tarefas: TarefaEmail[] = [];
    const fila: FilaEmailPorta = {
      adicionar: (_id, tarefa) => {
        tarefas.push(tarefa);
        return Promise.resolve();
      },
    };
    const adaptador = new EmailTransacionalAdaptador(
      new EnfileirarEmailCasoDeUso(fila, new CifradorFalso(), new TransacaoFalsa()),
    );
    const base = { para: 'a@b.com', idAssunto: 'x', nome: 'Ana' };
    await adaptador.enfileirar({
      ...base,
      modelo: 'CONFIRMACAO_EMAIL',
      link: 'http://app/?token=T',
    });
    await adaptador.enfileirar({
      ...base,
      modelo: 'REDEFINICAO_SENHA',
      link: 'http://app/?token=T',
    });
    await adaptador.enfileirar({ ...base, modelo: 'SENHA_ALTERADA' });
    await adaptador.enfileirar({ ...base, modelo: 'DOIS_FATORES_ALTERADO', acao: 'ATIVADA' });

    expect(tarefas.map((tarefa) => tarefa.parametros)).toEqual([
      { nome: 'Ana' },
      { nome: 'Ana' },
      { nome: 'Ana' },
      { nome: 'Ana', acao: 'ATIVADA' },
    ]);
    expect(tarefas.map((tarefa) => tarefa.sensiveisCifrados !== null)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});
