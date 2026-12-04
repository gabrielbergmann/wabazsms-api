---
name: landing-verificacao
description: >-
  Landings de verificação do wabazsms-api: criação guiada por formulário com modelos,
  prazos e preços de publicação (24 h, 48 h e 72 h), cobrança na carteira no ato da
  publicação, subdomínio isolado em lp.cronn.dev, só campos de formulário sem HTML do
  cliente, imagens validadas e regravadas no MinIO, textos legais padrão, aviso de que
  não garante aprovação da Meta, retirada automática ao vencer, e as decisões em aberto
  (forma de servir e renovação). Use ao mexer no módulo landings, em publicação,
  modelo, upload de imagem, subdomínio ou expiração de landing. Não use para o site
  comercial do WabazSMS (repositório wabazsms-landing).
---

# Landing de verificação

## Visão geral

O cliente publica uma página institucional temporária para apoiar a verificação da
empresa pela Meta (HU06). O conteúdo vem do cliente e é não confiável: risco de XSS e
de phishing num domínio da Cronn. Por isso a landing vive em domínio separado do app,
sem acesso ao cookie de sessão, e só aceita campos de formulário (ADR-011).

## Regras (faça)

- **Criação guiada por formulário com modelos prontos** (RF-LP-01): empresa, contato,
  institucional, legal, identidade visual, prévia e publicação. Cada etapa tem esquema
  Zod `.strict()` com tamanho máximo em todo texto. Só Admin e Operador criam e publicam
  (matriz), com e-mail confirmado (RF-AUT-06).

  ```typescript
  export const etapaEmpresaEsquema = z.object({
    razaoSocial: z.string().trim().min(2).max(150),
    nomeFantasia: z.string().trim().max(150).optional(),
    cnpj: z.string().regex(/^\d{14}$/),
  }).strict();
  ```

  Consultar o CNPJ na Receita para barrar empresa inexistente está
  `[NECESSITA CLARIFICAÇÃO]`: não implemente sem decisão.

- **Só campos, nunca HTML do cliente** (RF-LP-05). Texto é guardado como texto e
  escapado na renderização; nada de `innerHTML`, Markdown com HTML, `style` ou `script`
  vindos do cliente. Cor da identidade visual é validada por padrão estrito
  (ex.: `#RRGGBB`), nunca CSS livre. Links só `https:` validados.

- **Imagens validadas e regravadas antes de guardar** (RF-LP-06): confira o tipo real
  pelos bytes (não pela extensão nem pelo `Content-Type`), tamanho e dimensões máximas,
  e regrave a imagem (descarta metadados e conteúdo embutido) antes de enviar ao MinIO
  pela porta de armazenamento. Limites de tamanho e dimensão: configuração + pergunta.
  A biblioteca de imagem é dependência nova: justifique e confirme antes de instalar.

- **Prazos e preços de publicação** (RF-LP-02): 24 horas por R$ 15,00, 48 horas por
  R$ 20,00 e 72 horas por R$ 25,00. O Super Admin configura os preços da landing
  (RF-ADM-01), então esses valores são os iniciais e o preço vigente vem da
  configuração, gravado na landing no ato da publicação.

- **Cobrança na carteira no ato da publicação** (RF-LP-02), na mesma transação que muda a
  landing para publicada, com `Idempotency-Key` e bloqueio da carteira. Saldo
  insuficiente recusa e diz quanto falta (RF-CAR-08). Os tipos de lançamento a usar
  seguem a skill `carteira-financeiro` (proposta de `RESERVA` + `CAPTURA`, a confirmar
  na spec).

- **Publicação em subdomínio de `lp.cronn.dev`** (RF-LP-03), com nome gerado ou
  validado por padrão estrito (minúsculas, dígitos, hífen), único e sem nomes
  reservados. Respostas da landing levam CSP estrita e não compartilham cookie com o
  app (ADR-011).

- **Forma de servir está em aberto:**
  `[NECESSITA CLARIFICAÇÃO: forma de servir as landings de verificação — renderização
  pela API ou publicação estática no MinIO (ADR-011)]`. Não escolha; pergunte antes de
  implementar a publicação. Modele o domínio (landing, prazo, estado) de forma que a
  decisão fique na infraestrutura, atrás de uma porta `PublicadorLandingPorta`.

  ```typescript
  export interface PublicadorLandingPorta {
    publicar(landing: LandingPublicavel): Promise<void>;
    retirar(landingId: string): Promise<void>;
  }
  ```

- **Retirada automática ao vencer** (RF-LP-04): ao publicar, agende um job atrasado
  (`jobId` derivado do id da landing) para a data de expiração; uma varredura periódica
  cobre jobs perdidos. A retirada é idempotente. Avise o cliente perto do vencimento
  (RF-NOT-02); a antecedência do aviso não está no PRD: configuração + pergunta.

- **Renovação está em aberto:**
  `[NECESSITA CLARIFICAÇÃO: o cliente pode renovar o prazo de uma landing publicada? A
  análise da Meta pode passar de 72 horas.]`. Não implemente renovação sem decisão.

- **Textos padrão de Política de Privacidade e Termos de Uso** com os dados da empresa,
  editáveis pelo cliente (RF-LP-07); a edição continua sendo texto, nunca HTML.
- **Aviso de que a landing não garante aprovação pela Meta** (RF-LP-08): a API expõe a
  confirmação desse aviso na publicação, e o app o exibe.
- **Domínio próprio do cliente está fora do escopo**; não crie campo para isso.
- **Testes:** esquemas recusando HTML e campo extra; imagem com extensão falsa recusada;
  cobrança e publicação atômicas; retirada repetida sem erro.

## Anti-padrões (não faça)

- Renderizar conteúdo do cliente como HTML.

  ```typescript
  // errado: XSS e phishing em domínio da Cronn
  return `<section>${landing.textoInstitucional}</section>`;
  ```

- Servir a landing no mesmo domínio do app ou com o cookie de sessão acessível.
- Confiar na extensão ou no `Content-Type` do upload; guardar a imagem original sem
  regravar.
- Preço da landing fixo no código em vez da configuração do Super Admin.
- Cobrar antes e publicar depois em transações separadas.
- Escolher sozinho entre renderização pela API e estático no MinIO, ou inventar regra de
  renovação.

## Referências

- PRD do produto: `../wabazsms-docs/prd.md` — RF-LP-01 a RF-LP-09, RF-ADM-01,
  RF-AUT-06, RF-CAR-08, RF-NOT-02, ADR-011, HU06, Escopo (domínio próprio fora),
  Questões em aberto, Riscos.
- PRD técnico: `.spec/prd.md` — Questões em aberto (forma de servir).
- Guia: `../wabazsms-docs/guias/integracoes/minio.md`.
- Skills relacionadas: `carteira-financeiro`, `seguranca`, `filas-tarefas`,
  `logs-erros`.
