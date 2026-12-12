/** RFC 9457 problem types. Each has a page at /problems/<type>. */
export const PROBLEM_TYPES = {
  'validation-error': { status: 422, title: 'Some fields need fixing' },
  unauthorized: { status: 401, title: 'Please sign in' },
  forbidden: { status: 403, title: "You don't have access to this" },
  'not-found': { status: 404, title: 'Not found' },
  'job-closed': { status: 410, title: 'This job has closed' },
  duplicate: { status: 409, title: 'This already exists' },
  'rate-limited': { status: 429, title: 'Too many requests' },
  'partner-unavailable': { status: 503, title: 'A partner service did not answer in time' },
  'server-error': { status: 500, title: 'Something went wrong on our side' },
} as const;

export type ProblemType = keyof typeof PROBLEM_TYPES;

export interface Problem {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  errors?: { field: string; message: string }[];
}

export function problemUri(type: ProblemType): string {
  return `https://korrectjobs.com/problems/${type}`;
}
