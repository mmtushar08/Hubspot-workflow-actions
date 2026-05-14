import 'dotenv/config';

const APP_ID = process.env.HUBSPOT_APP_ID!;
const DEV_API_KEY = process.env.HUBSPOT_DEV_API_KEY!;
const ACTION_URL = `${process.env.BACKEND_URL}/actions/execute`;

const REQUEST_PROPERTY_ACTION = {
  actionUrl: ACTION_URL,
  published: false,
  inputFields: [
    {
      typeDefinition: {
        name: 'objectType',
        type: 'string',
        fieldType: 'select',
        options: [
          { label: 'Contact',  value: 'contacts',  displayOrder: 0 },
          { label: 'Company',  value: 'companies', displayOrder: 1 },
          { label: 'Deal',     value: 'deals',     displayOrder: 2 },
          { label: 'Ticket',   value: 'tickets',   displayOrder: 3 },
        ],
      },
      supportedValueTypes: ['STATIC_VALUE'],
      isRequired: true,
    },
    {
      typeDefinition: { name: 'propertyName', type: 'string', fieldType: 'text' },
      supportedValueTypes: ['STATIC_VALUE', 'OBJECT_PROPERTY'],
      isRequired: true,
    },
    {
      typeDefinition: { name: 'propertyLabel', type: 'string', fieldType: 'text' },
      supportedValueTypes: ['STATIC_VALUE'],
      isRequired: true,
    },
    {
      typeDefinition: {
        name: 'propertyType',
        type: 'string',
        fieldType: 'select',
        options: [
          { label: 'Text',     value: 'string',      displayOrder: 0 },
          { label: 'Number',   value: 'number',      displayOrder: 1 },
          { label: 'Date',     value: 'date',        displayOrder: 2 },
          { label: 'Dropdown', value: 'enumeration', displayOrder: 3 },
          { label: 'Checkbox', value: 'bool',        displayOrder: 4 },
        ],
      },
      supportedValueTypes: ['STATIC_VALUE'],
      isRequired: true,
    },
    {
      typeDefinition: { name: 'fieldType', type: 'string', fieldType: 'text' },
      supportedValueTypes: ['STATIC_VALUE'],
      isRequired: true,
    },
    {
      typeDefinition: { name: 'groupName', type: 'string', fieldType: 'text' },
      supportedValueTypes: ['STATIC_VALUE'],
      isRequired: true,
    },
  ],
  outputFields: [
    {
      typeDefinition: { name: 'result', type: 'string', fieldType: 'text' },
      supportedValueTypes: ['STATIC_VALUE'],
    },
  ],
  labels: {
    en: {
      inputFieldLabels: {
        objectType:    'Object Type',
        propertyName:  'Property Internal Name',
        propertyLabel: 'Property Display Label',
        propertyType:  'Property Type',
        fieldType:     'Field Type',
        groupName:     'Property Group',
      },
      outputFieldLabels: { result: 'Result' },
      actionName:        'Request CRM Property',
      actionDescription: 'Request a new CRM property via governed approval flow. The workflow pauses until an admin approves or rejects the request.',
      appDisplayName:    'Schema Governor',
    },
  },
};

async function register() {
  console.log(`Registering actions for app ${APP_ID}...`);

  const res = await fetch(
    `https://api.hubapi.com/automation/v4/actions/${APP_ID}?hapikey=${DEV_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(REQUEST_PROPERTY_ACTION),
    }
  );

  const data = await res.json() as { id?: string; labels?: { en?: { actionName?: string } } };

  if (!res.ok) {
    console.error('Registration failed:', JSON.stringify(data, null, 2));
    process.exit(1);
  }

  console.log(`Registered: [${data.id}] ${data.labels?.en?.actionName}`);
  console.log('Set published=true and re-run when ready for users to see this action.');
}

register().catch(console.error);
