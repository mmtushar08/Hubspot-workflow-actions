'use client';

import { Trash2 } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { MessageTemplate } from '../../types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { templatesApi } from '../../lib/api';

interface TemplateCardProps {
  template: MessageTemplate;
}

const categoryColors: Record<string, 'info' | 'success' | 'warning'> = {
  MARKETING:      'info',
  UTILITY:        'success',
  AUTHENTICATION: 'warning',
};

const statusColors: Record<string, 'success' | 'warning' | 'danger'> = {
  APPROVED: 'success',
  PENDING:  'warning',
  REJECTED: 'danger',
};

export function TemplateCard({ template: t }: TemplateCardProps) {
  const qc = useQueryClient();
  const { mutate: deleteTemplate, isPending } = useMutation({
    mutationFn: () => templatesApi.delete(t.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['templates'] }),
  });

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 hover:shadow-sm transition-shadow">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <p className="font-medium text-gray-900 truncate">{t.name}</p>
          <p className="text-xs text-gray-500 mt-0.5">{t.language}</p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Badge variant={categoryColors[t.category] ?? 'default'}>{t.category}</Badge>
          <Badge variant={statusColors[t.status] ?? 'default'}>{t.status}</Badge>
        </div>
      </div>

      {t.previewText && (
        <p className="text-sm text-gray-600 line-clamp-2 mb-3">{t.previewText}</p>
      )}

      <div className="flex items-center justify-between pt-3 border-t border-gray-100">
        <p className="text-xs text-gray-400">
          {new Date(t.createdAt).toLocaleDateString()}
        </p>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => deleteTemplate()}
          loading={isPending}
          className="text-red-500 hover:bg-red-50 hover:text-red-700"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}
