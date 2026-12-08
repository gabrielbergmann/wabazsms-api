import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from '@jest/globals';
import {
  PerfilPlataforma,
  StatusOrganizacao,
  StatusUsuario,
} from '../../compartilhado/infraestrutura/prisma/gerado/enums';
import { TIPOS_LANCAMENTO } from '../carteira/dominio/lancamento.entidade';
import { TIPOS_REFERENCIA } from '../carteira/dominio/referencia-lancamento';
import { STATUS_LANDING } from '../landings/dominio/landing.entidade';
import { PRAZOS_LANDING } from '../landings/dominio/prazo-landing.valor';
import { STATUS_RECARGA } from '../pagamentos/dominio/recarga.entidade';
import { NIVEIS_PEDIDO } from '../pedidos/dominio/nivel';
import { STATUS_PEDIDO } from '../pedidos/dominio/pedido.entidade';
import { CODIGOS_PROVEDOR } from '../provedores/dominio/codigo-provedor';
import {
  CODIGOS_PROVEDOR_PLATAFORMA,
  NIVEIS_PEDIDO_PLATAFORMA,
  PERFIS_PLATAFORMA,
  PRAZOS_LANDING_PLATAFORMA,
  STATUS_LANDING_PLATAFORMA,
  STATUS_ORGANIZACAO_PLATAFORMA,
  STATUS_PEDIDO_EM_ANDAMENTO,
  STATUS_PEDIDO_PLATAFORMA,
  STATUS_RECARGA_PLATAFORMA,
  STATUS_USUARIO_PLATAFORMA,
  TIPOS_LANCAMENTO_PLATAFORMA,
  TIPOS_REFERENCIA_PLATAFORMA,
} from './aplicacao/contratos-plataforma';

// Contrato entre a administração (spec 010) e os módulos donos: as listas que a plataforma
// declara nas próprias portas (para não importar o domínio alheio) precisam ser as mesmas dos
// donos. Um valor novo num dono sem o par aqui quebra este teste, não a resposta em produção.

describe('contratos da administração com os donos', () => {
  it.each([
    ['níveis (006)', NIVEIS_PEDIDO_PLATAFORMA, NIVEIS_PEDIDO],
    ['status do pedido (006)', STATUS_PEDIDO_PLATAFORMA, STATUS_PEDIDO],
    ['tipos de lançamento (004)', TIPOS_LANCAMENTO_PLATAFORMA, TIPOS_LANCAMENTO],
    ['tipos de referência (004)', TIPOS_REFERENCIA_PLATAFORMA, TIPOS_REFERENCIA],
    ['status da recarga (004)', STATUS_RECARGA_PLATAFORMA, STATUS_RECARGA],
    ['status da landing (008)', STATUS_LANDING_PLATAFORMA, STATUS_LANDING],
    ['prazos da landing (008)', PRAZOS_LANDING_PLATAFORMA, PRAZOS_LANDING],
    ['catálogo de provedores (005)', CODIGOS_PROVEDOR_PLATAFORMA, CODIGOS_PROVEDOR],
    [
      'status da organização (003)',
      STATUS_ORGANIZACAO_PLATAFORMA,
      Object.values(StatusOrganizacao),
    ],
    ['status do usuário (002)', STATUS_USUARIO_PLATAFORMA, Object.values(StatusUsuario)],
    ['perfis da plataforma (002)', PERFIS_PLATAFORMA, Object.values(PerfilPlataforma)],
  ] as const)('%s', (_nome, plataforma, dono) => {
    expect([...plataforma].sort()).toEqual([...dono].sort());
  });

  it('"em andamento" do painel: tudo o que não terminou (concluído, expirado ou cancelado)', () => {
    const finais = ['CONCLUIDO', 'EXPIRADO', 'CANCELADO'];
    expect([...STATUS_PEDIDO_EM_ANDAMENTO].sort()).toEqual(
      STATUS_PEDIDO.filter((status) => !finais.includes(status)).sort(),
    );
  });

  it('RF04, RNF04: o openapi.json não tem rota da plataforma que crie sessão ou troque organização', () => {
    const documento = JSON.parse(readFileSync(resolve(process.cwd(), 'openapi.json'), 'utf8')) as {
      paths: Record<string, Record<string, { operationId?: string }>>;
    };
    const rotas = Object.entries(documento.paths).filter(([caminho]) =>
      caminho.startsWith('/v1/plataforma'),
    );
    expect(rotas.length).toBeGreaterThan(0);
    for (const [caminho, operacoes] of rotas) {
      expect(caminho).not.toMatch(/sess|organizacao-ativa|entrar|personificar|impersonar/);
      for (const operacao of Object.values(operacoes)) {
        expect(operacao.operationId ?? '').not.toMatch(/sessao|entrarComo|trocarOrganizacao/i);
      }
    }
    const texto = JSON.stringify(rotas);
    expect(texto).not.toContain('"codigoRecebido"');
  });
});
