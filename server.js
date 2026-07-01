import express from 'express';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

dotenv.config();

const app = express();
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
  res.header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});
app.use(express.json({ limit: '5mb' }));

const MYSQL_HOST = process.env.MYSQL_HOST || '127.0.0.1';
const MYSQL_PORT = Number(process.env.MYSQL_PORT || 3306);
const MYSQL_USER = process.env.MYSQL_USER || 'root';
const MYSQL_PASSWORD = process.env.MYSQL_PASSWORD || '';
const DEFAULT_DB = process.env.MYSQL_DATABASE || process.env.MYSQL_DB || 'excel_db_studio';
const API_PORT = Number(process.env.API_PORT || 3001);

let activePool = null;
let activeDbName = null;

function sanitizeDbName(value) {
  const raw = String(value || DEFAULT_DB).trim().toLowerCase();
  const cleaned = raw.replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || 'excel_db_studio';
}

function quoteIdentifier(value) {
  return `\`${String(value).replace(/`/g, '``')}\``;
}

function mapTypeToSql(type) {
  switch (type) {
    case 'INTEGER':
      return 'INT';
    case 'REAL':
      return 'DOUBLE';
    case 'BOOLEAN':
      return 'BOOLEAN';
    default:
      return 'VARCHAR(255)';
  }
}

function mapSqlTypeToUi(type) {
  const normalized = String(type || '').toUpperCase();
  if (normalized.includes('INT') || normalized.includes('BIGINT') || normalized.includes('SMALLINT') || normalized.includes('TINYINT')) {
    return 'INTEGER';
  }
  if (normalized.includes('DECIMAL') || normalized.includes('DOUBLE') || normalized.includes('FLOAT') || normalized.includes('REAL') || normalized.includes('NUMERIC')) {
    return 'REAL';
  }
  if (normalized.includes('BOOL')) {
    return 'BOOLEAN';
  }
  return 'TEXT';
}

function normalizeValue(value) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  if (typeof value === 'number') {
    return value;
  }
  return String(value);
}

async function ensureDatabase(dbName) {
  const adminConnection = await mysql.createConnection({
    host: MYSQL_HOST,
    port: MYSQL_PORT,
    user: MYSQL_USER,
    password: MYSQL_PASSWORD,
  });

  try {
    await adminConnection.query(`CREATE DATABASE IF NOT EXISTS ${quoteIdentifier(dbName)}`);
  } finally {
    await adminConnection.end();
  }
}

async function getPoolForDb(dbName, createIfMissing = true) {
  if (!activePool || activeDbName !== dbName) {
    if (createIfMissing) {
      await ensureDatabase(dbName);
    }

    activePool = mysql.createPool({
      host: MYSQL_HOST,
      port: MYSQL_PORT,
      user: MYSQL_USER,
      password: MYSQL_PASSWORD,
      database: dbName,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });
    activeDbName = dbName;
  }

  return activePool;
}

async function getTablePayload(pool, tableName) {
  const [columns] = await pool.query(`SHOW COLUMNS FROM ${quoteIdentifier(tableName)}`);
  const [rows] = await pool.query(`SELECT * FROM ${quoteIdentifier(tableName)}`);
  return {
    name: tableName,
    columns: columns.map((column) => ({
      name: column.Field,
      type: mapSqlTypeToUi(column.Type),
    })),
    rows: rows.map((row) => ({ ...row })),
    createdAt: new Date().toISOString(),
  };
}

app.get('/api/health', async (_req, res) => {
  try {
    const pool = await getPoolForDb(sanitizeDbName(DEFAULT_DB), true);
    const connection = await pool.getConnection();
    await connection.ping();
    connection.release();
    res.json({ ok: true, database: activeDbName });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.post('/api/connect', async (req, res) => {
  try {
    const dbName = sanitizeDbName(req.body?.dbName || DEFAULT_DB);
    await getPoolForDb(dbName, true);
    res.json({ ok: true, dbName });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.get('/api/tables', async (req, res) => {
  try {
    const dbName = sanitizeDbName(req.query.dbName || DEFAULT_DB);
    const pool = await getPoolForDb(dbName, true);
    const [tables] = await pool.query('SHOW TABLES');
    const tableNames = tables.map((row) => Object.values(row)[0]);

    const payload = [];
    for (const tableName of tableNames) {
      payload.push(await getTablePayload(pool, tableName));
    }

    res.json({ tables: payload });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.post('/api/tables', async (req, res) => {
  try {
    const dbName = sanitizeDbName(req.body?.dbName || DEFAULT_DB);
    const tableName = String(req.body?.tableName || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    const columns = Array.isArray(req.body?.columns) ? req.body.columns : [];

    if (!tableName || columns.length === 0) {
      return res.status(400).json({ ok: false, error: 'Table name and at least one column are required.' });
    }

    const pool = await getPoolForDb(dbName, true);
    const columnSql = columns
      .map((column) => `${quoteIdentifier(column.name)} ${mapTypeToSql(column.type)}`)
      .join(', ');

    await pool.query(`CREATE TABLE IF NOT EXISTS ${quoteIdentifier(tableName)} (${columnSql})`);
    const tablePayload = await getTablePayload(pool, tableName);
    res.json({ ok: true, table: tablePayload });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.delete('/api/tables/:tableName', async (req, res) => {
  try {
    const dbName = sanitizeDbName(req.query.dbName || DEFAULT_DB);
    const pool = await getPoolForDb(dbName, true);
    const tableName = String(req.params.tableName || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!tableName) {
      return res.status(400).json({ ok: false, error: 'Table name is required.' });
    }

    await pool.query(`DROP TABLE IF EXISTS ${quoteIdentifier(tableName)}`);
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.post('/api/tables/:tableName/rows', async (req, res) => {
  try {
    const dbName = sanitizeDbName(req.body?.dbName || DEFAULT_DB);
    const tableName = String(req.params.tableName || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const mode = req.body?.mode || 'append';

    if (!tableName || rows.length === 0) {
      return res.status(400).json({ ok: false, error: 'Table name and rows are required.' });
    }

    const pool = await getPoolForDb(dbName, true);
    const [columns] = await pool.query(`SHOW COLUMNS FROM ${quoteIdentifier(tableName)}`);
    const availableColumns = columns.map((column) => column.Field);

    if (mode === 'truncate' || mode === 'replace') {
      await pool.query(`TRUNCATE TABLE ${quoteIdentifier(tableName)}`);
    }

    for (const row of rows) {
      const filteredRow = Object.fromEntries(
        Object.entries(row).filter(([key]) => availableColumns.includes(key))
      );

      if (Object.keys(filteredRow).length === 0) {
        continue;
      }

      const columnNames = Object.keys(filteredRow);
      const placeholders = columnNames.map(() => '?').join(', ');
      const values = columnNames.map((column) => normalizeValue(filteredRow[column]));
      await pool.query(`INSERT INTO ${quoteIdentifier(tableName)} (${columnNames.map(quoteIdentifier).join(', ')}) VALUES (${placeholders})`, values);
    }

    const tablePayload = await getTablePayload(pool, tableName);
    res.json({ ok: true, table: tablePayload });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.delete('/api/tables/:tableName/rows/:rowIndex', async (req, res) => {
  try {
    const dbName = sanitizeDbName(req.body?.dbName || DEFAULT_DB);
    const tableName = String(req.params.tableName || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    const rowIndex = Number(req.params.rowIndex || 0);
    if (!tableName) {
      return res.status(400).json({ ok: false, error: 'Table name is required.' });
    }

    const pool = await getPoolForDb(dbName, true);
    const [rows] = await pool.query(`SELECT * FROM ${quoteIdentifier(tableName)}`);
    const targetRow = rows[rowIndex];
    if (!targetRow) {
      return res.status(404).json({ ok: false, error: 'Row not found.' });
    }

    const availableColumns = Object.keys(targetRow);
    const primaryKey = availableColumns.find((column) => column === 'id');
    const whereColumns = primaryKey ? [primaryKey] : availableColumns;
    const whereClause = whereColumns.map((column) => `${quoteIdentifier(column)} = ?`).join(' AND ');
    const values = whereColumns.map((column) => normalizeValue(targetRow[column]));

    await pool.query(`DELETE FROM ${quoteIdentifier(tableName)} WHERE ${whereClause} LIMIT 1`, values);
    const tablePayload = await getTablePayload(pool, tableName);
    res.json({ ok: true, table: tablePayload });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.delete('/api/tables/:tableName/rows', async (req, res) => {
  try {
    const dbName = sanitizeDbName(req.query.dbName || DEFAULT_DB);
    const tableName = String(req.params.tableName || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!tableName) {
      return res.status(400).json({ ok: false, error: 'Table name is required.' });
    }

    const pool = await getPoolForDb(dbName, true);
    await pool.query(`TRUNCATE TABLE ${quoteIdentifier(tableName)}`);
    const tablePayload = await getTablePayload(pool, tableName);
    res.json({ ok: true, table: tablePayload });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.post('/api/seed', async (req, res) => {
  try {
    const dbName = sanitizeDbName(req.body?.dbName || DEFAULT_DB);
    const pool = await getPoolForDb(dbName, true);

    const sampleTables = [
      {
        name: 'customers',
        columns: [
          { name: 'id', type: 'INTEGER' },
          { name: 'name', type: 'TEXT' },
          { name: 'email', type: 'TEXT' },
          { name: 'status', type: 'TEXT' },
          { name: 'revenue', type: 'REAL' },
        ],
        rows: [
          { id: 101, name: 'Alice Smith', email: 'alice@enterprise.com', status: 'ACTIVE', revenue: 12450.5 },
          { id: 102, name: 'Bob Johnson', email: 'bob@techcorp.io', status: 'ACTIVE', revenue: 8300 },
        ],
      },
      {
        name: 'products',
        columns: [
          { name: 'sku', type: 'TEXT' },
          { name: 'title', type: 'TEXT' },
          { name: 'category', type: 'TEXT' },
          { name: 'stock', type: 'INTEGER' },
          { name: 'price', type: 'REAL' },
        ],
        rows: [
          { sku: 'PROD-SK-01', title: 'Enterprise Cloud Suite', category: 'Software', stock: 500, price: 149 },
          { sku: 'PROD-SK-02', title: 'Developer API Console', category: 'Infrastructure', stock: 1200, price: 49.99 },
        ],
      },
    ];

    for (const table of sampleTables) {
      const columnSql = table.columns.map((column) => `${quoteIdentifier(column.name)} ${mapTypeToSql(column.type)}`).join(', ');
      await pool.query(`CREATE TABLE IF NOT EXISTS ${quoteIdentifier(table.name)} (${columnSql})`);
      await pool.query(`TRUNCATE TABLE ${quoteIdentifier(table.name)}`);

      for (const row of table.rows) {
        const columnNames = Object.keys(row);
        const placeholders = columnNames.map(() => '?').join(', ');
        const values = columnNames.map((column) => normalizeValue(row[column]));
        await pool.query(`INSERT INTO ${quoteIdentifier(table.name)} (${columnNames.map(quoteIdentifier).join(', ')}) VALUES (${placeholders})`, values);
      }
    }

    const [tables] = await pool.query('SHOW TABLES');
    const tableNames = tables.map((row) => Object.values(row)[0]);
    const payload = [];
    for (const tableName of tableNames) {
      payload.push(await getTablePayload(pool, tableName));
    }

    res.json({ ok: true, tables: payload });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.listen(API_PORT, () => {
  console.log(`MySQL API server listening on http://127.0.0.1:${API_PORT}`);
});
