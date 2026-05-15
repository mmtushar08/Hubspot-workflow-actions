import axios from 'axios';
import { env } from '../../config/env';
import { decrypt } from '../../lib/encryption';
import { logger } from '../../lib/logger';
import { WASendMessage, WASendResponse } from './whatsapp.types';

const api = axios.create({ baseURL: env.WHATSAPP_API_URL });

export async function sendWhatsAppMessage(
  phoneNumberId: string,
  encryptedAccessToken: string,
  message: WASendMessage,
): Promise<WASendResponse> {
  const accessToken = decrypt(encryptedAccessToken);

  try {
    const { data } = await api.post<WASendResponse>(
      `/${phoneNumberId}/messages`,
      message,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    return data;
  } catch (err) {
    if (axios.isAxiosError(err)) {
      logger.error('WhatsApp API error', {
        status: err.response?.status,
        data: err.response?.data,
      });
      throw new Error(err.response?.data?.error?.message ?? 'WhatsApp API error');
    }
    throw err;
  }
}

export async function markMessageRead(
  phoneNumberId: string,
  encryptedAccessToken: string,
  messageId: string,
): Promise<void> {
  const accessToken = decrypt(encryptedAccessToken);
  await api.post(
    `/${phoneNumberId}/messages`,
    { messaging_product: 'whatsapp', status: 'read', message_id: messageId },
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
}

export async function downloadMedia(
  mediaId: string,
  encryptedAccessToken: string,
): Promise<{ url: string; mimeType: string }> {
  const accessToken = decrypt(encryptedAccessToken);
  const { data } = await api.get<{ url: string; mime_type: string }>(
    `/${mediaId}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  return { url: data.url, mimeType: data.mime_type };
}
