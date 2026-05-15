'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Header } from '../../../components/layout/Header';
import { Button } from '../../../components/ui/Button';
import { TemplateCard } from '../../../components/templates/TemplateCard';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Modal } from '../../../components/ui/Modal';
import { Input } from '../../../components/ui/Input';
import { templatesApi } from '../../../lib/api';
import { useMutation, useQueryClient } from '@tanstack/react-query';

const TEMPLATE_CATEGORIES = ['MARKETING', 'UTILITY', 'AUTHENTICATION'] as const;
const STATUS_FILTERS = ['All', 'APPROVED', 'PENDING', 'REJECTED'] as const;

export default function TemplatesPage() {
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: '',
    language: 'en_US',
    category: 'UTILITY' as typeof TEMPLATE_CATEGORIES[number],
    previewText: '',
  });

  const qc = useQueryClient();
  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['templates', statusFilter],
    queryFn: () => templatesApi.list(statusFilter !== 'All' ? statusFilter : undefined),
  });

  const { mutate: createTemplate, isPending: creating } = useMutation({
    mutationFn: () =>
      templatesApi.create({
        name: form.name,
        language: form.language,
        category: form.category,
        components: [],
        previewText: form.previewText || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['templates'] });
      setShowCreate(false);
      setForm({ name: '', language: 'en_US', category: 'UTILITY', previewText: '' });
    },
  });

  return (
    <div className="flex flex-col h-full">
      <Header
        title="Message Templates"
        actions={
          <Button onClick={() => setShowCreate(true)} size="sm">
            <Plus className="w-4 h-4" />
            New Template
          </Button>
        }
      />

      <div className="flex-1 overflow-y-auto p-6">
        {/* Status filter */}
        <div className="flex items-center gap-2 mb-6">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                statusFilter === s
                  ? 'bg-brand-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-40 rounded-xl" />
            ))}
          </div>
        ) : templates.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <p className="font-medium">No templates found</p>
            <p className="text-sm mt-1">Create your first message template above</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {templates.map((t) => (
              <TemplateCard key={t.id} template={t} />
            ))}
          </div>
        )}
      </div>

      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create Template"
        description="Templates must be approved by WhatsApp before use."
      >
        <form
          onSubmit={(e) => { e.preventDefault(); createTemplate(); }}
          className="space-y-4"
        >
          <Input
            label="Template name"
            placeholder="order_confirmation"
            hint="Lowercase, numbers, underscores only"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">Language</label>
              <select
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                value={form.language}
                onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
              >
                <option value="en_US">English (US)</option>
                <option value="es">Spanish</option>
                <option value="pt_BR">Portuguese (BR)</option>
                <option value="fr">French</option>
                <option value="de">German</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">Category</label>
              <select
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as typeof TEMPLATE_CATEGORIES[number] }))}
              >
                {TEMPLATE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <Input
            label="Preview text"
            placeholder="This template sends an order confirmation…"
            value={form.previewText}
            onChange={(e) => setForm((f) => ({ ...f, previewText: e.target.value }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating} disabled={!form.name}>
              Create Template
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
