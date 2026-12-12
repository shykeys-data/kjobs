import { searchQuerySchema, type SearchQuery } from '@kjobs/shared';

export function searchJobsDefaults(overrides: Partial<SearchQuery> = {}): SearchQuery {
  return { ...searchQuerySchema.parse({}), ...overrides };
}
