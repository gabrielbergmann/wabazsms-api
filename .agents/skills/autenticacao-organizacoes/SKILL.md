---
name: autenticacao-organizacoes
description: >-
  Identidade e organizações do wabazsms-api: cadastro com CPF ou CNPJ validado,
  confirmação de e-mail, Cloudflare Turnstile, login com Google OIDC e vínculo só por
  e-mail verificado, 2FA TOTP obrigatória para Admin e perfis da plataforma, redefinição
  de senha, sessões no Redis e encerramento imediato, organizações múltiplas por
  usuário e troca de organização ativa, convites, perfis, matriz de permissões e regra
  de pelo menos um Admin ativo. Use ao mexer nos módulos identidade e organizacoes,
  em login, cadastro, senha, sessão, 2FA, convite, membro ou perfil. Não use para
  chaves de API de integradores (skill api-publica-webhooks).
---

# Autenticação e organizações

## Visão geral

Todo dado de negócio pertence a uma organização, e todo acesso passa por um usuário
autenticado com um perfil nela (ou por um perfil da plataforma). Esta skill cobre como
a pessoa entra, prova quem é e o que pode fazer. As defesas gerais (argon2id, CSRF,
limites, cabeçalhos) estão na skill `seguranca`.

## Regras (faça)

- **Cadastro por e-mail e senha exige nome, e-mail, senha e CPF ou CNPJ** (RF-AUT-01),
  com os dígitos verificadores validados num objeto de valor do domínio (RF-AUT-02).

  ```typescript
  // identidade/dominio/documento.valor.ts
  export class Documento {
    private constructor(readonly tipo: 'CPF' | 'CNPJ', readonly numero: string) {}

    static criar(bruto: string): Documento {
      const digitos = bruto.replace(/\D/g, '');
      if (digitos.length === 11 && cpfValido(digitos)) return new Documento('CPF', digitos);
      if (digitos.length === 14 && cnpjValido(digitos)) return new Documento('CNPJ', digitos);
      throw IdentidadeErros.documentoInvalido();
    }
  }
  ```

  CPF e CNPJ nunca vão para log (RNF-10).

- **Turnstile no cadastro e no login** (RF-AUT-07), validado no servidor antes de
  qualquer outra checagem, por uma porta (`VerificadorRoboPorta`). Detalhes da
  verificação no guia do Turnstile.
- **E-mail de confirmação no cadastro** (RF-AUT-05), com token de uso único guardado em
  hash. Enquanto o e-mail não estiver confirmado, bloqueie pedidos, recargas e landings
  (RF-AUT-06) com um guard ou verificação no caso de uso.
- **Ao confirmar o cadastro, crie uma organização com o usuário como Admin**
  (RF-ORG-01), na mesma transação.
- **Login com Google é OIDC com PKCE** (RF-AUT-03), validando `state`, `nonce` e o
  token conforme o guia. Vínculo com conta existente só quando o Google afirma que o
  e-mail é verificado; sem isso, recuse o vínculo (RF-AUT-04).

  ```typescript
  if (!perfilGoogle.emailVerificado) throw IdentidadeErros.emailGoogleNaoVerificado();
  const existente = await this.usuarios.buscarPorEmail(perfilGoogle.email);
  if (existente) await this.identidades.vincular(existente.id, 'GOOGLE', perfilGoogle.sub);
  ```

  Em aberto (o PRD não diz): quem se cadastra pelo Google precisa informar CPF ou CNPJ
  antes de usar o produto? O e-mail verificado pelo Google conta como confirmação para
  o RF-AUT-06 e para criar a organização do RF-ORG-01? Pergunte antes de implementar.

- **2FA por TOTP com códigos de recuperação** (RF-AUT-08). O segredo TOTP é cifrado
  (AES-256-GCM); os códigos de recuperação são guardados só em hash e são de uso único.
  Alteração da 2FA envia e-mail de alerta (RF-NOT-01) e vai para a auditoria.
- **2FA obrigatória para quem é Admin de alguma organização ou tem perfil da
  plataforma** (RF-AUT-09): sem 2FA ativa, essas áreas ficam bloqueadas até ativá-la.

  ```typescript
  if ((contexto.perfil === 'ADMIN' || contexto.perfilPlataforma) && !contexto.sessao.segundoFatorVerificado) {
    throw IdentidadeErros.segundoFatorObrigatorio();
  }
  ```

- **Redefinição de senha por link de uso único e validade curta** (RF-AUT-10), token
  guardado em hash. A validade exata não está no PRD: configuração + pergunta. A
  resposta é a mesma exista ou não o e-mail, para não revelar contas. Encerrar as outras
  sessões ao redefinir a senha é recomendação do ASVS, não regra do PRD: confirme na
  spec.
- **Sessão no Redis** (ADR-004): o cookie guarda só o id opaco. A sessão guarda
  usuário, organização ativa, se o segundo fator foi verificado e o momento da
  criação. Mantenha um índice de sessões por usuário. Tempo de vida e inatividade não
  estão no PRD: configuração + pergunta.
- **Encerrar sessões:** o usuário encerra as próprias (RF-AUT-11); quando ele é
  desativado ou removido, todas as sessões caem na hora (RF-AUT-12), apagando as
  chaves no Redis pelo índice.
- **Um usuário pode estar em várias organizações e troca a ativa** (RF-ORG-02). A troca
  verifica se ele é membro ativo da organização escolhida e atualiza a sessão; o perfil
  é sempre o daquela organização.
- **Convites por e-mail com perfil** (Admin, Operador ou Financeiro), reenviar e
  cancelar (RF-ORG-03), só pelo Admin. Token de convite de uso único em hash. A validade
  do convite não está no PRD: configuração + pergunta.
- **Admin altera perfil, desativa, reativa e remove membros** (RF-ORG-04) e edita os
  dados da organização (RF-ORG-06). Toda mudança de permissão vai para a auditoria
  (RF-AUD-01).
- **Nunca deixe a organização sem Admin ativo** (RF-ORG-05). A verificação roda na
  mesma transação da alteração, com bloqueio, para que dois Admins não se rebaixem ao
  mesmo tempo.

  ```typescript
  const adminsAtivos = await this.membros.contarAdminsAtivosComBloqueio(organizacaoId);
  if (membro.ehAdminAtivo() && alteracaoRemoveAdmin && adminsAtivos <= 1) {
    throw OrganizacaoErros.semAdminAtivo();
  }
  ```

- **Perfis e matriz de permissões:** perfis da organização `ADMIN`, `OPERADOR`,
  `FINANCEIRO`; perfis da plataforma `SUPER_ADMIN` e `SUPORTE` (Suporte só lê,
  RF-ADM-04). A matriz do PRD é a fonte; ela tem
  `[NECESSITA CLARIFICAÇÃO: confirmar a matriz, em especial Financeiro ver pedidos e
  Operador ver saldo]`, então pergunte antes de implementar essas duas permissões.
- **Super Admin bloqueia e desbloqueia usuários e organizações** (RF-ADM-02); bloqueio
  derruba as sessões. Não existe "entrar como cliente" (RF-ADM-05).
- **E-mails transacionais** (confirmação, redefinição, convite, alerta de 2FA) saem por
  fila, pela porta de e-mail (Amazon SES, RF-NOT-01). A configuração do SES na AWS é do
  Gabriel; o código só consome.

## Anti-padrões (não faça)

- Vincular conta Google pelo e-mail sem checar se é verificado.

  ```typescript
  // errado: qualquer conta Google com o e-mail da vítima assume a conta
  const usuario = await this.usuarios.buscarPorEmail(perfilGoogle.email);
  return this.sessoes.criar(usuario.id);
  ```

- JWT sem estado para a sessão do app (não dá para derrubar na hora; ADR-004).
- Responder "e-mail não cadastrado" na redefinição de senha.
- Guardar token de confirmação, convite ou redefinição em texto puro.
- Checar "pelo menos um Admin" fora da transação.
- Perfil lido do corpo da requisição em vez da sessão.
- Logar CPF, CNPJ, senha, segredo TOTP ou código de recuperação.

## Referências

- PRD do produto: `../wabazsms-docs/prd.md` — RF-AUT-01 a RF-AUT-12, RF-ORG-01 a
  RF-ORG-06, RF-ADM-02, RF-ADM-04, RF-ADM-05, RF-NOT-01, RF-AUD-01, RNF-04, RNF-06,
  RNF-10, ADR-004, Matriz de permissões.
- Guias: `../wabazsms-docs/guias/integracoes/google-oauth.md`,
  `../wabazsms-docs/guias/integracoes/cloudflare-turnstile.md`,
  `../wabazsms-docs/guias/integracoes/amazon-ses.md`,
  `../wabazsms-docs/guias/tecnologias/redis.md`.
- Skills relacionadas: `seguranca`, `api-publica-webhooks`, `logs-erros`, `database`,
  `filas-tarefas`.
