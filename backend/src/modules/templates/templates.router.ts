import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { listTemplates, createTemplate, updateTemplate, deleteTemplate } from './templates.service';
import { TemplateCategory } from '@prisma/client';

export const templatesRouter = Router();

templatesRouter.use(requireAuth);

// ─── List ─────────────────────────────────────────────────────────────────────

const listQuerySchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'PAUSED', 'DELETED']).optional(),
});

templatesRouter.get('/', validate(listQuerySchema, 'query'), async (req, res) => {
  const templates = await listTemplates(req.auth.organizationId, req.query.status as string);
  res.json(templates);
});

// ─── Create ───────────────────────────────────────────────────────────────────

const createSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(512)
    .regex(/^[a-z0-9_]+$/, 'Only lowercase letters, numbers, and underscores allowed'),
  language: z.string().default('en_US'),
  category: z.nativeEnum(TemplateCategory),
  components: z.array(z.unknown()),
  previewText: z.string().max(512).optional(),
});

templatesRouter.post(
  '/',
  requireRole('OWNER', 'ADMIN'),
  validate(createSchema),
  async (req, res) => {
    try {
      const template = await createTemplate(req.auth.organizationId, req.body);
      res.status(201).json(template);
    } catch {
      res.status(409).json({ error: 'Template with this name and language already exists' });
    }
  },
);

// ─── Update ───────────────────────────────────────────────────────────────────

const updateSchema = z.object({
  components: z.array(z.unknown()).optional(),
  previewText: z.string().max(512).optional(),
  waTemplateId: z.string().optional(),
  rejectionReason: z.string().optional(),
  variableCount: z.number().int().min(0).optional(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'PAUSED', 'DELETED']).optional(),
});

templatesRouter.patch(
  '/:id',
  requireRole('OWNER', 'ADMIN'),
  validate(updateSchema),
  async (req, res) => {
    const result = await updateTemplate(req.params.id, req.auth.organizationId, req.body);
    if (result.count === 0) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }
    res.json({ success: true });
  },
);

// ─── Delete ───────────────────────────────────────────────────────────────────

templatesRouter.delete('/:id', requireRole('OWNER', 'ADMIN'), async (req, res) => {
  const result = await deleteTemplate(req.params.id, req.auth.organizationId);
  if (result.count === 0) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }
  res.status(204).send();
});
