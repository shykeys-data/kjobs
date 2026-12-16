import type { Config } from '@react-router/dev/config';

export default {
  appDirectory: 'app',
  ssr: true,
  // LiteSpeed hands requests to Node over plain HTTP, so React Router's own origin check would see
  // http:// against an https:// Origin and refuse every form. The server's sameOriginWrites
  // middleware already rejects cross-site posts against PUBLIC_URL; these are our own hosts.
  allowedActionOrigins: ['korrectjobs.com', '*.korrectjobs.com'],
} satisfies Config;
