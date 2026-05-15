import { prisma } from '../../lib/prisma';
import { TemplateCategory } from '@prisma/client';

export async function listTemplates(organizationId: string, status?: string) {
  return prisma.messageTemplate.findMany({
    where: {
      organizationId,
      ...(status && { status: status as never }),
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createTemplate(
  organizationId: string,
  data: {
    name: string;
    language: string;
    category: TemplateCategory;
    components: unknown[];
    previewText?: string;
  },
) {
  return prisma.messageTemplate.create({
    data: {
      organizationId,
      name: data.name,
      language: data.language,
      category: data.category,
      components: data.components as never,
      previewText: data.previewText,
      status: 'PENDING',
    },
  });
}

export async function updateTemplate(
  id: string,
  organizationId: string,
  data: { components?: unknown[]; previewText?: string; waTemplateId?: string; status?: string },
) {
  return prisma.messageTemplate.updateMany({
    where: { id, organizationId },
    data: {
      ...(data.components && { components: data.components as never }),
      ...(data.previewText !== undefined && { previewText: data.previewText }),
      ...(data.waTemplateId && { waTemplateId: data.waTemplateId }),
      ...(data.status && { status: data.status as never }),
    },
  });
}

export async function deleteTemplate(id: string, organizationId: string) {
  return prisma.messageTemplate.deleteMany({ where: { id, organizationId } });
}
