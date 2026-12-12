import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Loads .env from the repo root if present. Variables already set win. */
export function loadEnvFile(): void {
  const file = fileURLToPath(new URL('../../../.env', import.meta.url));
  if (existsSync(file)) process.loadEnvFile(file);
}
