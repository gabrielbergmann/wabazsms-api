import { siteValido } from '../../apresentacao/landings.esquemas';
import type { ContatoLanding } from '../../dominio/dados-landing';

// Links da página (RF26): montados só a partir de campos validados na gravação e conferidos de
// novo aqui (defesa em profundidade). Nenhum valor do cliente vira esquema de URL.

const DIGITOS = /^\d{10,13}$/;
const INSTAGRAM = /^[A-Za-z0-9._]{1,30}$/;
const FACEBOOK = /^[A-Za-z0-9.-]{1,80}$/;
const LINKEDIN = /^[A-Za-z0-9-]{1,100}$/;
const EMAIL = /^[^\s@<>"'`]+@[^\s@<>"'`]+$/;

export interface LinkExterno {
  rotulo: string;
  url: string;
}

export function linkWhatsapp(digitos: string | undefined): string | null {
  return digitos !== undefined && DIGITOS.test(digitos) ? `https://wa.me/${digitos}` : null;
}

export function linkTelefone(digitos: string | undefined): string | null {
  return digitos !== undefined && DIGITOS.test(digitos) ? `tel:+${digitos}` : null;
}

export function linkEmail(email: string | undefined): string | null {
  return email !== undefined && EMAIL.test(email) ? `mailto:${email}` : null;
}

/** `+55 (11) 98842-7310` para número brasileiro; senão `+<dígitos>`. */
export function telefoneLegivel(digitos: string): string {
  const brasil = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(digitos);
  if (brasil === null) return `+${digitos}`;
  const [, ddd, inicio, fim] = brasil;
  return `+55 (${String(ddd)}) ${String(inicio)}-${String(fim)}`;
}

/** Redes e site, na ordem do formulário, só os válidos. */
export function linksRedes(contato: ContatoLanding): LinkExterno[] {
  const redes = contato.redesSociais;
  if (redes === undefined) return [];
  const links: LinkExterno[] = [];
  if (redes.instagram !== undefined && INSTAGRAM.test(redes.instagram)) {
    links.push({ rotulo: 'Instagram', url: `https://instagram.com/${redes.instagram}` });
  }
  if (redes.facebook !== undefined && FACEBOOK.test(redes.facebook)) {
    links.push({ rotulo: 'Facebook', url: `https://facebook.com/${redes.facebook}` });
  }
  if (redes.linkedin !== undefined && LINKEDIN.test(redes.linkedin)) {
    links.push({ rotulo: 'LinkedIn', url: `https://www.linkedin.com/company/${redes.linkedin}` });
  }
  if (redes.site !== undefined && siteValido(redes.site)) {
    links.push({ rotulo: 'Site', url: new URL(redes.site).toString() });
  }
  return links;
}
