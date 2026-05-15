import { Router } from 'express';
import axios from 'axios';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { encrypt } from '../../lib/encryption';
import { requireAuth } from '../../middleware/auth.middleware';
import { getHubSpotContact, getHubSpotDeals } from './hubspot.service';

export const hubspotRouter = Router();

// OAuth initiation
hubspotRouter.get('/connect', requireAuth, (req, res) => {
  const state = Buffer.from(JSON.stringify({ organizationId: req.auth.organizationId })).toString('base64');
  const params = new URLSearchParams({
    client_id: env.HUBSPOT_CLIENT_ID,
    redirect_uri: env.HUBSPOT_REDIRECT_URI,
    scope: 'crm.objects.contacts.read crm.objects.contacts.write crm.objects.deals.read crm.objects.notes.write',
    state,
  });
  res.redirect(`https://app.hubspot.com/oauth/authorize?${params}`);
});

// OAuth callback
hubspotRouter.get('/callback', async (req, res) => {
  const { code, state, error } = req.query as Record<string, string>;

  if (error) {
    res.redirect(`${env.DASHBOARD_URL}/settings?error=hubspot_auth_failed`);
    return;
  }

  let organizationId: string;
  try {
    ({ organizationId } = JSON.parse(Buffer.from(state, 'base64').toString('utf8')));
  } catch {
    res.status(400).json({ error: 'Invalid state' });
    return;
  }

  const tokenRes = await axios.post<{
    access_token: string;
    refresh_token: string;
    expires_in: number;
    hub_id: number;
    token_type: string;
    scope: string;
  }>(
    'https://api.hubapi.com/oauth/v1/token',
    new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: env.HUBSPOT_CLIENT_ID,
      client_secret: env.HUBSPOT_CLIENT_SECRET,
      redirect_uri: env.HUBSPOT_REDIRECT_URI,
      code,
    }),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
  );

  await prisma.hubSpotConnection.upsert({
    where: { organizationId },
    create: {
      organizationId,
      portalId: String(tokenRes.data.hub_id),
      accessToken: encrypt(tokenRes.data.access_token),
      refreshToken: encrypt(tokenRes.data.refresh_token),
      expiresAt: new Date(Date.now() + tokenRes.data.expires_in * 1000 - 60_000),
      scopes: tokenRes.data.scope.split(' '),
    },
    update: {
      portalId: String(tokenRes.data.hub_id),
      accessToken: encrypt(tokenRes.data.access_token),
      refreshToken: encrypt(tokenRes.data.refresh_token),
      expiresAt: new Date(Date.now() + tokenRes.data.expires_in * 1000 - 60_000),
      scopes: tokenRes.data.scope.split(' '),
    },
  });

  res.redirect(`${env.DASHBOARD_URL}/settings?connected=hubspot`);
});

hubspotRouter.get('/status', requireAuth, async (req, res) => {
  const conn = await prisma.hubSpotConnection.findUnique({
    where: { organizationId: req.auth.organizationId },
    select: { portalId: true, scopes: true, createdAt: true },
  });
  res.json({ connected: !!conn, connection: conn });
});

hubspotRouter.delete('/disconnect', requireAuth, async (req, res) => {
  await prisma.hubSpotConnection.deleteMany({
    where: { organizationId: req.auth.organizationId },
  });
  res.json({ success: true });
});

hubspotRouter.get('/contacts/:id', requireAuth, async (req, res) => {
  const contact = await getHubSpotContact(req.auth.organizationId, req.params.id);
  if (!contact) {
    res.status(404).json({ error: 'Contact not found or HubSpot not connected' });
    return;
  }
  res.json(contact);
});

hubspotRouter.get('/contacts/:id/deals', requireAuth, async (req, res) => {
  const deals = await getHubSpotDeals(req.auth.organizationId, req.params.id);
  res.json(deals);
});
