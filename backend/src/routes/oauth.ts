import { Router } from 'express';
import { db } from '../db/client';

const router = Router();

const HUBSPOT_AUTH_URL = 'https://app.hubspot.com/oauth/authorize';
const HUBSPOT_TOKEN_URL = 'https://api.hubapi.com/oauth/v1/token';

const REQUIRED_SCOPES = [
  'crm.schemas.contacts.write',
  'crm.schemas.companies.write',
  'crm.schemas.deals.write',
  'crm.schemas.tickets.write',
  'crm.objects.contacts.read',
  'crm.objects.companies.read',
  'crm.objects.deals.read',
  'automation',
].join(' ');

router.get('/install', (_req, res) => {
  const params = new URLSearchParams({
    client_id: process.env.HUBSPOT_CLIENT_ID!,
    redirect_uri: process.env.HUBSPOT_REDIRECT_URI!,
    scope: REQUIRED_SCOPES,
  });
  res.redirect(`${HUBSPOT_AUTH_URL}?${params}`);
});

router.get('/callback', async (req, res) => {
  const { code } = req.query;
  if (!code || typeof code !== 'string') {
    res.status(400).send('Missing authorization code');
    return;
  }

  const tokenRes = await fetch(HUBSPOT_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: process.env.HUBSPOT_CLIENT_ID!,
      client_secret: process.env.HUBSPOT_CLIENT_SECRET!,
      redirect_uri: process.env.HUBSPOT_REDIRECT_URI!,
      code,
    }),
  });

  if (!tokenRes.ok) {
    console.error('Token exchange failed:', await tokenRes.text());
    res.status(500).send('OAuth token exchange failed');
    return;
  }

  const tokens = await tokenRes.json() as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    hub_id: number;
    hub_domain: string;
  };

  const expiresAt = new Date(Date.now() + tokens.expires_in * 1000);

  await db.query(
    `INSERT INTO installs (portal_id, access_token, refresh_token, expires_at, hub_domain)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (portal_id) DO UPDATE
       SET access_token = $2, refresh_token = $3, expires_at = $4,
           hub_domain = $5, uninstalled_at = NULL`,
    [tokens.hub_id, tokens.access_token, tokens.refresh_token, expiresAt, tokens.hub_domain]
  );

  res.redirect(`${process.env.DASHBOARD_URL}/installed?portal=${tokens.hub_id}`);
});

export { router as oauthRouter };
