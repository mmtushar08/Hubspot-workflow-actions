import { Router } from 'express';
import { verifyHubSpotSignature } from '../middleware/verifySignature';
import { db } from '../db/client';
import { getAccessToken, hubspotPost } from '../hubspot/client';

const router = Router();

type ExecutionPayload = {
  callbackId: string;
  origin: { portalId: number; actionDefinitionId: number };
  context: { source: string; workflowId?: number };
  object: { objectId: number; objectType: string };
  inputFields: {
    objectType: string;
    propertyName: string;
    propertyLabel: string;
    propertyType: string;
    fieldType: string;
    groupName: string;
  };
};

// HubSpot POSTs here when a workflow action fires
router.post('/execute', verifyHubSpotSignature, async (req, res) => {
  const { callbackId, origin, context, inputFields } = req.body as ExecutionPayload;
  const portalId = origin.portalId;

  // Check for a per-property auto-approve rule
  const ruleResult = await db.query<{ enabled: boolean }>(
    `SELECT enabled FROM auto_approve_rules
     WHERE portal_id = $1 AND object_type = $2 AND property_name = $3`,
    [portalId, inputFields.objectType, inputFields.propertyName]
  );

  if (ruleResult.rows[0]?.enabled) {
    await hubspotPost(portalId, `/crm/v3/properties/${inputFields.objectType}`, {
      name: inputFields.propertyName,
      label: inputFields.propertyLabel,
      type: inputFields.propertyType,
      fieldType: inputFields.fieldType,
      groupName: inputFields.groupName,
    });

    await db.query(
      `INSERT INTO property_audit_log (portal_id, object_type, property_name, action, actor, metadata)
       VALUES ($1, $2, $3, 'auto_approved', 'auto', $4)`,
      [portalId, inputFields.objectType, inputFields.propertyName, JSON.stringify({ callbackId })]
    );

    res.json({ outputFields: { hs_execution_state: 'SUCCESS', result: 'property_created' } });
    return;
  }

  // Queue for human approval — BLOCK the workflow callback
  await db.query(
    `INSERT INTO pending_property_requests
       (portal_id, callback_id, object_type, property_name, property_label,
        property_type, field_type, group_name, requested_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (callback_id) DO NOTHING`,
    [
      portalId,
      callbackId,
      inputFields.objectType,
      inputFields.propertyName,
      inputFields.propertyLabel,
      inputFields.propertyType,
      inputFields.fieldType,
      inputFields.groupName,
      `workflow:${context?.workflowId ?? 'unknown'}`,
    ]
  );

  res.json({ outputFields: { hs_execution_state: 'BLOCK' } });
});

// List pending requests — called by the dashboard
router.get('/pending', async (req, res) => {
  const { portalId } = req.query;
  if (!portalId) {
    res.status(400).json({ error: 'portalId is required' });
    return;
  }
  const result = await db.query(
    `SELECT * FROM pending_property_requests
     WHERE portal_id = $1 AND status = 'pending'
     ORDER BY requested_at DESC`,
    [portalId]
  );
  res.json(result.rows);
});

// Audit log — called by the dashboard
router.get('/audit', async (req, res) => {
  const { portalId, limit = '100' } = req.query;
  if (!portalId) {
    res.status(400).json({ error: 'portalId is required' });
    return;
  }
  const result = await db.query(
    `SELECT id, portal_id, object_type, property_name, action, actor, occurred_at
     FROM property_audit_log
     WHERE portal_id = $1
     ORDER BY occurred_at DESC
     LIMIT $2`,
    [portalId, parseInt(limit as string, 10)]
  );
  res.json(result.rows);
});

// Admin approves a pending request
router.post('/approve/:requestId', async (req, res) => {
  const { requestId } = req.params;
  const { adminEmail } = req.body as { adminEmail: string };

  const updated = await db.query<{
    portal_id: number;
    callback_id: string;
    object_type: string;
    property_name: string;
    property_label: string;
    property_type: string;
    field_type: string;
    group_name: string;
    id: string;
  }>(
    `UPDATE pending_property_requests
     SET status = 'approved', resolved_at = NOW(), resolved_by = $2
     WHERE id = $1 AND status = 'pending'
     RETURNING *`,
    [requestId, adminEmail]
  );

  const r = updated.rows[0];
  if (!r) {
    res.status(404).json({ error: 'Request not found or already resolved' });
    return;
  }

  await hubspotPost(r.portal_id, `/crm/v3/properties/${r.object_type}`, {
    name: r.property_name,
    label: r.property_label,
    type: r.property_type,
    fieldType: r.field_type,
    groupName: r.group_name,
  });

  await db.query(
    `INSERT INTO property_audit_log (portal_id, object_type, property_name, action, actor, request_id)
     VALUES ($1, $2, $3, 'created', $4, $5)`,
    [r.portal_id, r.object_type, r.property_name, adminEmail, r.id]
  );

  const token = await getAccessToken(r.portal_id);
  await fetch(
    `https://api.hubapi.com/automation/v4/actions/callbacks/${r.callback_id}/complete`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ outputFields: { hs_execution_state: 'SUCCESS', result: 'approved' } }),
    }
  );

  res.json({ ok: true });
});

// Admin rejects a pending request
router.post('/reject/:requestId', async (req, res) => {
  const { requestId } = req.params;
  const { adminEmail } = req.body as { adminEmail: string };

  const updated = await db.query<{
    portal_id: number;
    callback_id: string;
    object_type: string;
    property_name: string;
    id: string;
  }>(
    `UPDATE pending_property_requests
     SET status = 'rejected', resolved_at = NOW(), resolved_by = $2
     WHERE id = $1 AND status = 'pending'
     RETURNING *`,
    [requestId, adminEmail]
  );

  const r = updated.rows[0];
  if (!r) {
    res.status(404).json({ error: 'Request not found or already resolved' });
    return;
  }

  await db.query(
    `INSERT INTO property_audit_log (portal_id, object_type, property_name, action, actor, request_id)
     VALUES ($1, $2, $3, 'rejected', $4, $5)`,
    [r.portal_id, r.object_type, r.property_name, adminEmail, r.id]
  );

  const token = await getAccessToken(r.portal_id);
  await fetch(
    `https://api.hubapi.com/automation/v4/actions/callbacks/${r.callback_id}/complete`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        outputFields: { hs_execution_state: 'FAIL_CONTINUE', result: 'rejected' },
      }),
    }
  );

  res.json({ ok: true });
});

export { router as actionsRouter };
