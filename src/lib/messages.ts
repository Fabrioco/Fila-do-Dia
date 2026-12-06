import { TOUCH_LABEL, type Lead, type TouchType } from '../types/index.ts';
import { waPhone } from './phone.ts';

type MessageLead = Pick<Lead, 'nome' | 'bairro' | 'cidade' | 'nota' | 'avaliacoes'>;

export type MessageVariant = {
  id: string;
  label: string;
  text: string;
  /** Só deve ser enviada se a prévia do cardápio já foi montada. */
  requiresPreview?: boolean;
};

const SENDER_NAME = 'Fabrício';
const SENDER_CITY = 'Monte Mor';

/** Oferta curta: para mensagem fria, sem falar de preço. */
export const KIT_SHORT = '14 dias grátis, sem cartão';
/** Oferta completa: o preço entra só no dia 7 (FU2). */
export const KIT_FULL =
  'R$ 29,90/mês, 14 dias grátis sem cartão, sem fidelidade e sem taxa por pedido';

const VARIANT_LABELS: Record<TouchType, Record<string, string>> = {
  m1: {
    conversa: 'Conversa',
    'abertura-curta': 'Abertura curta',
    previa: 'Prévia',
    'elogio-nota': 'Elogio à nota',
  },
  fu1: { retomada: 'Retomada' },
  fu2: { 'teste-preco': 'Teste e preço' },
};

export function messageVariantLabel(
  type: TouchType,
  variantId: string | null | undefined,
): string | null {
  if (!variantId) return null;
  if (variantId === 'meta-ai') return 'Meta AI';
  return VARIANT_LABELS[type]?.[variantId] ?? variantId;
}

function ratingShort(lead: MessageLead): string | null {
  if (lead.nota == null) return null;
  return `${lead.nota.toFixed(1).replace('.', ',')} de avaliação`;
}

function formatCount(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function ratingLine(lead: MessageLead): string | null {
  if (lead.nota == null) return null;

  const nota = lead.nota.toFixed(1).replace('.', ',');
  if (lead.avaliacoes > 0) {
    const label = lead.avaliacoes === 1 ? 'avaliação' : 'avaliações';
    return `${nota} no Google com ${formatCount(lead.avaliacoes)} ${label}`;
  }

  return `${nota} no Google`;
}

function normalizeCity(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

/** "de Monte Mor" só quando o lead é de lá; nos outros casos, "aqui da região". */
function senderOrigin(lead: MessageLead): string {
  return normalizeCity(lead.cidade) === normalizeCity(SENDER_CITY)
    ? `de ${SENDER_CITY}`
    : 'aqui da região';
}

function atPlace(lead: MessageLead): string {
  if (lead.bairro?.trim()) return `no ${lead.bairro.trim()}`;
  if (lead.cidade?.trim()) return `em ${lead.cidade.trim()}`;
  return 'na sua região';
}

/**
 * Mensagens geradas localmente a partir dos dados públicos do lead.
 *
 * Fatos permitidos: link próprio por cliente, cliente monta o pedido, pedido
 * chega organizado para a cozinha, sem comissão por pedido, cardápio em 10 min,
 * 14 dias grátis sem cartão, sem fidelidade e sem taxa por pedido. Preço só no FU2.
 *
 * Proibido: prometer Pix online, citar iFood ou percentual de comissão, afirmar
 * que a prévia já foi montada.
 */
export function buildMessageVariants(lead: MessageLead, type: TouchType): MessageVariant[] {
  const nome = lead.nome?.trim() || 'seu negócio';
  const nota = ratingShort(lead);
  const rating = ratingLine(lead);
  const origin = senderOrigin(lead);

  if (type === 'm1') {
    return [
      {
        id: 'conversa',
        label: 'Conversa',
        text: [
          `Oi, tudo bem? Aqui é o ${SENDER_NAME}, ${origin}.`,
          `Vi a ${nome} ${atPlace(lead)}${nota ? `, com ${nota}` : ''}.`,
          'Pergunta rápida: vocês recebem os pedidos pelo WhatsApp?',
          'Montei o OrderFlow, um cardápio digital com link próprio: o cliente monta o pedido e chega organizado na cozinha, sem comissão por pedido.',
          'Posso te mostrar como ficaria o de vocês? Se não for o momento, é só me avisar.',
        ].join('\n'),
      },
      {
        id: 'abertura-curta',
        label: 'Abertura curta',
        text: `Oi, tudo bem? Aqui é o ${SENDER_NAME}, ${origin}. Esse é o WhatsApp da ${nome}? Tenho uma ideia para organizar os pedidos de vocês e queria te explicar em 1 minuto. Se não for o momento, é só me avisar.`,
      },
      {
        id: 'previa',
        label: 'Prévia',
        requiresPreview: true,
        text: `Oi, tudo bem? ${SENDER_NAME} aqui. Montei uma prévia de como o cardápio digital da ${nome} poderia ficar, só para você ver. Posso te mandar? Sem compromisso.`,
      },
      {
        id: 'elogio-nota',
        label: 'Elogio à nota',
        text: [
          `Oi, ${nome}! Tudo bem? ${SENDER_NAME} aqui.`,
          rating
            ? `Vi que vocês estão com ${nota} no Google — parabéns pelo atendimento.`
            : 'Vi o trabalho de vocês no Google.',
          'Montei o OrderFlow, um cardápio digital com link próprio: o cliente monta o pedido e chega organizado na cozinha, sem comissão por pedido.',
          'Posso te mostrar como ficaria o de vocês? Se não for o momento, é só me avisar.',
        ].join('\n'),
      },
    ];
  }

  if (type === 'fu1') {
    return [
      {
        id: 'retomada',
        label: 'Retomada',
        text: `Oi, ${nome}! ${SENDER_NAME} de novo, só passando para saber se você viu minha mensagem. Posso montar uma prévia do cardápio de vocês para você ver como fica? É rápido e sem compromisso.`,
      },
    ];
  }

  return [
    {
      id: 'teste-preco',
      label: 'Teste e preço',
      text: `Oi, ${nome}! Última mensagem, prometo. Libero 14 dias grátis do OrderFlow para vocês testarem, sem cartão e sem fidelidade; depois, R$ 29,90/mês. Se fizer sentido, me responde "quero" que eu configuro. Se não for o momento, sem problema!`,
    },
  ];
}

/** Mantém a compatibilidade com os fluxos que só precisam de uma mensagem pronta. */
export function buildMessage(lead: MessageLead, type: TouchType): string {
  return buildMessageVariants(lead, type)[0].text;
}

/**
 * Prompt enviado à Meta AI dentro do WhatsApp. Inclui os dados públicos do lead,
 * o modelo da etapa e as regras do kit para reduzir o risco de promessa falsa.
 */
export function buildMetaAiPrompt(lead: Lead, type: TouchType): string {
  const phone = waPhone(lead.telefone);
  const rating = ratingLine(lead);
  const template = buildMessageVariants(lead, type)[0].text;

  const data = [
    `- Nome: ${lead.nome || 'não informado'}`,
    `- Cidade: ${lead.cidade?.trim() || 'não informada'}`,
    `- Bairro: ${lead.bairro?.trim() || 'não informado'}`,
    `- Telefone do lead (não invente outro): ${phone}`,
    rating ? `- Google: ${rating}` : null,
  ].filter((line): line is string => line !== null);

  const priceRule =
    type === 'fu2'
      ? `- Nesta etapa pode falar do preço: ${KIT_FULL}.`
      : `- NÃO fale de preço nesta etapa. No máximo mencione a oferta curta: ${KIT_SHORT}.`;

  return [
    'Preciso de uma mensagem de prospecção do OrderFlow para o lead abaixo.',
    '',
    'DADOS DO LEAD:',
    ...data,
    '',
    `ETAPA: ${TOUCH_LABEL[type]}`,
    '',
    'MODELO OBRIGATÓRIO (siga a estrutura e o tom; substitua os dados pelos do lead):',
    '"""',
    template,
    '"""',
    '',
    'REGRAS:',
    '- Escreva em português do Brasil, com tom de conversa, próximo e direto.',
    '- Mantenha a estrutura da etapa: na M1, saudação + contexto + pergunta sobre pedidos + apresentação + convite; nos follow-ups, retomada curta.',
    '- Use no máximo 5 parágrafos curtos, como no modelo.',
    '- Se não houver bairro, use a cidade. Se não houver nota, omita a menção à avaliação.',
    '- Fatos que você pode usar: link próprio por cliente, cliente monta o pedido, pedido chega organizado para a cozinha, sem comissão por pedido, cardápio pronto em 10 minutos, 14 dias grátis sem cartão, sem fidelidade e sem taxa por pedido.',
    '- NÃO prometa pagamento online: o Pix online ainda não está disponível. Pode falar de dinheiro, Pix na entrega e cartão na entrega.',
    '- NÃO cite iFood nem percentual de comissão. Diga apenas "sem comissão por pedido".',
    '- NÃO afirme que a prévia do cardápio já foi montada; ofereça montá-la.',
    '- Inclua uma saída educada ("se não for o momento, é só me avisar").',
    priceRule,
    '- Não invente números, clientes, descontos, prazos ou funcionalidades fora dessa lista.',
    '- Para FU1 e FU2, adapte o modelo para uma retomada curta, sem repetir a apresentação inteira.',
    '',
    'RESPONDA EXATAMENTE NESTE FORMATO:',
    'MENSAGEM:',
    '<mensagem pronta>',
    'LINK:',
    `https://wa.me/${phone}?text=<a mesma mensagem codificada para URL>`,
  ].join('\n');
}

/**
 * Extrai a mensagem da resposta da Meta AI. Prefere a seção MENSAGEM;
 * se ela não existir, tenta o parâmetro text= do link wa.me.
 */
export function extractMetaAiMessage(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  const messageBlock = value.match(/MENSAGEM:\s*([\s\S]*?)(?:\n\s*LINK:|$)/i);
  if (messageBlock?.[1]?.trim()) {
    return cleanAiMessage(messageBlock[1]);
  }

  const linkMatch = value.match(/https?:\/\/wa\.me\/\d+\?text=([^\s]+)/i);
  if (linkMatch?.[1]) {
    try {
      const decoded = decodeURIComponent(linkMatch[1].replace(/&amp;/g, '&'));
      if (decoded.trim()) return cleanAiMessage(decoded);
    } catch {
      // Se a URL estiver quebrada, tenta o restante do texto abaixo.
    }
  }

  const withoutLabels = value
    .replace(/^MENSAGEM:\s*/i, '')
    .replace(/\n?\s*LINK:[\s\S]*$/i, '')
    .replace(/https?:\/\/\S+/gi, '');

  return cleanAiMessage(withoutLabels) || null;
}

function cleanAiMessage(value: string): string {
  return value
    .trim()
    .replace(/^["“']+|["”']+$/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(text)}`;
}

export function whatsappChatUrl(phone: string): string {
  return `https://wa.me/${waPhone(phone)}`;
}
