import { db } from '../db/client';

const TOKEN_URL = 'https://api.hubapi.com/oauth/v1/token';

export async function getAccessToken(portalId: number): Promise<string> {
  const result = await db.query<{
    access_token: string;
    refresh_token: string;
    expires_at: Date;
  }>(
    'SELECT access_token, refresh_token, expires_at FROM installs WHERE portal_id = $1 AND uninstalled_at IS NULL',
    [portalId]
  );

  const install = result.rows[0];
  if (!install) throw new Error(`No install found for portal ${portalId}`);

  // Return early if token is valid for at least another minute
  if (new Date(install.expires_at) > new Date(Date.now() + 60_000)) {
    return install.access_token;
  }

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: process.env.HUBSPOT_CLIENT_ID!,
      client_secret: process.env.HUBSPOT_CLIENT_SECRET!,
      refresh_token: install.refresh_token,
    }),
  });

  if (!res.ok) throw new Error(`Token refresh failed for portal ${portalId}: ${await res.text()}`);

  const tokens = await res.json() as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
  };

  const expiresAt = new Date(Date.now() + tokens.expires_in * 1000);
  await db.query(
    'UPDATE installs SET access_token = $1, refresh_token = $2, expires_at = $3 WHERE portal_id = $4',
    [tokens.access_token, tokens.refresh_token, expiresAt, portalId]
  );

  return tokens.access_token;
}

export async function hubspotPost(portalId: number, path: string, body: unknown): Promise<unknown> {
  const token = await getAccessToken(portalId);
  const res = await fetch(`https://api.hubapi.com${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`HubSpot API error ${res.status} on ${path}: ${await res.text()}`);
  }

  return res.json();
}
