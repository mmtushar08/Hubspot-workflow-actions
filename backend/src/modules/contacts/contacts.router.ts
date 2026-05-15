import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { prisma } from '../../lib/prisma';
import { syncContactToHubSpot } from '../hubspot/hubspot.service';

export const contactsRouter = Router();

contactsRouter.use(requireAuth);

const listQuerySchema = z.object({
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

contactsRouter.get('/', validate(listQuerySchema, 'query'), async (req, res) => {
  const { search, page, limit } = req.query as { search?: string; page: string; limit: string };
  const skip = (Number(page) - 1) * Number(limit);

  const where = {
    organizationId: req.auth.organizationId,
    ...(search && {
      OR: [
        { contactPhone: { contains: search as string } },
        { contactName: { contains: search as string, mode: 'insensitive' as const } },
      ],
    }),
  };

  const [rawContacts, total] = await Promise.all([
    prisma.conversation.findMany({
      where,
      select: {
        contactPhone: true,
        contactName: true,
        hubspotContactId: true,
        createdAt: true,
        _count: { select: { messages: true } },
      },
      distinct: ['contactPhone'],
      orderBy: { lastMessageAt: 'desc' },
      skip,
      take: Number(limit),
    }),
    prisma.conversation.count({ where }),
  ]);

  res.json({
    contacts: rawContacts,
    total,
    page: Number(page),
    limit: Number(limit),
    pages: Math.ceil(total / Number(limit)),
  });
});

contactsRouter.post('/:phone/sync-hubspot', async (req, res) => {
  const contactId = await syncContactToHubSpot(
    req.auth.organizationId,
    req.params.phone,
  );
  if (!contactId) {
    res.status(422).json({ error: 'HubSpot sync failed or not connected' });
    return;
  }
  res.json({ hubspotContactId: contactId });
});
