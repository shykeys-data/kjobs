/**
 * Scam signals. Each adds points; the total decides what happens to the job:
 * under 30 publishes, 30 to 69 goes to moderation, 70 or more is rejected.
 */
export interface ScamInput {
  title: string;
  text: string;
  companyName: string;
  companyWebsite?: string | null;
  applyUrl?: string | null;
  applyEmail?: string | null;
  salaryMonthlyUsd?: number | null;
  /** Employer posts get a stricter look than ATS feeds, which come from a verified company board. */
  trusted: boolean;
}

export interface ScamReason {
  code: string;
  points: number;
  detail: string;
}

export const SCAM_PUBLISH_BELOW = 30;
export const SCAM_REJECT_FROM = 70;

const FEE_RE = /\b(registration|application|processing|training|onboarding|starter|activation|visa|medical)\s+(fee|fees|charge|payment)\b|\bpay\s+(a\s+)?(small\s+)?(fee|deposit)\b|\bsend\s+(money|payment)\b|\brefundable\s+deposit\b/i;
const CHAT_APP_RE = /\b(whats\s?app|telegram|signal)\b[^.\n]{0,40}(\+?\d[\d\s-]{7,}|@\w{4,})|\b(dm|text|message)\s+(me|us)\s+on\s+(whats\s?app|telegram)\b/i;
const PERSONAL_EMAIL_RE = /@(gmail|yahoo|ymail|hotmail|outlook|live|aol|proton|protonmail|icloud|mail)\.(com|co\.uk|me|ng)\b/i;
const URGENCY_RE = /\b(urgent(ly)?\s+(hiring|needed)|limited\s+slots|apply\s+immediately|no\s+experience\s+(needed|required)\s+earn|earn\s+\$?\d[\d,]*\s*(daily|per\s+day|a\s+day))\b/i;
const CRYPTO_PAY_RE = /\b(paid|payment|salary)\s+(in|via)\s+(usdt|bitcoin|btc|crypto)\b|\b(investment|invest)\s+(required|needed|of\s+\$?\d)/i;
const MLM_RE = /\b(network\s+marketing|recruit\s+(friends|others)\s+to\s+earn|unlimited\s+earning\s+potential|be\s+your\s+own\s+boss)\b/i;
const SHORTENER_RE = /\b(bit\.ly|tinyurl\.com|t\.co|cutt\.ly|rb\.gy|shorturl\.at|wa\.me)\//i;

export function scoreScam(input: ScamInput): { score: number; reasons: ScamReason[] } {
  const reasons: ScamReason[] = [];
  const all = `${input.title}\n${input.text}`;
  const add = (code: string, points: number, detail: string) => reasons.push({ code, points, detail });

  if (FEE_RE.test(all)) add('fee_requested', 60, 'Asks the applicant to pay a fee or deposit');
  if (CRYPTO_PAY_RE.test(all)) add('crypto_or_investment', 40, 'Pays in crypto or asks for an investment');
  if (CHAT_APP_RE.test(all)) add('chat_app_contact', 25, 'Moves applicants to WhatsApp or Telegram');
  if (MLM_RE.test(all)) add('mlm_language', 25, 'Uses network-marketing language');
  if (URGENCY_RE.test(all)) add('pressure_language', 15, 'Uses pressure or easy-money language');
  if ((input.applyUrl && SHORTENER_RE.test(input.applyUrl)) || SHORTENER_RE.test(input.text)) add('link_shortener', 20, 'Hides a link behind a shortener');
  if (input.applyEmail && PERSONAL_EMAIL_RE.test(input.applyEmail)) add('personal_email', input.trusted ? 10 : 25, 'Applications go to a personal email address');
  if (!input.trusted && !input.companyWebsite) add('no_company_website', 15, 'No company website');
  if (input.title.length > 12 && input.title === input.title.toUpperCase() && /[A-Z]/.test(input.title)) add('all_caps_title', 10, 'Title written in capitals');
  if (input.salaryMonthlyUsd && input.salaryMonthlyUsd > 15_000 && /\b(entry|junior|no experience|intern)\b/i.test(all)) {
    add('pay_too_good', 25, 'Pay far above the market for an entry role');
  }
  if (input.text.length < 200) add('thin_description', input.trusted ? 5 : 15, 'Very short description');

  const score = Math.min(100, reasons.reduce((s, r) => s + r.points, 0));
  return { score, reasons };
}

/** Phrases that limit a "remote" job to places outside Africa even when the location field is empty. */
const OUTSIDE_AFRICA_ONLY_RE =
  /\b(must|need to|required to)\s+(be\s+)?(based|located|living|reside|residing)\s+(in|within)\s+(the\s+)?(us|u\.s\.|usa|united states|uk|united kingdom|canada|eu|european union|europe|australia|india)\b|\b(us|u\.s\.|usa|uk|canadian|american|eu)\s+(citizens?|residents?)\s+only\b|\bonly\s+(open|available)\s+to\s+(candidates|applicants|residents)\s+(in|of|from)\s+(the\s+)?(us|usa|united states|uk|united kingdom|canada|europe|eu)\b|\bauthori[sz]ed\s+to\s+work\s+in\s+(the\s+)?(us|usa|united states|uk|canada)\b/i;

export function restrictedOutsideAfrica(text: string): boolean {
  return OUTSIDE_AFRICA_ONLY_RE.test(text);
}
