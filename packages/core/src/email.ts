import nodemailer, { type Transporter } from 'nodemailer';
import type { Config } from './config.js';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html?: string;
  headers?: Record<string, string>;
}

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

/** Writes mail to the log instead of sending it. Used locally, in tests and on staging. */
export class LogMailer implements Mailer {
  readonly sent: Mail[] = [];
  constructor(private readonly log: (msg: string) => void = console.log) {}
  async send(mail: Mail): Promise<void> {
    this.sent.push(mail);
    this.log(`[mail] to=${mail.to.replace(/(.).*@/, '$1***@')} subject="${mail.subject}"`);
  }
}

export class SmtpMailer implements Mailer {
  private readonly transport: Transporter;
  constructor(url: string, private readonly from: string) {
    this.transport = nodemailer.createTransport(url);
  }
  async send(mail: Mail): Promise<void> {
    await this.transport.sendMail({ from: this.from, ...mail });
  }
}

export function createMailer(config: Config, log?: (msg: string) => void): Mailer {
  // Staging never emails real people.
  if (config.SMTP_URL && config.isProduction) return new SmtpMailer(config.SMTP_URL, config.MAIL_FROM);
  return new LogMailer(log);
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** A plain, readable email: one column, the logo colours, no tracking pixels. */
export function emailLayout(title: string, bodyHtml: string, footerHtml = '', locale: 'en' | 'fr' = 'en'): string {
  const promise = locale === 'fr' ? 'Nous ne faisons jamais payer les candidats.' : 'We never charge job seekers.';
  return `<!doctype html><html lang="${locale}"><body style="margin:0;background:#F6F8FB;font-family:Inter,Arial,sans-serif;color:#042B52">
<div style="max-width:560px;margin:0 auto;padding:24px">
<div style="font-weight:700;font-size:18px;margin-bottom:16px">Korrect Jobs</div>
<div style="background:#FFFFFF;border:1px solid #E1E7EF;border-radius:12px;padding:24px">
<h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(title)}</h1>${bodyHtml}</div>
<div style="font-size:12px;color:#475569;margin-top:16px;line-height:1.5">${footerHtml}<br>Korrect Jobs · korrectjobs.com · ${promise}</div>
</div></body></html>`;
}
