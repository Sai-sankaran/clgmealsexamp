import { MysqlConnectionConfig } from '../types';

const API_BASE = import.meta.env.VITE_API_BASE || 'http://127.0.0.1:3001';

function buildQueryString(params: Record<string, string>) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      searchParams.set(key, value);
    }
  });
  return searchParams.toString();
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
    ...init,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data as T;
}

export async function connectToDatabase(dbName: string, connection: MysqlConnectionConfig) {
  return request<{ ok: boolean; dbName: string }>('/api/connect', {
    method: 'POST',
    body: JSON.stringify({ dbName, connection }),
  });
}

export async function fetchTables(dbName: string, connection: MysqlConnectionConfig) {
  const query = buildQueryString({
    dbName,
    host: connection.host,
    port: connection.port,
    user: connection.user,
    password: connection.password,
    database: connection.database,
  });
  return request<{ tables: any[] }>(`/api/tables?${query}`);
}

export async function createTable(dbName: string, tableName: string, columns: Array<{ name: string; type: string }>, connection: MysqlConnectionConfig) {
  return request<{ ok: boolean; table: any }>('/api/tables', {
    method: 'POST',
    body: JSON.stringify({ dbName, tableName, columns, connection }),
  });
}

export async function deleteTable(dbName: string, tableName: string, connection: MysqlConnectionConfig) {
  return request<{ ok: boolean }>('/api/tables/' + encodeURIComponent(tableName), {
    method: 'DELETE',
    body: JSON.stringify({ dbName, connection }),
  });
}

export async function importRows(dbName: string, tableName: string, rows: Record<string, any>[], mode: 'append' | 'truncate' | 'replace', connection: MysqlConnectionConfig) {
  return request<{ ok: boolean; table: any }>('/api/tables/' + encodeURIComponent(tableName) + '/rows', {
    method: 'POST',
    body: JSON.stringify({ dbName, rows, mode, connection }),
  });
}

export async function deleteRow(dbName: string, tableName: string, rowIndex: number, connection: MysqlConnectionConfig) {
  return request<{ ok: boolean; table: any }>('/api/tables/' + encodeURIComponent(tableName) + '/rows/' + rowIndex, {
    method: 'DELETE',
    body: JSON.stringify({ dbName, connection }),
  });
}

export async function truncateTable(dbName: string, tableName: string, connection: MysqlConnectionConfig) {
  return request<{ ok: boolean; table: any }>('/api/tables/' + encodeURIComponent(tableName) + '/rows', {
    method: 'DELETE',
    body: JSON.stringify({ dbName, connection }),
  });
}

export async function seedDatabase(dbName: string, connection: MysqlConnectionConfig) {
  return request<{ ok: boolean; tables: any[] }>('/api/seed', {
    method: 'POST',
    body: JSON.stringify({ dbName, connection }),
  });
}
