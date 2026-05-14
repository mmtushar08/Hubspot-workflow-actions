type AuditEntry = {
  id: string;
  portal_id: number;
  object_type: string;
  property_name: string;
  action: string;
  actor: string;
  occurred_at: string;
};

async function getAuditLog(portalId: string): Promise<AuditEntry[]> {
  const res = await fetch(
    `${process.env.BACKEND_URL}/actions/audit?portalId=${portalId}&limit=100`,
    { cache: 'no-store' }
  );
  if (!res.ok) return [];
  return res.json();
}

const ACTION_BADGES: Record<string, { label: string; color: string }> = {
  created:       { label: 'Approved',      color: '#16a34a' },
  auto_approved: { label: 'Auto-approved', color: '#2563eb' },
  rejected:      { label: 'Rejected',      color: '#dc2626' },
};

export default async function AuditPage({
  searchParams,
}: {
  searchParams: { portal?: string };
}) {
  const portalId = searchParams.portal ?? '';
  const entries = portalId ? await getAuditLog(portalId) : [];

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Audit Log</h1>
      {entries.length === 0 ? (
        <p style={{ color: '#888' }}>No audit entries yet.</p>
      ) : (
        <table style={{
          width: '100%',
          borderCollapse: 'collapse',
          background: '#fff',
          borderRadius: 8,
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
        }}>
          <thead>
            <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
              {['Object', 'Property', 'Action', 'By', 'When'].map((h) => (
                <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 13, color: '#555', fontWeight: 600 }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const badge = ACTION_BADGES[e.action] ?? { label: e.action, color: '#666' };
              return (
                <tr key={e.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                  <td style={{ padding: '10px 16px', fontSize: 14 }}>{e.object_type}</td>
                  <td style={{ padding: '10px 16px', fontSize: 14 }}>
                    <code style={{ background: '#f5f5f5', padding: '2px 6px', borderRadius: 4 }}>
                      {e.property_name}
                    </code>
                  </td>
                  <td style={{ padding: '10px 16px' }}>
                    <span style={{ color: badge.color, fontWeight: 600, fontSize: 13 }}>
                      {badge.label}
                    </span>
                  </td>
                  <td style={{ padding: '10px 16px', fontSize: 13, color: '#555' }}>{e.actor}</td>
                  <td style={{ padding: '10px 16px', fontSize: 13, color: '#888' }}>
                    {new Date(e.occurred_at).toLocaleString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
