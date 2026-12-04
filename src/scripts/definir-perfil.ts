import 'reflect-metadata';
import { definirPerfilPorComando } from './definir-perfil.comando';

// Ponto de entrada do `pnpm admin:definir-perfil`; a lógica fica em definir-perfil.comando.ts.
definirPerfilPorComando(process.argv.slice(2), (texto) => process.stderr.write(texto))
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((erro: unknown) => {
    process.stderr.write(`Falha ao definir o perfil: ${String(erro)}\n`);
    process.exitCode = 1;
  });
