import axios from 'axios';
import { prisma } from '../../lib/prisma';
import { decrypt, encrypt } from '../../lib/encryption';
import { logger } from '../../lib/logger';

const HUBSPOT_API = 'https://api.hubapi.com';

async function getAccessToken(organizationId: string): Promise<string | null> {
  const conn = await prisma.hubSpotConnection.findUnique({ where: { organizationId } });
  if (!conn) return null;

  if (conn.expiresAt > new Date()) {
    return decrypt(conn.accessToken);
  }

  return refreshAccessToken(organizationId, conn.refreshToken);
}

async function refreshAccessToken(organizationId: string, encryptedRefreshToken: string): Promise<string> {
  const refreshToken = decrypt(encryptedRefreshToken);
  const { data } = await axios.post<{ access_token: string; refresh_token: string; expires_in: number }>(
    'https://api.hubapi.com/oauth/v1/token',
    new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: process.env.HUBSPOT_CLIENT_ID!,
      client_secret: process.env.HUBSPOT_CLIENT_SECRET!,
      refresh_token: refreshToken,
    }),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
  );

  await prisma.hubSpotConnection.update({
    where: { organizationId },
    data: {
      accessToken: encrypt(data.access_token),
      refreshToken: encrypt(data.refresh_token),
      expiresAt: new Date(Date.now() + data.expires_in * 1000 - 60_000),
    },
  });

  return data.access_token;
}

export async function syncContactToHubSpot(
  organizationId: string,
  phone: string,
  name?: string,
): Promise<string | null> {
  const token = await getAccessToken(organizationId);
  if (!token) return null;

  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  try {
    const searchRes = await axios.post(
      `${HUBSPOT_API}/crm/v3/objects/contacts/search`,
      {
        filterGroups: [{
          filters: [{ propertyName: 'phone', operator: 'EQ', value: phone }],
        }],
        properties: ['hs_object_id', 'firstname', 'lastname', 'phone'],
        limit: 1,
      },
      { headers },
    );

    if (searchRes.data.total > 0) {
      const contactId = searchRes.data.results[0].id;
      const conversation = await prisma.conversation.findFirst({
        where: { organizationId, contactPhone: phone },
      });
      if (conversation && !conversation.hubspotContactId) {
        await prisma.conversation.update({
          where: { id: conversation.id },
          data: { hubspotContactId: contactId },
        });
      }
      return contactId;
    }

    const nameParts = name?.split(' ') ?? [];
    const createRes = await axios.post(
      `${HUBSPOT_API}/crm/v3/objects/contacts`,
      {
        properties: {
          phone,
          firstname: nameParts[0] ?? 'Unknown',
          lastname: nameParts.slice(1).join(' ') || undefined,
          hs_whatsapp_phone_number: phone,
        },
      },
      { headers },
    );

    const newContactId = createRes.data.id;
    const conversation = await prisma.conversation.findFirst({
      where: { organizationId, contactPhone: phone },
    });
    if (conversation) {
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { hubspotContactId: newContactId },
      });
    }
    return newContactId;
  } catch (err) {
    logger.error('HubSpot contact sync failed', { err: String(err), phone });
    return null;
  }
}

export async function createHubSpotNote(
  organizationId: string,
  phone: string,
  content: string,
): Promise<string | null> {
  const token = await getAccessToken(organizationId);
  if (!token) return null;

  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  const contactId = await syncContactToHubSpot(organizationId, phone);
  if (!contactId) return null;

  try {
    const res = await axios.post(
      `${HUBSPOT_API}/crm/v3/objects/notes`,
      {
        properties: {
          hs_note_body: content,
          hs_timestamp: new Date().toISOString(),
        },
        associations: [{
          to: { id: contactId },
          types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 202 }],
        }],
      },
      { headers },
    );
    return res.data.id;
  } catch (err) {
    logger.error('HubSpot note creation failed', { err: String(err) });
    return null;
  }
}

export async function getHubSpotContact(organizationId: string, contactId: string) {
  const token = await getAccessToken(organizationId);
  if (!token) return null;

  const { data } = await axios.get(
    `${HUBSPOT_API}/crm/v3/objects/contacts/${contactId}`,
    {
      params: { properties: 'firstname,lastname,email,phone,company,lifecyclestage' },
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  return data;
}

export async function getHubSpotDeals(organizationId: string, contactId: string) {
  const token = await getAccessToken(organizationId);
  if (!token) return [];

  const { data } = await axios.get(
    `${HUBSPOT_API}/crm/v3/objects/contacts/${contactId}/associations/deals`,
    { headers: { Authorization: `Bearer ${token}` } },
  );

  if (!data.results?.length) return [];

  const dealIds = data.results.map((r: { id: string }) => r.id);
  const deals = await Promise.all(
    dealIds.map((id: string) =>
      axios
        .get(`${HUBSPOT_API}/crm/v3/objects/deals/${id}`, {
          params: { properties: 'dealname,amount,dealstage,closedate' },
          headers: { Authorization: `Bearer ${token}` },
        })
        .then((r) => r.data),
    ),
  );
  return deals;
}
