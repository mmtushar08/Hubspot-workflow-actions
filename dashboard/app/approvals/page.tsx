import { ApprovalCard } from '../../components/ApprovalCard';

export type PropertyRequest = {
  id: string;
  portal_id: number;
  object_type: string;
  property_name: string;
  property_label: string;
  property_type: string;
  field_type: string;
  group_name: string;
  requested_by: string;
  requested_at: string;
};

async function getPendingRequests(portalId: string): Promise<PropertyRequest[]> {
  const res = await fetch(
    `${process.env.BACKEND_URL}/actions/pending?portalId=${portalId}`,
    { cache: 'no-store' }
  );
  if (!res.ok) return [];
  return res.json();
}

export default async function ApprovalsPage({
  searchParams,
}: {
  searchParams: { portal?: string };
}) {
  const portalId = searchParams.portal ?? '';

  if (!portalId) {
    return (
      <div>
        <h1 style={{ marginTop: 0 }}>Pending Approvals</h1>
        <p style={{ color: '#888' }}>
          No portal selected. Install the app via HubSpot to link your portal.
        </p>
      </div>
    );
  }

  const requests = await getPendingRequests(portalId);

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Pending Approvals</h1>
      <p style={{ color: '#666', marginBottom: 24 }}>
        Portal <strong>{portalId}</strong> &mdash;{' '}
        {requests.length} pending request{requests.length !== 1 ? 's' : ''}
      </p>
      {requests.length === 0 ? (
        <div style={{
          background: '#fff',
          border: '1px solid #e5e7eb',
          borderRadius: 8,
          padding: 32,
          textAlign: 'center',
          color: '#888',
        }}>
          All caught up — no pending property requests.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {requests.map((r) => (
            <ApprovalCard key={r.id} request={r} />
          ))}
        </div>
      )}
    </div>
  );
}
