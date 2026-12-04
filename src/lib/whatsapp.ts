import { Linking } from 'react-native';

import { whatsappChatUrl, whatsappUrl } from '@/lib/messages';

/**
 * Contato da Meta AI no WhatsApp. O número é o mesmo divulgado pela Meta
 * para iniciar uma conversa; pode variar por região e não é uma API oficial.
 */
const META_AI_PHONE = '13135550002';

export async function openWhatsApp(phone: string, text: string): Promise<void> {
  await Linking.openURL(whatsappUrl(phone, text));
}

export async function openWhatsAppChat(phone: string): Promise<void> {
  await Linking.openURL(whatsappChatUrl(phone));
}

export async function openMetaAi(prompt: string): Promise<void> {
  await Linking.openURL(`https://wa.me/${META_AI_PHONE}?text=${encodeURIComponent(prompt)}`);
}
