import type { Config, Mailer } from '@kjobs/core';
import type { Database } from '@kjobs/db';

/** What the Express server passes to every loader and action (apps/server/src/web.ts). */
export interface KjContext {
  db: Database;
  config: Config;
  mailer: Mailer;
  /** The visitor's African country, ISO 3166 alpha-2. */
  country: string;
  ip: string;
  nonce: string;
}

declare module 'react-router' {
  interface AppLoadContext extends KjContext {}
}
