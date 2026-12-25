import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === '1' || v === 'true');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** "production" or "staging": staging never indexes, posts to social or emails real users. */
  APP_ENV: z.enum(['local', 'staging', 'production']).default('local'),
  // A TCP port locally; a Unix socket path when LiteSpeed starts the app.
  PORT: z.string().default('3000').transform((v) => (/^\d+$/.test(v) ? Number(v) : v)),
  PUBLIC_URL: z.string().url().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(1),
  DB_CONNECTIONS: z.coerce.number().int().min(1).max(8).default(3),
  /** 32+ random characters. Signs cookies and encrypts TOTP secrets. */
  APP_SECRET: z.string().min(32),
  /** Private staff path, e.g. "team-7f3k". Admin pages live under /<ADMIN_PATH>. */
  ADMIN_PATH: z.string().regex(/^[a-z0-9-]{6,40}$/).default('team-local'),
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default('Korrect Jobs <jobs@korrectjobs.com>'),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHANNEL: z.string().optional(),
  LINKEDIN_ACCESS_TOKEN: z.string().optional(),
  LINKEDIN_ORG_URN: z.string().optional(),
  /** X posting is built but switched off until the owners turn it on. */
  SOCIAL_X_ENABLED: bool,
  X_BEARER_TOKEN: z.string().optional(),
  SOCIAL_DAILY_LIMIT: z.coerce.number().int().min(0).default(10),
  /** Google AdSense. Ads stay off until the publisher ID is set, and only show on production. */
  // Public by design: it appears in every page that shows ads. Set ADSENSE_CLIENT=off to remove it.
  ADSENSE_CLIENT: z
    .string()
    .regex(/^(ca-pub-\d{10,20}|off)$/)
    .default('ca-pub-9741732903227479')
    .transform((v) => (v === 'off' ? undefined : v)),
  /** Google Analytics (Google tag from the korrectcarsofficial account). Production only. Set GA_TAG_ID=off to remove it. */
  GA_TAG_ID: z
    .string()
    .regex(/^((G|GT|GTM)-[A-Z0-9]{6,12}|off)$/)
    .default('GTM-KFJ2SH67')
    .transform((v) => (v === 'off' ? undefined : v)),
  /** Ad unit IDs from AdSense, one per placement. A placement with no ID shows nothing. */
  ADSENSE_SLOT_LIST: z.string().regex(/^\d{6,20}$/).optional(),
  ADSENSE_SLOT_JOB: z.string().regex(/^\d{6,20}$/).optional(),
  /** Where saved company logos live. Deploys link it into each release so files survive releases. */
  LOGO_DIR: z.string().default('logos'),
  /** Local embedding model for semantic matching. auto = on for staging and production, off elsewhere. */
  AI_EMBEDDINGS: z.enum(['auto', 'on', 'off']).default('auto'),
  AI_EMBED_MODEL: z.string().default('Xenova/multilingual-e5-small'),
  /** Where the model files are kept; relative paths resolve from the release root (shared between releases). */
  AI_MODEL_DIR: z.string().default('models'),
  IMPORT_USER_AGENT: z.string().default('KorrectJobsBot/1.0 (+https://korrectjobs.com/how-we-source-jobs)'),
});

export type Config = z.infer<typeof schema> & { isProduction: boolean; isStaging: boolean; trustProxy: boolean; aiEmbeddings: boolean };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuration is incomplete. ${fields}`);
  }
  const c = parsed.data;
  return { ...c, isProduction: c.APP_ENV === 'production', isStaging: c.APP_ENV === 'staging', trustProxy: c.APP_ENV !== 'local', aiEmbeddings: c.AI_EMBEDDINGS === 'on' || (c.AI_EMBEDDINGS === 'auto' && (c.APP_ENV === 'production' || c.APP_ENV === 'staging')) };
}
