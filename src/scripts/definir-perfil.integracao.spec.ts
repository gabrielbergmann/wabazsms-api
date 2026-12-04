import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Redis } from 'ioredis';
import { criarAplicacao } from '../../test/integracao/criar-aplicacao';
import { limparBanco } from '../../test/integracao/limpar-banco';
import { PrismaServico } from '../compartilhado/infraestrutura/prisma/prisma.servico';
import { REDIS } from '../compartilhado/infraestrutura/redis/redis.modulo';
import { CriarSessaoCasoDeUso } from '../modulos/identidade/aplicacao/casos-de-uso/criar-sessao.caso-de-uso';
import { definirPerfilPorComando } from './definir-perfil.comando';

describe('pnpm admin:definir-perfil (integração)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaServico;
  let redis: Redis;
  const saida: string[] = [];
  const escrever = (texto: string) => {
    saida.push(texto);
  };

  beforeAll(async () => {
    app = await criarAplicacao();
    prisma = app.get(PrismaServico);
    redis = app.get<Redis>(REDIS);
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    await redis.flushdb();
    saida.length = 0;
  });

  afterAll(async () => {
    await app.close();
  });

  async function criarUsuario(email: string): Promise<string> {
    const agora = new Date();
    const id = '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e70';
    await prisma.usuario.create({
      data: { id, nome: 'Rui', email, status: 'ATIVO', criadoEm: agora, atualizadoEm: agora },
    });
    return id;
  }

  it('RF38: define SUPER_ADMIN, encerra as sessões e registra a auditoria', async () => {
    const id = await criarUsuario('rui@exemplo.com');
    await app.get(CriarSessaoCasoDeUso).executar({
      usuarioId: id,
      segundoFatorVerificado: false,
      ip: '127.0.0.1',
      agenteUsuario: 'jest',
    });
    expect(await redis.scard(`usuario:${id}:sessoes`)).toBe(1);

    const codigo = await definirPerfilPorComando(
      ['--', '--email', 'Rui@Exemplo.com', '--perfil', 'SUPER_ADMIN'],
      escrever,
    );

    expect(codigo).toBe(0);
    expect(saida).toEqual([]);
    const usuario = await prisma.usuario.findUniqueOrThrow({ where: { id } });
    expect(usuario.perfilPlataforma).toBe('SUPER_ADMIN');
    expect(await redis.keys('sessao:*')).toHaveLength(0);
    const auditoria = await prisma.auditoria.findFirstOrThrow({
      where: { acao: 'usuario.perfil_plataforma_definido' },
    });
    expect(auditoria).toMatchObject({ atorTipo: 'SISTEMA', recursoId: id });
    expect(auditoria.dados).toMatchObject({ origem: 'COMANDO' });

    expect(
      await definirPerfilPorComando(['--email', 'rui@exemplo.com', '--perfil', 'NENHUM'], escrever),
    ).toBe(0);
    expect((await prisma.usuario.findUniqueOrThrow({ where: { id } })).perfilPlataforma).toBeNull();
  });

  it('RF39: e-mail inexistente ou argumento inválido sai com 1 sem alterar o banco', async () => {
    await criarUsuario('rui@exemplo.com');
    const inexistente = await definirPerfilPorComando(
      ['--email', 'ninguem@exemplo.com', '--perfil', 'SUPER_ADMIN'],
      escrever,
    );
    expect(inexistente).toBe(1);
    expect(saida.join('')).toContain('Falha ao definir o perfil');

    for (const argumentos of [
      ['--email', 'rui@exemplo.com', '--perfil', 'DONO'],
      ['--email', 'rui@exemplo.com'],
      ['--email', 'rui@exemplo.com', '--perfil', 'SUPORTE', '--extra', 'x'],
    ]) {
      expect(await definirPerfilPorComando(argumentos, escrever)).toBe(1);
    }
    expect(await prisma.auditoria.count()).toBe(0);
    const usuario = await prisma.usuario.findUniqueOrThrow({ where: { email: 'rui@exemplo.com' } });
    expect(usuario.perfilPlataforma).toBeNull();
  });
});
