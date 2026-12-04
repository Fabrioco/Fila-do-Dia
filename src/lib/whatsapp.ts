import { Linking } from 'react-native';

import { whatsappChatUrl, whatsappUrl } from '@/lib/messages';

export async function openWhatsApp(phone: string, text: string): Promise<void> {
  await Linking.openURL(whatsappUrl(phone, text));
}

export async function openWhatsAppChat(phone: string): Promise<void> {
  await Linking.openURL(whatsappChatUrl(phone));
}
