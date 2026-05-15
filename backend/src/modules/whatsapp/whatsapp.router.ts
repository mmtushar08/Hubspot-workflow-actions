import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { rateLimit } from '../../middleware/rateLimit.middleware';
import { prisma } from '../../lib/prisma';
import { encrypt } from '../../lib/encryption';
import { verifyWebhook, handleWebhookEvent } from './whatsapp.webhook';

export const whatsappRouter = Router();

// Webhook endpoints (no auth)
whatsappRouter.get('/webhook', verifyWebhook);
whatsappRouter.post('/webhook', handleWebhookEvent);

// Account management
whatsappRouter.get('/accounts', requireAuth, async (req, res) => {
  const accounts = await prisma.whatsAppAccount.findMany({
    where: { organizationId: req.auth.organizationId },
    select: {
      id: true,
      phoneNumberId: true,
      phoneNumber: true,
      displayName: true,
      status: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(accounts);
});

const connectAccountSchema = z.object({
  phoneNumberId: z.string().min(1),
  wabaId: z.string().min(1),
  phoneNumber: z.string().min(1),
  displayName: z.string().min(1),
  accessToken: z.string().min(1),
  webhookSecret: z.string().min(1),
});

whatsappRouter.post(
  '/accounts',
  requireAuth,
  rateLimit(5, 60_000),
  validate(connectAccountSchema),
  async (req, res) => {
    const { phoneNumberId, wabaId, phoneNumber, displayName, accessToken, webhookSecret } = req.body;

    const existing = await prisma.whatsAppAccount.findUnique({ where: { phoneNumberId } });
    if (existing) {
      res.status(409).json({ error: 'Phone number already connected' });
      return;
    }

    const account = await prisma.whatsAppAccount.create({
      data: {
        organizationId: req.auth.organizationId,
        phoneNumberId,
        wabaId,
        phoneNumber,
        displayName,
        accessToken: encrypt(accessToken),
        webhookSecret: encrypt(webhookSecret),
      },
      select: { id: true, phoneNumberId: true, phoneNumber: true, displayName: true, status: true },
    });

    res.status(201).json(account);
  },
);

whatsappRouter.delete('/accounts/:id', requireAuth, async (req, res) => {
  const account = await prisma.whatsAppAccount.findFirst({
    where: { id: req.params.id, organizationId: req.auth.organizationId },
  });
  if (!account) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  await prisma.whatsAppAccount.delete({ where: { id: account.id } });
  res.status(204).send();
});
