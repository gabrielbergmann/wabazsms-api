/** Contexto que amarra o texto cifrado ao job dono dele (`Cifrador`). */
export function contextoCifraEmail(idTarefa: string): string {
  return `email:${idTarefa}`;
}

/** `email-<modelo>-<idDoAssunto>`: repetir o mesmo envio não duplica o job. */
export function idTarefaEmail(modelo: string, idAssunto: string): string {
  return `email-${modelo}-${idAssunto}`;
}
