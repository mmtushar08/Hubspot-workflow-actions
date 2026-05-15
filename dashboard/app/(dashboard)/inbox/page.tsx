import { WhatsAppInbox } from '../../../components/inbox/WhatsAppInbox';

// Server component — org ID would come from session/auth in production.
// Using a placeholder here; replace with actual session extraction.
const ORG_ID = process.env.DEMO_ORG_ID ?? 'demo';

export const metadata = {
  title: 'Inbox · WhatsApp × HubSpot',
};

export default function InboxPage() {
  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <WhatsAppInbox organizationId={ORG_ID} />
    </div>
  );
}
