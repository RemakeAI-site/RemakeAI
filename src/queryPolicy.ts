const rootPath = (path: string) => path.replace(/^\/api\//, '/').split('?')[0];
export const CATEGORY_CHOICES_PATH = '/categories?counts=0';
export function refreshInterval(path: string): number | false {
  const route = rootPath(path);
  if (['/search','/settings','/statuses','/custom-fields','/system','/system/archive'].includes(route) ||
    /^\/(?:categories|ideas|publications)\/[^/]+$/u.test(route)) return false;
  return route === '/categories' || route === '/stats' ? 60_000 : 45_000;
}

// null means a normal domain mutation: refresh every active query. An empty
// list is a transient operation that doesn't change any rendered entities.
export function invalidationGroups(path: string, method: string): string[] | null {
  const route = rootPath(path);
  if (method === 'GET' || method === 'HEAD') return [];
  if (route === '/uploads' || /^\/uploads\/[^/]+(?:\/parts\/\d+)?$/u.test(route) || route === '/system/diagnose') return [];
  if (/^\/media\/[^/]+\/preview$/u.test(route)) return ['/system'];
  if (/^\/uploads\/[^/]+\/complete$/u.test(route)) return ['/publications','/ideas','/categories','/settings','/activity','/system'];
  return null;
}
export function matchesGroup(path: string, group: string) {
  const route = rootPath(path);
  return route === group || route.startsWith(group + '/');
}
export function retryAfterMs(value: string | null, now: number): number {
  if (value === null) return 0;
  if (/^\d+$/u.test(value.trim())) return Math.min(Number(value) * 1000, 3_600_000);
  const retryAt = Date.parse(value);
  return Number.isNaN(retryAt) ? 0 : Math.min(Math.max(0, retryAt-now), 3_600_000);
}
