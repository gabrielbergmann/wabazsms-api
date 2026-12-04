import type { INestApplicationContext } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../compartilhado/aplicacao/cifrador.porta';
import { GERADOR_ID, type GeradorId } from '../../../compartilhado/aplicacao/gerador-id.porta';
import { PrismaServico } from '../../../compartilhado/infraestrutura/prisma/prisma.servico';
import type { Semeador } from '../../../compartilhado/infraestrutura/semeadores/semeador';
import { CriarOrganizacaoInicialCasoDeUso } from '../../organizacoes/aplicacao/casos-de-uso/criar-organizacao-inicial.caso-de-uso';
import { contextoSegredoTotp } from '../aplicacao/casos-de-uso/conferir-codigo-dois-fatores.caso-de-uso';
import { HASHER_SENHA, type HasherSenhaPorta } from '../aplicacao/portas/hasher-senha.porta';

/**
 * DADOS DE TESTE do ambiente local (spec 002, seed local). Não são segredos: valem só no banco
 * do compose e estão documentados no README da API. O `pnpm seed:local` recusa rodar em
 * produção ou contra banco que não seja localhost.
 */
const SENHA_TESTE = 'Wabaz-Local-2026!';

type PerfilNaExemplo = 'ADMIN' | 'OPERADOR' | 'FINANCEIRO';

interface UsuarioTeste {
  nome: string;
  email: string;
  cpf: string;
  perfilPlataforma: 'SUPER_ADMIN' | 'SUPORTE' | null;
  /** Segredo TOTP fixo (base32) para os testes de ponta a ponta gerarem o código. */
  segredoTotp: string | null;
  perfilNaExemplo: PerfilNaExemplo | null;
}

const USUARIOS_TESTE: readonly UsuarioTeste[] = [
  {
    nome: 'Super Admin Local',
    email: 'superadmin@wabazsms.localhost',
    cpf: '52998224725',
    perfilPlataforma: 'SUPER_ADMIN',
    segredoTotp: '6CN7UJDO3IU5BO4PU4ZJDKUECTO7SDWT',
    perfilNaExemplo: null,
  },
  {
    nome: 'Suporte Local',
    email: 'suporte@wabazsms.localhost',
    cpf: '11144477735',
    perfilPlataforma: 'SUPORTE',
    segredoTotp: 'UWOZUSJZK2PZRX3WGAO4SYFDXNKPLS5R',
    perfilNaExemplo: null,
  },
  {
    nome: 'Admin Local',
    email: 'admin@wabazsms.localhost',
    cpf: '39053344705',
    perfilPlataforma: null,
    segredoTotp: 'PWLYATK6IQABXCIF23PJUDKHZS3F44HQ',
    perfilNaExemplo: 'ADMIN',
  },
  {
    nome: 'Operador Local',
    email: 'operador@wabazsms.localhost',
    cpf: '98765432100',
    perfilPlataforma: null,
    segredoTotp: null,
    perfilNaExemplo: 'OPERADOR',
  },
  {
    nome: 'Financeiro Local',
    email: 'financeiro@wabazsms.localhost',
    cpf: '12345678909',
    perfilPlataforma: null,
    segredoTotp: null,
    perfilNaExemplo: 'FINANCEIRO',
  },
];

const ORGANIZACAO_EXEMPLO = {
  nome: 'Organização Exemplo',
  cnpj: '11222333000181',
  email: 'contato@exemplo.wabazsms.localhost',
};

/**
 * Usuários de teste (Super Admin, Suporte, Admin, Operador, Financeiro), a organização inicial
 * de cada um (pelo caso de uso real do RF08) e a "Organização Exemplo" com a equipe.
 * Idempotente: upsert por e-mail e por vínculo.
 */
export class UsuariosLocaisSemeador implements Semeador {
  readonly nome = 'usuarios e organizacoes de teste (spec 002)';

  async executar(app: INestApplicationContext): Promise<void> {
    const prisma = app.get(PrismaServico);
    const hasher = app.get<HasherSenhaPorta>(HASHER_SENHA);
    const cifrador = app.get<Cifrador>(CIFRADOR);
    const geradorId = app.get<GeradorId>(GERADOR_ID);
    const criarOrganizacaoInicial = app.get(CriarOrganizacaoInicialCasoDeUso);
    const agora = new Date();
    const membrosExemplo: { usuarioId: string; perfil: PerfilNaExemplo }[] = [];

    for (const teste of USUARIOS_TESTE) {
      const dados = {
        nome: teste.nome,
        senhaHash: await hasher.gerar(SENHA_TESTE),
        documentoTipo: 'CPF' as const,
        documentoNumero: teste.cpf,
        emailConfirmadoEm: agora,
        status: 'ATIVO' as const,
        perfilPlataforma: teste.perfilPlataforma,
        atualizadoEm: agora,
      };
      const usuario = await prisma.usuario.upsert({
        where: { email: teste.email },
        create: { id: geradorId.gerar(), email: teste.email, criadoEm: agora, ...dados },
        update: dados,
      });

      if (teste.segredoTotp === null) {
        await prisma.fatorDoisFatores.deleteMany({ where: { usuarioId: usuario.id } });
      } else {
        const fator = {
          segredoCifrado: cifrador.cifrar(teste.segredoTotp, contextoSegredoTotp(usuario.id)),
          ativadoEm: agora,
          ultimoPassoUsado: null,
          atualizadoEm: agora,
        };
        await prisma.fatorDoisFatores.upsert({
          where: { usuarioId: usuario.id },
          create: { id: geradorId.gerar(), usuarioId: usuario.id, ...fator },
          update: fator,
        });
      }

      const inicial = await prisma.organizacao.findFirst({
        where: { criadaPorUsuarioId: usuario.id, nome: teste.nome },
        select: { id: true },
      });
      if (inicial === null) {
        await criarOrganizacaoInicial.executar({
          usuarioId: usuario.id,
          nome: teste.nome,
          documentoTipo: 'CPF',
          documentoNumero: teste.cpf,
          email: teste.email,
        });
      }

      if (teste.perfilNaExemplo !== null) {
        membrosExemplo.push({ usuarioId: usuario.id, perfil: teste.perfilNaExemplo });
      }
    }

    const dono = membrosExemplo.find((membro) => membro.perfil === 'ADMIN');
    if (dono === undefined) throw new Error('seed sem Admin para a Organização Exemplo');
    const existente = await prisma.organizacao.findFirst({
      where: { nome: ORGANIZACAO_EXEMPLO.nome, criadaPorUsuarioId: dono.usuarioId },
      select: { id: true },
    });
    const organizacaoId = existente?.id ?? geradorId.gerar();
    if (existente === null) {
      await prisma.organizacao.create({
        data: {
          id: organizacaoId,
          nome: ORGANIZACAO_EXEMPLO.nome,
          documentoTipo: 'CNPJ',
          documentoNumero: ORGANIZACAO_EXEMPLO.cnpj,
          emailContato: ORGANIZACAO_EXEMPLO.email,
          status: 'ATIVA',
          criadaPorUsuarioId: dono.usuarioId,
          criadoEm: agora,
          atualizadoEm: agora,
        },
      });
    }
    for (const membro of membrosExemplo) {
      await prisma.membro.upsert({
        where: {
          organizacaoId_usuarioId: { organizacaoId, usuarioId: membro.usuarioId },
        },
        create: {
          id: geradorId.gerar(),
          organizacaoId,
          usuarioId: membro.usuarioId,
          perfil: membro.perfil,
          status: 'ATIVO',
          criadoEm: agora,
          atualizadoEm: agora,
        },
        update: { perfil: membro.perfil, status: 'ATIVO', atualizadoEm: agora },
      });
    }
  }
}
