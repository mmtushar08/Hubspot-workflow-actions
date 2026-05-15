'use client';

import { useState } from 'react';
import { CheckCircle, XCircle, ExternalLink, Trash2, Plus, Phone } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '../../../components/layout/Header';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { Badge } from '../../../components/ui/Badge';
import { whatsappApi, hubspotApi } from '../../../lib/api';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';

function HubSpotSection() {
  const qc = useQueryClient();
  const { data: status, isLoading } = useQuery({
    queryKey: ['hubspot', 'status'],
    queryFn: hubspotApi.getStatus,
  });

  const { mutate: disconnect, isPending } = useMutation({
    mutationFn: hubspotApi.disconnect,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['hubspot'] }),
  });

  return (
    <section className="bg-white border border-gray-200 rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-100 flex items-center justify-center">
            <span className="text-orange-600 font-bold text-sm">H</span>
          </div>
          <div>
            <p className="font-semibold text-gray-900">HubSpot CRM</p>
            <p className="text-xs text-gray-500">Sync contacts, deals, and create notes</p>
          </div>
        </div>
        {status?.connected ? (
          <Badge variant="success">Connected</Badge>
        ) : (
          <Badge variant="default">Disconnected</Badge>
        )}
      </div>

      {status?.connected && status.connection ? (
        <div className="space-y-3">
          <div className="bg-gray-50 rounded-lg p-3 space-y-1">
            <p className="text-xs text-gray-500">Portal ID: <span className="font-medium text-gray-700">{status.connection.portalId}</span></p>
            <p className="text-xs text-gray-500">Scopes: <span className="font-medium text-gray-700">{status.connection.scopes.join(', ')}</span></p>
          </div>
          <Button
            variant="danger"
            size="sm"
            onClick={() => disconnect()}
            loading={isPending}
          >
            <Trash2 className="w-4 h-4" />
            Disconnect HubSpot
          </Button>
        </div>
      ) : (
        <a
          href={`${BACKEND_URL}/api/hubspot/connect`}
          className="inline-flex items-center gap-2 px-4 py-2 bg-orange-500 text-white rounded-md text-sm font-medium hover:bg-orange-600 transition-colors"
        >
          <ExternalLink className="w-4 h-4" />
          Connect HubSpot
        </a>
      )}
    </section>
  );
}

function WhatsAppSection() {
  const qc = useQueryClient();
  const [showConnect, setShowConnect] = useState(false);
  const [form, setForm] = useState({
    phoneNumberId: '',
    wabaId: '',
    phoneNumber: '',
    displayName: '',
    accessToken: '',
    webhookSecret: '',
  });

  const { data: accounts = [], isLoading } = useQuery({
    queryKey: ['whatsapp', 'accounts'],
    queryFn: whatsappApi.listAccounts,
  });

  const { mutate: connectAccount, isPending: connecting } = useMutation({
    mutationFn: () => whatsappApi.connectAccount(form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['whatsapp'] });
      setShowConnect(false);
      setForm({ phoneNumberId: '', wabaId: '', phoneNumber: '', displayName: '', accessToken: '', webhookSecret: '' });
    },
  });

  const { mutate: deleteAccount } = useMutation({
    mutationFn: whatsappApi.deleteAccount,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['whatsapp'] }),
  });

  return (
    <section className="bg-white border border-gray-200 rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-whatsapp-green/10 flex items-center justify-center">
            <Phone className="w-4 h-4 text-whatsapp-teal" />
          </div>
          <div>
            <p className="font-semibold text-gray-900">WhatsApp Business Accounts</p>
            <p className="text-xs text-gray-500">Phone numbers connected via Cloud API</p>
          </div>
        </div>
        <Button size="sm" onClick={() => setShowConnect(true)}>
          <Plus className="w-4 h-4" />
          Add Account
        </Button>
      </div>

      {accounts.length === 0 ? (
        <p className="text-sm text-gray-400 text-center py-4">No accounts connected</p>
      ) : (
        <div className="space-y-2">
          {accounts.map((account) => (
            <div key={account.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
              <div>
                <p className="font-medium text-sm text-gray-900">{account.displayName}</p>
                <p className="text-xs text-gray-500">{account.phoneNumber}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={account.status === 'ACTIVE' ? 'success' : 'default'}>
                  {account.status}
                </Badge>
                <button
                  onClick={() => deleteAccount(account.id)}
                  className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={showConnect}
        onClose={() => setShowConnect(false)}
        title="Connect WhatsApp Account"
        size="lg"
      >
        <form
          onSubmit={(e) => { e.preventDefault(); connectAccount(); }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Phone Number ID"
              value={form.phoneNumberId}
              onChange={(e) => setForm((f) => ({ ...f, phoneNumberId: e.target.value }))}
              required
            />
            <Input
              label="WABA ID"
              value={form.wabaId}
              onChange={(e) => setForm((f) => ({ ...f, wabaId: e.target.value }))}
              required
            />
            <Input
              label="Phone Number"
              placeholder="+1234567890"
              value={form.phoneNumber}
              onChange={(e) => setForm((f) => ({ ...f, phoneNumber: e.target.value }))}
              required
            />
            <Input
              label="Display Name"
              value={form.displayName}
              onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
              required
            />
          </div>
          <Input
            label="Access Token"
            type="password"
            value={form.accessToken}
            onChange={(e) => setForm((f) => ({ ...f, accessToken: e.target.value }))}
            required
          />
          <Input
            label="Webhook Secret"
            type="password"
            hint="Used to verify incoming webhook signatures"
            value={form.webhookSecret}
            onChange={(e) => setForm((f) => ({ ...f, webhookSecret: e.target.value }))}
            required
          />
          <p className="text-xs text-gray-500 bg-gray-50 p-3 rounded-lg">
            Webhook URL: <code className="text-brand-700">{BACKEND_URL}/api/whatsapp/webhook</code>
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowConnect(false)}>Cancel</Button>
            <Button type="submit" loading={connecting}>Connect Account</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

export default function SettingsPage() {
  return (
    <div className="flex flex-col h-full">
      <Header title="Settings" />
      <div className="flex-1 overflow-y-auto p-6 max-w-2xl space-y-6">
        <HubSpotSection />
        <WhatsAppSection />
      </div>
    </div>
  );
}
