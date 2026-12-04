import { describe, expect, it } from '@jest/globals';
import { z } from 'zod';
import { ErroValidacao } from '../../dominio/erro-dominio';
import { campoDoProblema, criarPipeValidacao } from './pipe-validacao';

const esquema = z.object({
  nivel: z.enum(['bronze', 'silver', 'gold']),
  itens: z.array(z.object({ nome: z.string().min(1) })),
});

describe('pipe de validacao', () => {
  const pipe = criarPipeValidacao();

  it('devolve o valor validado', async () => {
    const corpo = { nivel: 'gold', itens: [{ nome: 'a' }] };
    await expect(pipe.transform(corpo, { type: 'body', schema: esquema })).resolves.toEqual(corpo);
  });

  it('lanca ErroValidacao com campo e mensagem em portugues, sem ecoar o valor', async () => {
    const erro: unknown = await pipe
      .transform(
        { nivel: 'platina-secreta', itens: [{ nome: '' }] },
        { type: 'body', schema: esquema },
      )
      .catch((falha: unknown) => falha);

    expect(erro).toBeInstanceOf(ErroValidacao);
    const erros = erro instanceof ErroValidacao ? erro.erros : [];
    expect(erros.map((item) => item.campo)).toEqual(['nivel', 'itens.0.nome']);
    expect(erros[0]?.mensagem).toMatch(/inválid/i);
    expect(JSON.stringify(erros)).not.toContain('platina-secreta');
  });

  it('monta o campo com segmentos de objeto e simbolos', () => {
    expect(campoDoProblema({ message: 'x', path: [{ key: 'a' }, 0, Symbol('b')] })).toBe('a.0.b');
    expect(campoDoProblema({ message: 'x' })).toBe('');
  });
});
