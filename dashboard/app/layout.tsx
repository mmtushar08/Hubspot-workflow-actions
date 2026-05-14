import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Schema Governor — Admin Dashboard',
  description: 'Approve and audit CRM property provisioning requests from HubSpot workflows',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, -apple-system, sans-serif', margin: 0, background: '#f7f8fa' }}>
        <nav style={{
          background: '#ff7a59',
          color: '#fff',
          padding: '0 24px',
          height: 56,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          boxShadow: '0 1px 4px rgba(0,0,0,0.15)',
        }}>
          <span style={{ fontWeight: 700, fontSize: 17 }}>Schema Governor</span>
          <span style={{ opacity: 0.7, fontSize: 13 }}>by HubSpot Workflow Actions</span>
        </nav>
        <main style={{ maxWidth: 900, margin: '0 auto', padding: '32px 24px' }}>
          {children}
        </main>
      </body>
    </html>
  );
}
