import { prisma } from '../../lib/prisma';
import { TemplateCategory, TemplateStatus } from '@prisma/client';

export async function listTemplates(organizationId: string, status?: string) {
  return prisma.template.findMany({
    where: {
      organizationId,
      ...(status && { status: status as TemplateStatus }),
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
  return prisma.template.create({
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
  data: {
    components?: unknown[];
    previewText?: string;
    waTemplateId?: string;
    status?: string;
    rejectionReason?: string;
    variableCount?: number;
  },
) {
  return prisma.template.updateMany({
    where: { id, organizationId },
    data: {
      ...(data.components && { components: data.components as never }),
      ...(data.previewText !== undefined && { previewText: data.previewText }),
      ...(data.waTemplateId && { waTemplateId: data.waTemplateId }),
      ...(data.status && { status: data.status as TemplateStatus }),
      ...(data.rejectionReason !== undefined && { rejectionReason: data.rejectionReason }),
      ...(data.variableCount !== undefined && { variableCount: data.variableCount }),
    },
  });
}

export async function deleteTemplate(id: string, organizationId: string) {
  return prisma.template.deleteMany({ where: { id, organizationId } });
}
