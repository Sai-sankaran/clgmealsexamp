import { useState, useEffect } from 'react';
import { FileSpreadsheet, Database, Layers, ArrowLeftRight, Clock, Info, CheckCircle2, ChevronRight } from 'lucide-react';
import Sidebar from './components/Sidebar';
import ImportTab from './components/ImportTab';
import ExportTab from './components/ExportTab';
import ExplorerTab from './components/ExplorerTab';
import Toast from './components/Toast';
import { connectToDatabase, createTable, deleteRow, deleteTable, fetchTables, importRows, seedDatabase, truncateTable } from './lib/api';
import { DbTable, DbColumn, ColumnMapping, ToastMessage, MysqlConnectionConfig } from './types';

const STORAGE_PREFIX = 'excel_db_studio_json_';

const DEFAULT_SQL_CONFIG: MysqlConnectionConfig = {
  host: '127.0.0.1',
  port: '3306',
  user: 'root',
  password: '',
  database: 'excel_db_studio',
};

export default function App() {
  const [dbName, setDbName] = useState<string>('excel_db_studio');
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [storageMode, setStorageMode] = useState<'sql' | 'json'>('sql');
  const [sqlConfig, setSqlConfig] = useState<MysqlConnectionConfig>(DEFAULT_SQL_CONFIG);
  const [jsonFilename, setJsonFilename] = useState<string>('excel_db_studio.json');
  const [tables, setTables] = useState<DbTable[]>([]);
  const [activeTab, setActiveTab] = useState<'import' | 'export' | 'explorer'>('import');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [utcTime, setUtcTime] = useState<string>('');

  // Keep a real-time UTC clock in the header for premium operational feel
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setUtcTime(now.toUTCString().replace('GMT', 'UTC'));
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  // Show Toast Manager
  const showToast = (message: string, type: ToastMessage['type'] = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const loadTables = async (name: string) => {
    if (storageMode === 'json') {
      const stored = localStorage.getItem(`${STORAGE_PREFIX}${jsonFilename}`);
      if (stored) {
        try {
          setTables(JSON.parse(stored) as DbTable[]);
        } catch {
          showToast('Failed to load JSON database. Starting with an empty local file.', 'warning');
          setTables([]);
        }
      } else {
        setTables([]);
      }
      return;
    }

    try {
      const response = await fetchTables(name, sqlConfig);
      setTables(response.tables as DbTable[]);
    } catch (error) {
      showToast('Failed to load tables from MySQL.', 'warning');
      setTables([]);
    }
  };

  useEffect(() => {
    if (isConnected) {
      loadTables(dbName);
    } else {
      setTables([]);
    }
  }, [dbName, isConnected, storageMode, jsonFilename, sqlConfig]);

  const saveTablesState = (updatedTables: DbTable[]) => {
    if (storageMode === 'json') {
      setTables(updatedTables);
      localStorage.setItem(`${STORAGE_PREFIX}${jsonFilename}`, JSON.stringify(updatedTables));
      return;
    }
    setTables(updatedTables);
  };

  const handleConnect = async (name: string) => {
    const normalizedName = name.trim();
    if (!normalizedName) {
      showToast(storageMode === 'sql' ? 'Please specify a MySQL database name.' : 'Please specify a JSON file name.', 'warning');
      return;
    }

    if (storageMode === 'json') {
      const finalFilename = normalizedName.endsWith('.json') ? normalizedName : `${normalizedName}.json`;
      setJsonFilename(finalFilename);
      setDbName(finalFilename);
      setIsConnected(true);
      showToast(`JSON fallback connected to: "${finalFilename}"`, 'success');
      return;
    }

    try {
      await connectToDatabase(normalizedName, sqlConfig);
      setDbName(normalizedName);
      setIsConnected(true);
      showToast(`Connected to MySQL database: "${normalizedName}"`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to connect to MySQL.', 'error');
    }
  };

  const handleDisconnect = () => {
    setIsConnected(false);
    setTables([]);
    showToast(storageMode === 'sql' ? 'MySQL connection disconnected safely.' : 'JSON fallback disconnected safely.', 'info');
  };

  const seedDefaultTables = async () => {
    if (storageMode === 'json') {
      const sampleTables: DbTable[] = [
        {
          name: 'customers',
          createdAt: new Date().toISOString(),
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
          createdAt: new Date().toISOString(),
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
      saveTablesState(sampleTables);
      showToast('Sample corporate tables seeded into local JSON fallback.', 'success');
      return;
    }

    try {
      const response = await seedDatabase(dbName, sqlConfig);
      setTables(response.tables as DbTable[]);
      showToast('Sample corporate tables seeded in MySQL.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to seed MySQL database.', 'error');
    }
  };

  const handleCreateTable = async (tableName: string, columns: DbColumn[]) => {
    if (storageMode === 'json') {
      const newTable: DbTable = {
        name: tableName,
        columns,
        rows: [],
        createdAt: new Date().toISOString(),
      };
      const updated = [...tables, newTable];
      saveTablesState(updated);
      showToast(`Database schema "${tableName}" created successfully.`, 'success');
      return;
    }

    try {
      const response = await createTable(dbName, tableName, columns, sqlConfig);
      setTables((prev) => [...prev.filter((table) => table.name !== tableName), response.table as DbTable]);
      showToast(`Database schema "${tableName}" created successfully.`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to create table.', 'error');
    }
  };

  const handleDeleteTable = async (tableName: string) => {
    if (storageMode === 'json') {
      const updated = tables.filter((t) => t.name !== tableName);
      saveTablesState(updated);
      showToast(`Table schema "${tableName}" dropped from database.`, 'info');
      return;
    }

    try {
      await deleteTable(dbName, tableName, sqlConfig);
      setTables((prev) => prev.filter((t) => t.name !== tableName));
      showToast(`Table schema "${tableName}" dropped from database.`, 'info');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to delete table.', 'error');
    }
  };

  const handleDeleteRow = async (tableName: string, rowIndex: number) => {
    if (storageMode === 'json') {
      const updated = tables.map((table) => {
        if (table.name === tableName) {
          return { ...table, rows: table.rows.filter((_, idx) => idx !== rowIndex) };
        }
        return table;
      });
      saveTablesState(updated);
      return;
    }

    try {
      const response = await deleteRow(dbName, tableName, rowIndex, sqlConfig);
      setTables((prev) => prev.map((table) => table.name === tableName ? response.table as DbTable : table));
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to delete row.', 'error');
    }
  };

  const handleTruncateTable = async (tableName: string) => {
    if (storageMode === 'json') {
      const updated = tables.map((table) => table.name === tableName ? { ...table, rows: [] } : table);
      saveTablesState(updated);
      return;
    }

    try {
      const response = await truncateTable(dbName, tableName, sqlConfig);
      setTables((prev) => prev.map((table) => table.name === tableName ? response.table as DbTable : table));
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to truncate table.', 'error');
    }
  };

  // EXCEL INTEGRATION IMPORT ENGINE
  const handleImportData = async (
    tableName: string,
    sheetName: string,
    columnMappings: ColumnMapping[],
    mode: 'append' | 'truncate' | 'replace',
    rawRows: any[][]
  ) => {
    const targetTable = tables.find((t) => t.name === tableName);
    if (!targetTable) {
      showToast('Destination table schema does not exist.', 'error');
      return;
    }

    // Identify active mappings (where DB target is not ignored)
    const activeMappings = columnMappings.filter((m) => m.dbColumn !== '__IGNORE__');
    const sourceColumns = columnMappings.map((m) => m.excelColumn);

    const importedRowsList: Record<string, any>[] = [];

    rawRows.forEach((rowArray) => {
      // Create empty row record object
      const record: Record<string, any> = {};
      let hasDataValue = false;

      activeMappings.forEach((mapping) => {
        // Find index of excelColumn inside sheet columns
        const colIdx = sourceColumns.indexOf(mapping.excelColumn);
        if (colIdx !== -1) {
          const rawVal = rowArray[colIdx];
          
          if (rawVal !== undefined && rawVal !== null && rawVal !== '') {
            hasDataValue = true;
            
            // Safe parse cell value according to target column database type
            const targetColSchema = targetTable.columns.find((c) => c.name === mapping.dbColumn);
            const type = targetColSchema ? targetColSchema.type : 'TEXT';

            if (type === 'INTEGER') {
              const num = parseInt(rawVal, 10);
              record[mapping.dbColumn] = isNaN(num) ? 0 : num;
            } else if (type === 'REAL') {
              const num = parseFloat(rawVal);
              record[mapping.dbColumn] = isNaN(num) ? 0.0 : num;
            } else if (type === 'BOOLEAN') {
              record[mapping.dbColumn] =
                rawVal === true ||
                String(rawVal).toLowerCase() === 'true' ||
                String(rawVal) === '1';
            } else {
              record[mapping.dbColumn] = String(rawVal).trim();
            }
          } else {
            // Null or missing value
            record[mapping.dbColumn] = null;
          }
        }
      });

      // Avoid inserting completely empty rows
      if (hasDataValue) {
        importedRowsList.push(record);
      }
    });

    if (storageMode === 'json') {
      const updated = tables.map((table) => {
        if (table.name === tableName) {
          const finalRows = mode === 'truncate' || mode === 'replace' ? importedRowsList : [...table.rows, ...importedRowsList];
          return { ...table, rows: finalRows };
        }
        return table;
      });
      saveTablesState(updated);
      showToast(
        `Successfully integrated ${importedRowsList.length} rows into "${tableName}" from sheet "${sheetName}".`,
        'success'
      );
      return;
    }

    try {
      const response = await importRows(dbName, tableName, importedRowsList, mode, sqlConfig);
      setTables((prev) => prev.map((table) => table.name === tableName ? response.table as DbTable : table));
      showToast(
        `Successfully integrated ${importedRowsList.length} rows into "${tableName}" from sheet "${sheetName}".`,
        'success'
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to import rows.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-brand-50 flex flex-col font-sans select-none antialiased text-[#2D2D2D]">
      
      {/* 1. APP HEADER */}
      <header className="bg-white/80 border-b border-[#E5E2DA] backdrop-blur-md px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-brand-500 rounded flex items-center justify-center text-white font-bold shadow-sm">
            <FileSpreadsheet className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-sans font-semibold text-base text-gray-900 tracking-tight leading-none">
                Excel DB Studio
              </h1>
              <span className="bg-brand-100 text-[#6B6B6B] font-mono text-[9px] font-bold px-1.5 py-0.5 rounded leading-none">
                v1.2 // STABLE
              </span>
            </div>
            <p className="text-[10px] text-[#828079] font-sans tracking-[0.08em] uppercase mt-1">
              Sandbox Refined Integrations
            </p>
          </div>
        </div>

        {/* UTILS PANEL */}
        <div className="flex items-center gap-4">
          {/* UTC Clock */}
          <div className="hidden md:flex items-center gap-1.5 bg-brand-100/50 border border-[#E5E2DA] rounded-md px-3 py-1.5 text-[#6B6B6B] font-mono text-[10px] font-medium">
            <Clock className="w-3.5 h-3.5 text-[#A19E95]" />
            <span>{utcTime || 'Syncing UTC...'}</span>
          </div>

          {/* Connected badge */}
          <div className="bg-white border border-[#E5E2DA] rounded-md py-1.5 px-3 flex items-center gap-2 font-sans font-medium text-xs text-[#2D2D2D] shadow-sm">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isConnected ? 'bg-emerald-500' : 'bg-gray-300'
              }`}
            />
            <span className="font-mono text-[11px] font-semibold text-[#6B6B6B] truncate max-w-44">
              {isConnected ? `${storageMode === 'sql' ? 'SQL' : 'JSON'}: ${dbName}` : 'Disconnected'}
            </span>
          </div>
        </div>
      </header>

      {/* 2. DASHBOARD BODY */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* SIDEBAR MANAGER */}
        <div className="lg:col-span-4 xl:col-span-3 h-fit">
          <Sidebar
            dbName={dbName}
            setDbName={setDbName}
            isConnected={isConnected}
            onConnect={handleConnect}
            onDisconnect={handleDisconnect}
            storageMode={storageMode}
            setStorageMode={setStorageMode}
            sqlConfig={sqlConfig}
            setSqlConfig={setSqlConfig}
            jsonFilename={jsonFilename}
            setJsonFilename={setJsonFilename}
            tables={tables}
            onCreateTable={handleCreateTable}
            onDeleteTable={handleDeleteTable}
            onSeedDatabase={seedDefaultTables}
            showToast={showToast}
          />
        </div>

        {/* WORKSPACE CONTENT AREA */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-6">
          
          {/* NAV TABS SELECTOR (Clean text border style matching minimalism) */}
          <nav className="border-b border-[#E5E2DA] flex gap-6 w-full pb-0 bg-transparent mb-1">
            <button
              onClick={() => setActiveTab('import')}
              className={`py-2.5 px-1 text-xs font-semibold font-sans border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'import'
                  ? 'border-[#2D2D2D] text-gray-950 font-bold'
                  : 'border-transparent text-[#6B6B6B] hover:text-[#2D2D2D]'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              Import to DB
            </button>

            <button
              onClick={() => setActiveTab('export')}
              className={`py-2.5 px-1 text-xs font-semibold font-sans border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'export'
                  ? 'border-[#2D2D2D] text-gray-950 font-bold'
                  : 'border-transparent text-[#6B6B6B] hover:text-[#2D2D2D]'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4" />
              Export to Excel
            </button>

            <button
              onClick={() => setActiveTab('explorer')}
              className={`py-2.5 px-1 text-xs font-semibold font-sans border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'explorer'
                  ? 'border-[#2D2D2D] text-gray-950 font-bold'
                  : 'border-transparent text-[#6B6B6B] hover:text-[#2D2D2D]'
              }`}
            >
              <Layers className="w-4 h-4" />
              Database Explorer
            </button>
          </nav>

          {/* ACTIVE TAB DISPLAY CARD */}
          <div className="flex-1">
            {activeTab === 'import' && (
              <ImportTab
                dbTables={tables}
                isConnected={isConnected}
                onImportData={handleImportData}
                showToast={showToast}
              />
            )}

            {activeTab === 'export' && (
              <ExportTab
                dbTables={tables}
                isConnected={isConnected}
                showToast={showToast}
              />
            )}

            {activeTab === 'explorer' && (
              <ExplorerTab
                dbTables={tables}
                isConnected={isConnected}
                onDeleteRow={handleDeleteRow}
                onTruncateTable={handleTruncateTable}
                showToast={showToast}
              />
            )}
          </div>
        </div>
      </main>

      {/* 3. POLICY / BRAND FOOTER BANNER */}
      <footer className="mt-auto bg-[#F2F0EB] border-t border-[#E5E2DA] py-6 px-8 text-[#6B6B6B]">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-[11px] leading-relaxed">
            <Info className="w-4.5 h-4.5 text-[#2D2D2D] shrink-0" />
            <p className="font-sans">
              <strong>Operational Sandboxing Policy:</strong> All spreadsheet operations are carried out through a MySQL-backed API service. No external telemetry or remote logs are processed.
            </p>
          </div>
          <span className="font-mono text-[10px] tracking-widest uppercase text-[#828079] text-center shrink-0">
            Powered by SheetJS & Inter Typography • 2026
          </span>
        </div>
      </footer>

      {/* TOAST SYSTEM POPUPS */}
      <Toast toasts={toasts} onRemove={removeToast} />
    </div>
  );
}
