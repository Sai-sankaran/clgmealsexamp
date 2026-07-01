import { useState } from 'react';
import { Database, Plus, Trash2, Key, Info, ChevronDown, ChevronRight, RefreshCw, Layers, PlusCircle, Check } from 'lucide-react';
import { DbTable, DbColumn, MysqlConnectionConfig } from '../types';

interface SidebarProps {
  dbName: string;
  setDbName: (name: string) => void;
  isConnected: boolean;
  onConnect: (name: string) => void;
  onDisconnect: () => void;
  storageMode: 'sql' | 'json';
  setStorageMode: (mode: 'sql' | 'json') => void;
  sqlConfig: MysqlConnectionConfig;
  setSqlConfig: (config: MysqlConnectionConfig) => void;
  jsonFilename: string;
  setJsonFilename: (name: string) => void;
  tables: DbTable[];
  onCreateTable: (tableName: string, columns: DbColumn[]) => void;
  onDeleteTable: (tableName: string) => void;
  onSeedDatabase: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export default function Sidebar({
  dbName,
  setDbName,
  isConnected,
  onConnect,
  onDisconnect,
  storageMode,
  setStorageMode,
  sqlConfig,
  setSqlConfig,
  jsonFilename,
  setJsonFilename,
  tables,
  onCreateTable,
  onDeleteTable,
  onSeedDatabase,
  showToast,
}: SidebarProps) {
  const [inputDbName, setInputDbName] = useState(dbName);
  const [showTableCreator, setShowTableCreator] = useState(false);
  const [newTableName, setNewTableName] = useState('');
  const [newColumns, setNewColumns] = useState<DbColumn[]>([
    { name: 'id', type: 'INTEGER' },
    { name: 'name', type: 'TEXT' },
  ]);
  const [expandedTable, setExpandedTable] = useState<string | null>(null);

  const handleConnect = () => {
    const formatted = inputDbName.trim();
    if (!formatted) {
      showToast('Please specify a database filename', 'warning');
      return;
    }
    onConnect(formatted);
  };

  const handleAddColumn = () => {
    setNewColumns([...newColumns, { name: '', type: 'TEXT' }]);
  };

  const handleRemoveColumn = (index: number) => {
    if (newColumns.length <= 1) {
      showToast('A table must have at least one column', 'warning');
      return;
    }
    setNewColumns(newColumns.filter((_, i) => i !== index));
  };

  const handleColumnChange = (index: number, field: keyof DbColumn, value: string) => {
    const updated = [...newColumns];
    if (field === 'name') {
      updated[index].name = value.replace(/[^a-zA-Z0-9_]/g, ''); // sanitize database column name
    } else {
      updated[index].type = value as DbColumn['type'];
    }
    setNewColumns(updated);
  };

  const handleCreateTableSubmit = () => {
    const nameFormatted = newTableName.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!nameFormatted) {
      showToast('Please provide a valid table name', 'warning');
      return;
    }

    if (tables.some(t => t.name.toLowerCase() === nameFormatted)) {
      showToast(`Table "${nameFormatted}" already exists`, 'error');
      return;
    }

    // validate columns
    const columnsToCreate: DbColumn[] = [];
    const colNamesSet = new Set<string>();

    for (const col of newColumns) {
      const colName = col.name.trim().toLowerCase();
      if (!colName) {
        showToast('Column names cannot be empty', 'warning');
        return;
      }
      if (colNamesSet.has(colName)) {
        showToast(`Duplicate column name: "${colName}"`, 'warning');
        return;
      }
      colNamesSet.add(colName);
      columnsToCreate.push({ name: colName, type: col.type });
    }

    onCreateTable(nameFormatted, columnsToCreate);
    setNewTableName('');
    setNewColumns([
      { name: 'id', type: 'INTEGER' },
      { name: 'name', type: 'TEXT' },
    ]);
    setShowTableCreator(false);
  };

  const toggleTableExpand = (name: string) => {
    setExpandedTable(expandedTable === name ? null : name);
  };

  return (
    <aside className="flex flex-col gap-5 w-full">
      {/* 1. DATABASE CONFIGURATION */}
      <div className="bg-white border border-[#E5E2DA] rounded-lg overflow-hidden shadow-sm">
        {/* Sidebar Header */}
        <div className="bg-[#2D2D2D] p-4 text-white flex items-center gap-3">
          <Database className="w-4 h-4 shrink-0" />
          <div>
            <h2 className="font-sans font-semibold text-sm leading-tight">Database Engine</h2>
            <p className="text-gray-300 font-sans text-[9px] font-medium tracking-[0.08em] uppercase mt-0.5">
              MySQL API Engine
            </p>
          </div>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label className="text-[10px] font-bold text-[#6B6B6B] uppercase tracking-wider font-sans">
              Storage Mode
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStorageMode('sql')}
                className={`rounded-md border px-2 py-2 text-[10px] font-semibold uppercase tracking-wide ${storageMode === 'sql' ? 'border-[#2D2D2D] bg-[#2D2D2D] text-white' : 'border-[#E5E2DA] bg-white text-[#2D2D2D]'}`}
              >
                MySQL
              </button>
              <button
                type="button"
                onClick={() => setStorageMode('json')}
                className={`rounded-md border px-2 py-2 text-[10px] font-semibold uppercase tracking-wide ${storageMode === 'json' ? 'border-[#2D2D2D] bg-[#2D2D2D] text-white' : 'border-[#E5E2DA] bg-white text-[#2D2D2D]'}`}
              >
                JSON File
              </button>
            </div>
          </div>

          <div className="rounded-md border border-[#E5E2DA] bg-brand-50 p-3 text-[11px] text-[#6B6B6B]">
            <div className="flex items-center gap-2 font-semibold text-[#2D2D2D]">
              <span className={`h-2 w-2 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-gray-300'}`} />
              {storageMode === 'sql' ? (isConnected ? 'MySQL connected' : 'MySQL disconnected') : (isConnected ? 'JSON fallback active' : 'JSON fallback inactive')}
            </div>
            <p className="mt-1 leading-relaxed">
              {storageMode === 'sql'
                ? 'Provide your MySQL host, user, and database info below.'
                : 'Data is stored in a single local JSON file in your browser.'}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-bold text-[#6B6B6B] uppercase tracking-wider font-sans">
              Active Database Name
            </label>
            <div className="relative">
              <input
                type="text"
                value={inputDbName}
                onChange={(e) => setInputDbName(e.target.value)}
                disabled={isConnected}
                placeholder="e.g. enterprise_db"
                className="w-full bg-brand-50 border border-[#E5E2DA] disabled:bg-[#F2F0EB]/60 disabled:text-gray-400 rounded-md py-2 px-3 pr-12 text-xs text-[#2D2D2D] font-mono focus:outline-none focus:border-[#2D2D2D] focus:bg-white transition-all"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-mono text-xs pointer-events-none">
                DB
              </span>
            </div>
            <p className="text-[11px] text-[#828079] leading-relaxed font-sans">
              {storageMode === 'sql'
                ? 'Remote MySQL sandbox: changes are synced instantly to your configured database server.'
                : 'Local JSON fallback: changes are persisted to a single file in your browser storage.'}
            </p>
          </div>

          {storageMode === 'sql' ? (
            <div className="grid grid-cols-1 gap-2">
              <input
                type="text"
                value={sqlConfig.host}
                onChange={(e) => setSqlConfig({ ...sqlConfig, host: e.target.value })}
                placeholder="Host"
                className="w-full bg-white border border-[#E5E2DA] rounded-md py-2 px-3 text-xs text-[#2D2D2D] font-mono"
              />
              <input
                type="text"
                value={sqlConfig.port}
                onChange={(e) => setSqlConfig({ ...sqlConfig, port: e.target.value })}
                placeholder="Port"
                className="w-full bg-white border border-[#E5E2DA] rounded-md py-2 px-3 text-xs text-[#2D2D2D] font-mono"
              />
              <input
                type="text"
                value={sqlConfig.user}
                onChange={(e) => setSqlConfig({ ...sqlConfig, user: e.target.value })}
                placeholder="User"
                className="w-full bg-white border border-[#E5E2DA] rounded-md py-2 px-3 text-xs text-[#2D2D2D] font-mono"
              />
              <input
                type="password"
                value={sqlConfig.password}
                onChange={(e) => setSqlConfig({ ...sqlConfig, password: e.target.value })}
                placeholder="Password"
                className="w-full bg-white border border-[#E5E2DA] rounded-md py-2 px-3 text-xs text-[#2D2D2D] font-mono"
              />
              <input
                type="text"
                value={sqlConfig.database}
                onChange={(e) => setSqlConfig({ ...sqlConfig, database: e.target.value })}
                placeholder="Database"
                className="w-full bg-white border border-[#E5E2DA] rounded-md py-2 px-3 text-xs text-[#2D2D2D] font-mono"
              />
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-bold text-[#6B6B6B] uppercase tracking-wider font-sans">
                Local JSON Filename
              </label>
              <input
                type="text"
                value={jsonFilename}
                onChange={(e) => setJsonFilename(e.target.value)}
                placeholder="e.g. app_data.json"
                className="w-full bg-white border border-[#E5E2DA] rounded-md py-2 px-3 text-xs text-[#2D2D2D] font-mono"
              />
            </div>
          )}

          <div className="flex gap-2.5 mt-1">
            {!isConnected ? (
              <button
                onClick={handleConnect}
                className="flex-1 bg-[#2D2D2D] hover:bg-black text-white font-sans font-medium text-xs py-2 px-4 rounded transition-colors cursor-pointer shadow-sm active:scale-98"
              >
                Connect Engine
              </button>
            ) : (
              <button
                onClick={onDisconnect}
                className="flex-1 bg-[#F2F0EB] hover:bg-[#E5E2DA] text-[#2D2D2D] border border-[#E5E2DA] font-sans font-medium text-xs py-2 px-4 rounded transition-colors cursor-pointer active:scale-98"
              >
                Disconnect DB
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. SCHEMA EXPLORER & CREATOR */}
      {isConnected && (
        <div className="bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#2D2D2D]" />
              <h3 className="font-sans font-semibold text-gray-900 text-sm">Schema Tables</h3>
              <span className="bg-brand-100 text-[#6B6B6B] font-mono text-[10px] font-bold px-1.5 py-0.5 rounded">
                {tables.length}
              </span>
            </div>

            <button
              onClick={() => setShowTableCreator(!showTableCreator)}
              className="flex items-center gap-1 text-xs font-semibold text-[#2D2D2D] hover:underline cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              New Table
            </button>
          </div>

          {/* Quick Seed Button if DB is empty */}
          {tables.length === 0 && !showTableCreator && (
            <div className="bg-brand-100/50 border border-[#E5E2DA] rounded-lg p-3.5 text-center flex flex-col gap-2.5">
              <p className="text-xs text-[#2D2D2D] leading-relaxed font-sans font-medium">
                Your sandbox database is empty. Would you like to seed default corporate datasets?
              </p>
              <button
                onClick={onSeedDatabase}
                className="mx-auto bg-[#2D2D2D] hover:bg-black text-white font-sans font-medium text-[10px] tracking-wide uppercase py-1.5 px-3 rounded shadow-sm transition-colors cursor-pointer"
              >
                Seed Sample Tables
              </button>
            </div>
          )}

          {/* New Table Creator Panel */}
          {showTableCreator && (
            <div className="bg-brand-50 border border-[#E5E2DA] rounded-lg p-4 flex flex-col gap-3.5 animate-fadeIn">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-[#6B6B6B] uppercase tracking-wider font-sans">
                  Design Table Schema
                </span>
                <button
                  onClick={() => setShowTableCreator(false)}
                  className="text-xs text-gray-400 hover:text-gray-600 font-sans"
                >
                  Cancel
                </button>
              </div>

              <div className="flex flex-col gap-1">
                <input
                  type="text"
                  placeholder="e.g. target_employees"
                  value={newTableName}
                  onChange={(e) => setNewTableName(e.target.value)}
                  className="w-full bg-white border border-[#E5E2DA] rounded-md py-2 px-3 text-xs text-[#2D2D2D] font-mono focus:outline-none focus:border-[#2D2D2D] transition-all"
                />
              </div>

              <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  Columns Structure
                </span>

                {newColumns.map((col, index) => (
                  <div key={index} className="flex gap-1.5 items-center">
                    <input
                      type="text"
                      placeholder="column_name"
                      value={col.name}
                      onChange={(e) => handleColumnChange(index, 'name', e.target.value)}
                      className="flex-1 bg-white border border-[#E5E2DA] rounded-md py-1.5 px-2.5 text-[11px] font-mono focus:outline-none focus:border-[#2D2D2D] transition-all"
                    />

                    <select
                      value={col.type}
                      onChange={(e) => handleColumnChange(index, 'type', e.target.value)}
                      className="bg-white border border-[#E5E2DA] rounded-md py-1.5 px-1.5 text-[10px] font-mono text-gray-600 focus:outline-none focus:border-[#2D2D2D] transition-all"
                    >
                      <option value="TEXT">TEXT</option>
                      <option value="INTEGER">INTEGER</option>
                      <option value="REAL">REAL</option>
                      <option value="BOOLEAN">BOOLEAN</option>
                    </select>

                    <button
                      onClick={() => handleRemoveColumn(index)}
                      className="text-gray-400 hover:text-rose-500 transition-colors p-1 rounded hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 justify-between items-center pt-2.5 border-t border-[#E5E2DA]">
                <button
                  onClick={handleAddColumn}
                  className="text-[10px] font-bold text-[#2D2D2D] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Column
                </button>

                <button
                  onClick={handleCreateTableSubmit}
                  className="bg-[#2D2D2D] hover:bg-black text-white text-[10px] font-bold uppercase tracking-wider py-1.5 px-3 rounded shadow-sm transition-colors cursor-pointer"
                >
                  Create Schema
                </button>
              </div>
            </div>
          )}

          {/* Tables Schema Listing */}
          <div className="flex flex-col gap-2.5 max-h-96 overflow-y-auto pr-1">
            {tables.map((table) => {
              const isExpanded = expandedTable === table.name;
              return (
                <div
                  key={table.name}
                  className={`border rounded-lg transition-all duration-200 overflow-hidden ${
                    isExpanded ? 'border-[#2D2D2D] bg-[#F2F0EB]/30 shadow-sm' : 'border-[#E5E2DA] hover:border-gray-400 bg-white'
                  }`}
                >
                  {/* Table Header Button */}
                  <div className="flex items-center justify-between p-3 cursor-pointer select-none" onClick={() => toggleTableExpand(table.name)}>
                    <div className="flex items-center gap-2 min-w-0">
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-[#2D2D2D] shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <span className="font-mono text-xs font-bold text-gray-800 block truncate leading-tight">
                          {table.name}
                        </span>
                        <span className="text-[10px] font-sans font-medium text-gray-400 block mt-0.5">
                          {table.rows.length} records • {table.columns.length} columns
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Are you sure you want to drop the table "${table.name}"? This action cannot be undone.`)) {
                          onDeleteTable(table.name);
                        }
                      }}
                      className="text-gray-300 hover:text-rose-500 hover:bg-rose-50 p-1.5 rounded transition-all shrink-0 cursor-pointer"
                      title="Drop table"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Columns Detail */}
                  {isExpanded && (
                    <div className="px-3 pb-3 pt-1 border-t border-dashed border-[#E5E2DA] bg-white/70">
                      <div className="text-[9px] font-bold text-[#6B6B6B] uppercase tracking-wider mb-2 font-sans">
                        Schema Columns Layout
                      </div>
                      <div className="grid grid-cols-1 gap-1.5">
                        {table.columns.map((col) => (
                          <div
                            key={col.name}
                            className="flex items-center justify-between bg-brand-50 rounded px-2.5 py-1.5 border border-[#E5E2DA]"
                          >
                            <span className="font-mono text-[11px] font-medium text-gray-700 truncate mr-2">
                              {col.name}
                            </span>
                            <span className="font-mono text-[9px] font-bold text-[#6B6B6B] bg-[#E5E2DA] px-1.5 py-0.5 rounded shrink-0">
                              {col.type}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {tables.length === 0 && !showTableCreator && (
              <div className="text-center py-6 border border-dashed border-[#E5E2DA] rounded-lg">
                <Info className="w-5 h-5 text-gray-300 mx-auto mb-1.5" />
                <span className="text-xs text-gray-400 font-sans block">
                  No tables inside MySQL database
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
