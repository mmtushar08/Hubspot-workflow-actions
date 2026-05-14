import Link from 'next/link';

export default function Home() {
  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Welcome to Schema Governor</h1>
      <p style={{ color: '#555', lineHeight: 1.6 }}>
        Your HubSpot workflows can request new CRM properties. Instead of silently modifying
        your portal, every request waits here for your approval. You see exactly what will be
        created, approve or reject it, and keep a full audit trail of every decision.
      </p>
      <div style={{ display: 'flex', gap: 12, marginTop: 24 }}>
        <Link
          href="/approvals"
          style={{
            background: '#ff7a59',
            color: '#fff',
            padding: '10px 20px',
            borderRadius: 6,
            textDecoration: 'none',
            fontWeight: 600,
          }}
        >
          View Pending Approvals
        </Link>
        <Link
          href="/audit"
          style={{
            background: '#fff',
            color: '#333',
            padding: '10px 20px',
            borderRadius: 6,
            textDecoration: 'none',
            fontWeight: 600,
            border: '1px solid #ddd',
          }}
        >
          Audit Log
        </Link>
      </div>
    </div>
  );
}
