export interface Category {
  slug: string;
  name: string;
  /** Lower-case words that put a job title in this category. First match wins, in list order. */
  keywords: readonly string[];
}

export const CATEGORIES: readonly Category[] = [
  { slug: 'customer-support', name: 'Customer support', keywords: ['customer support', 'customer service', 'customer success', 'support specialist', 'support agent', 'support engineer', 'technical support', 'helpdesk', 'help desk', 'call center', 'call centre', 'client support', 'support representative'] },
  { slug: 'software-engineering', name: 'Software engineering', keywords: ['software', 'developer', 'engineer', 'frontend', 'front-end', 'backend', 'back-end', 'full stack', 'fullstack', 'devops', 'sre', 'mobile', 'android', 'ios', 'qa', 'test automation', 'programmer'] },
  { slug: 'data', name: 'Data', keywords: ['data', 'analyst', 'analytics', 'machine learning', 'ml ', 'ai ', 'scientist', 'bi '] },
  { slug: 'design', name: 'Design', keywords: ['design', 'designer', 'ux', 'ui ', 'illustrator', 'motion', 'creative'] },
  { slug: 'product', name: 'Product', keywords: ['product manager', 'product owner', 'product lead', 'program manager', 'project manager', 'scrum'] },
  { slug: 'marketing', name: 'Marketing', keywords: ['marketing', 'seo', 'content', 'growth', 'social media', 'community', 'copywriter', 'brand', 'communications', 'pr '] },
  { slug: 'sales', name: 'Sales', keywords: ['sales', 'account executive', 'business development', 'bdr', 'sdr', 'account manager', 'partnerships'] },
  { slug: 'finance', name: 'Finance', keywords: ['finance', 'accountant', 'accounting', 'bookkeep', 'payroll', 'controller', 'auditor', 'tax'] },
  { slug: 'operations', name: 'Operations', keywords: ['operations', 'logistics', 'supply chain', 'admin', 'assistant', 'coordinator', 'office'] },
  { slug: 'hr', name: 'People and HR', keywords: ['hr ', 'human resources', 'recruit', 'talent', 'people partner', 'people operations'] },
  { slug: 'writing', name: 'Writing and translation', keywords: ['writer', 'editor', 'translator', 'transcription', 'proofread'] },
  { slug: 'other', name: 'Other', keywords: [] },
];

export function categorize(title: string): string {
  const t = ` ${title.toLowerCase()} `;
  for (const c of CATEGORIES) {
    if (c.keywords.some((k) => t.includes(k))) return c.slug;
  }
  return 'other';
}
