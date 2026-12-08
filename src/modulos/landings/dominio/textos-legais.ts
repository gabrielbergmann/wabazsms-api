/**
 * Textos padrão de Política de Privacidade e Termos de Uso (RF07, RF-LP-07), copiados do
 * protótipo. Texto de produto, RASCUNHO para revisão jurídica (como no DP-07): mudar aqui
 * muda só o que é oferecido a landings novas; o que o cliente salvou fica como está.
 */
export interface TextosLegais {
  politicaPrivacidade: string;
  termosUso: string;
}

const NOME_PADRAO = 'nossa empresa';

export function textosLegaisPadrao(nomeEmpresa: string): TextosLegais {
  const nome = nomeEmpresa.trim() === '' ? NOME_PADRAO : nomeEmpresa.trim();
  return {
    politicaPrivacidade:
      `A ${nome} respeita a sua privacidade. Coletamos apenas os dados necessários para atender ` +
      'solicitações, prestar serviços e cumprir obrigações legais, como nome, e-mail e telefone.' +
      '\n\nOs dados não são vendidos a terceiros e podem ser compartilhados somente com parceiros ' +
      'essenciais à operação ou quando exigido por lei. Você pode solicitar acesso, correção ou ' +
      'exclusão dos seus dados a qualquer momento pelos canais de contato desta página, conforme ' +
      'a LGPD (Lei nº 13.709/2018).',
    termosUso:
      `Ao utilizar este site e os serviços da ${nome}, você concorda com estes termos. As ` +
      'informações publicadas têm caráter institucional e podem ser atualizadas sem aviso prévio.' +
      '\n\nO uso dos nossos canais de atendimento deve respeitar a legislação vigente. Condições ' +
      'comerciais, prazos e valores são definidos em proposta ou contrato específico entre as ' +
      'partes.',
  };
}
