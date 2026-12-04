# AGENTS.md

> Ponteiro raiz para agentes genéricos (Cursor, Codex, Copilot, Windsurf, Gemini).
> Para Claude Code, o equivalente é o `CLAUDE.md`. Não duplique conteúdo aqui.

## Constituição

Siga **integralmente** as regras em [.agents/rules/AGENTS.md](.agents/rules/AGENTS.md)
em qualquer tarefa neste repositório.

## Contexto de produto

Antes de decisões de escopo, consulte:
- PRD técnico deste repositório: [.spec/prd.md](.spec/prd.md)
- PRD do produto: `../wabazsms-docs/prd.md`
- Specs de feature: `.spec/specs/`
- Guias de referência: `../wabazsms-docs/guias/`

## Skills

Carregue as skills de `.agents/skills/` cuja `description` corresponda à tarefa
(domínios e tecnologias). `.claude/skills/` aponta para o mesmo diretório.
