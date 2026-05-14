'use client';

import type { PropertyRequest } from '../app/approvals/page';

const FIELD_LABELS: Record<string, string> = {
  string: 'Text', number: 'Number', date: 'Date',
  enumeration: 'Dropdown', bool: 'Checkbox',
};

export function ApprovalCard({ request: r }: { request: PropertyRequest }) {
  const act = async (action: 'approve' | 'reject') => {
    const adminEmail = prompt(`Enter your email to ${action} this request:`);
    if (!adminEmail?.trim()) return;

    const res = await fetch(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/actions/${action}/${r.id}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail: adminEmail.trim() }),
      }
    );

    if (res.ok) {
      window.location.reload();
    } else {
      const err = await res.json().catch(() => ({ error: 'Unknown error' })) as { error?: string };
      alert(`Failed: ${err.error ?? 'Unknown error'}`);
    }
  };

  return (
    <div style={{
      background: '#fff',
      border: '1px solid #e5e7eb',
      borderRadius: 8,
      padding: '20px 24px',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: 16,
      boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
    }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>{r.property_label}</h3>
          <span style={{
            background: '#fef3c7', color: '#92400e',
            fontSize: 11, fontWeight: 600,
            padding: '2px 8px', borderRadius: 99,
            textTransform: 'uppercase', letterSpacing: '0.05em',
          }}>
            pending
          </span>
        </div>

        <code style={{ background: '#f5f5f5', padding: '3px 8px', borderRadius: 4, fontSize: 13, color: '#333' }}>
          {r.object_type}.{r.property_name}
        </code>

        <dl style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '6px 0', margin: '16px 0 0', fontSize: 14 }}>
          <dt style={{ color: '#666' }}>Type</dt>
          <dd style={{ margin: 0 }}>{FIELD_LABELS[r.property_type] ?? r.property_type} ({r.field_type})</dd>
          <dt style={{ color: '#666' }}>Group</dt>
          <dd style={{ margin: 0 }}><code style={{ fontSize: 13 }}>{r.group_name}</code></dd>
          <dt style={{ color: '#666' }}>Requested by</dt>
          <dd style={{ margin: 0, color: '#555' }}>{r.requested_by}</dd>
          <dt style={{ color: '#666' }}>Requested at</dt>
          <dd style={{ margin: 0, color: '#888' }}>{new Date(r.requested_at).toLocaleString()}</dd>
        </dl>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flexShrink: 0 }}>
        <button
          onClick={() => act('approve')}
          style={{
            background: '#16a34a', color: '#fff',
            border: 'none', borderRadius: 6,
            padding: '9px 20px', cursor: 'pointer',
            fontWeight: 600, fontSize: 14,
          }}
        >
          Approve
        </button>
        <button
          onClick={() => act('reject')}
          style={{
            background: '#fff', color: '#dc2626',
            border: '1px solid #dc2626', borderRadius: 6,
            padding: '9px 20px', cursor: 'pointer',
            fontWeight: 600, fontSize: 14,
          }}
        >
          Reject
        </button>
      </div>
    </div>
  );
}
