'use client';

import { useState } from 'react';
import { Plus, Zap, ToggleLeft, ToggleRight, Trash2, ChevronDown } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '../../../components/layout/Header';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Skeleton } from '../../../components/ui/Skeleton';
import { automationApi } from '../../../lib/api';
import { AutomationRule } from '../../../types';
import { formatRelativeTime } from '../../../lib/utils';
import { cn } from '../../../lib/utils';

const TRIGGER_LABELS: Record<string, string> = {
  'message.received':        'Message received',
  'conversation.opened':     'Conversation opened',
  'conversation.resolved':   'Conversation resolved',
  'contact.created':         'Contact created',
};

const ACTION_LABELS: Record<string, string> = {
  send_message:        'Send message',
  assign_agent:        'Assign agent',
  update_status:       'Update status',
  add_tag:             'Add tag',
  create_hubspot_note: 'Create HubSpot note',
  webhook:             'Call webhook',
};

function RuleRow({ rule }: { rule: AutomationRule }) {
  const [expanded, setExpanded] = useState(false);
  const qc = useQueryClient();

  const { mutate: toggle, isPending: toggling } = useMutation({
    mutationFn: () => automationApi.update(rule.id, { isActive: !rule.isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['automation'] }),
  });

  const { mutate: remove, isPending: removing } = useMutation({
    mutationFn: () => automationApi.delete(rule.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['automation'] }),
  });

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="flex-shrink-0">
          <div className={cn('w-2 h-2 rounded-full', rule.isActive ? 'bg-green-500' : 'bg-gray-300')} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-medium text-gray-900 text-sm">{rule.name}</p>
            <Badge variant={rule.isActive ? 'success' : 'default'}>
              {rule.isActive ? 'Active' : 'Paused'}
            </Badge>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Trigger: {TRIGGER_LABELS[rule.trigger.type] ?? rule.trigger.type}
            {rule.lastExecutedAt && ` · Last run ${formatRelativeTime(rule.lastExecutedAt)}`}
            {` · ${rule.executionCount} runs`}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => toggle()}
            disabled={toggling}
            className="text-gray-400 hover:text-gray-600 transition-colors"
            title={rule.isActive ? 'Pause rule' : 'Activate rule'}
          >
            {rule.isActive
              ? <ToggleRight className="w-5 h-5 text-brand-600" />
              : <ToggleLeft className="w-5 h-5" />
            }
          </button>
          <button
            onClick={() => remove()}
            disabled={removing}
            className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setExpanded((e) => !e)}
            className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors"
          >
            <ChevronDown className={cn('w-4 h-4 transition-transform', expanded && 'rotate-180')} />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-4 py-3 bg-gray-50 border-t border-gray-100 space-y-3">
          {rule.conditions.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase mb-1.5">Conditions</p>
              <div className="space-y-1">
                {rule.conditions.map((c, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs text-gray-600 bg-white px-2 py-1.5 rounded border border-gray-200">
                    <code className="text-gray-800">{c.field}</code>
                    <span className="text-gray-400">{c.operator}</span>
                    <code className="text-brand-700">{c.value}</code>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase mb-1.5">Actions</p>
            <div className="space-y-1">
              {rule.actions.map((a, i) => (
                <div key={i} className="flex items-center gap-2 text-xs text-gray-600 bg-white px-2 py-1.5 rounded border border-gray-200">
                  <Zap className="w-3 h-3 text-yellow-500" />
                  {ACTION_LABELS[a.type] ?? a.type}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AutomationPage() {
  const { data: rules = [], isLoading } = useQuery({
    queryKey: ['automation'],
    queryFn: automationApi.list,
  });

  return (
    <div className="flex flex-col h-full">
      <Header
        title="Automation Rules"
        actions={
          <Button size="sm">
            <Plus className="w-4 h-4" />
            New Rule
          </Button>
        }
      />

      <div className="flex-1 overflow-y-auto p-6 space-y-3">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))
        ) : rules.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <Zap className="w-12 h-12 mx-auto mb-4 text-gray-200" />
            <p className="font-medium">No automation rules yet</p>
            <p className="text-sm mt-1">Create rules to automate responses and workflows</p>
          </div>
        ) : (
          rules.map((rule) => <RuleRow key={rule.id} rule={rule} />)
        )}
      </div>
    </div>
  );
}
