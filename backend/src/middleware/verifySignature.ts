import { createHmac } from 'crypto';
import { Request, Response, NextFunction } from 'express';

export function verifyHubSpotSignature(req: Request, res: Response, next: NextFunction) {
  const signature = req.headers['x-hubspot-signature-v3'] as string | undefined;
  const timestamp = req.headers['x-hubspot-request-timestamp'] as string | undefined;
  const clientSecret = process.env.HUBSPOT_CLIENT_SECRET;

  if (!signature || !timestamp || !clientSecret) {
    res.status(401).json({ error: 'Missing signature headers' });
    return;
  }

  // Reject requests older than 5 minutes
  if (Math.abs(Date.now() - parseInt(timestamp, 10)) > 300_000) {
    res.status(401).json({ error: 'Request timestamp expired' });
    return;
  }

  const rawBody = JSON.stringify(req.body);
  const source = `${req.method}${req.protocol}://${req.get('host')}${req.originalUrl}${rawBody}${timestamp}`;
  const expected = createHmac('sha256', clientSecret).update(source).digest('base64');

  if (expected !== signature) {
    res.status(401).json({ error: 'Invalid signature' });
    return;
  }

  next();
}
