import { fetchAdminApi } from '../components/leads';
import { getData, setData } from './storage';

type ModuleName = 'calls' | 'contacts' | 'projects' | 'tasks' | 'customers';
type Row = Record<string, unknown>;
type Identified = { id: string };

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function moduleRequest<T>(
  resource: ModuleName,
  method = 'GET',
  body?: object,
  id?: string
): Promise<T> {
  const path = id ? `/${resource}/${encodeURIComponent(id)}` : `/${resource}`;
  const response = await fetchAdminApi(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  if (!response) throw new Error('Please sign in to continue.');

  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || `API returned HTTP ${response.status}.`);
  }
  return result.data as T;
}

export function syncRows<T extends Identified>(
  key: string,
  rows: T[],
  keepLocal: (row: T) => boolean = row => !uuid.test(row.id)
): void {
  const legacy = getData<T>(key).filter(keepLocal);
  const merged = new Map(legacy.map(row => [row.id, row]));
  for (const row of rows) merged.set(row.id, row);
  setData(key, [...merged.values()]);
}

export function storeRow<T extends Identified>(key: string, row: T, previousId: string): void {
  const otherRows = getData<T>(key).filter(item => item.id !== previousId && item.id !== row.id);
  setData(key, [row, ...otherRows]);
}

export async function saveModuleRow(resource: ModuleName, id: string, body: object): Promise<Row> {
  const existing = uuid.test(id);
  return moduleRequest<Row>(resource, existing ? 'PATCH' : 'POST', body, existing ? id : undefined);
}

export async function deleteModuleRow(resource: ModuleName, id: string): Promise<void> {
  if (uuid.test(id)) await moduleRequest(resource, 'DELETE', undefined, id);
}

export function rowText(row: Row, field: string): string {
  return typeof row[field] === 'string' ? row[field] : '';
}
