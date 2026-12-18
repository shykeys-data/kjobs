import { Kysely, MysqlDialect } from 'kysely';
import { createPool, type PoolOptions } from 'mysql2';
import type { DB } from './types.js';

export interface DbOptions {
  /** mysql://user:pass@host:3306/name */
  url: string;
  /**
   * The hosting account allows 8 database connections per user, shared by the
   * web app, staging and the cron worker. Keep each process small.
   */
  connectionLimit?: number;
}

export type Database = Kysely<DB>;

export function createDb({ url, connectionLimit = 4 }: DbOptions): Database {
  const u = new URL(url);
  const loopback = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname);
  const socketPath = u.searchParams.get('socket') ?? undefined;
  const options: PoolOptions = {
    host: u.hostname,
    port: u.port ? Number(u.port) : 3306,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ''),
    ...(socketPath ? { socketPath } : {}),
    // MySQL 8's default password method fetches the server's key on first login. That is
    // only safe when nobody sits between app and database: the same machine, or TLS.
    allowPublicKeyRetrieval: loopback || Boolean(socketPath),
    ...(u.searchParams.get('ssl') === 'true' ? { ssl: { rejectUnauthorized: true } } : {}),
    connectionLimit,
    waitForConnections: true,
    queueLimit: 200,
    enableKeepAlive: true,
    timezone: 'Z',
    charset: 'utf8mb4_0900_ai_ci',
    supportBigNumbers: true,
    bigNumberStrings: false,
    dateStrings: false,
  };
  const pool = createPool(options);
  // The app reads and writes every time as UTC (timezone: 'Z'). Columns that default to
  // CURRENT_TIMESTAMP use the session's time zone, so pin each new connection to UTC too;
  // otherwise those defaults come back an hour off on a server set to West Africa Time.
  pool.on('connection', (conn) => {
    conn.query("SET time_zone = '+00:00'");
  });
  return new Kysely<DB>({ dialect: new MysqlDialect({ pool }) });
}
