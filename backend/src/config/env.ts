import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3001),
  DATABASE_URL: z.string().url(),

  // Auth
  JWT_SECRET: z.string().min(32),
  ENCRYPTION_KEY: z.string().length(64), // 32 bytes hex

  // WhatsApp Business API
  WHATSAPP_API_URL: z.string().url().default('https://graph.facebook.com/v19.0'),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string(),

  // HubSpot
  HUBSPOT_CLIENT_ID: z.string(),
  HUBSPOT_CLIENT_SECRET: z.string(),
  HUBSPOT_APP_ID: z.string(),
  HUBSPOT_DEV_API_KEY: z.string().optional(),
  HUBSPOT_REDIRECT_URI: z.string().url(),

  // URLs
  BACKEND_URL: z.string().url(),
  DASHBOARD_URL: z.string().url(),

  // WebSocket
  WS_CORS_ORIGIN: z.string().default('*'),
});

function parseEnv() {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    console.error('Invalid environment variables:');
    result.error.issues.forEach((issue) => {
      console.error(`  ${issue.path.join('.')}: ${issue.message}`);
    });
    process.exit(1);
  }
  return result.data;
}

export const env = parseEnv();
export type Env = typeof env;
