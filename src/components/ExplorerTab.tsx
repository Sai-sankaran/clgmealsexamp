import { useState, useMemo } from 'react';
import { Table2, Search, Trash2, ArrowLeftRight, Inbox, HelpCircle, RefreshCw, Layers } from 'lucide-react';
import { DbTable } from '../types';

interface ExplorerTabProps {
  dbTables: DbTable[];
  isConnected: boolean;
  onDeleteRow: (tableName: string, rowIndex: number) => void;
  onTruncateTable: (tableName: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export default function ExplorerTab({
  dbTables,
  isConnected,
  onDeleteRow,
  onTruncateTable,
  showToast,
}: ExplorerTabProps) {
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const rowsPerPage = 10;

  const activeTable = dbTables.find((t) => t.name === selectedTable);

  // Filter rows based on search query
  const filteredRows = useMemo(() => {
    if (!activeTable) return [];
    if (!searchQuery.trim()) return activeTable.rows.map((r, idx) => ({ ...r, __originalIndex: idx }));

    const query = searchQuery.toLowerCase().trim();
    return activeTable.rows
      .map((r, idx) => ({ ...r, __originalIndex: idx }))
      .filter((row) => {
        return Object.keys(row).some((key) => {
          if (key === '__originalIndex') return false;
          const val = row[key];
          return val !== undefined && val !== null && String(val).toLowerCase().includes(query);
        });
      });
  }, [activeTable, searchQuery]);

  // Handle pagination
  const totalPages = Math.ceil(filteredRows.length / rowsPerPage) || 1;
  const paginatedRows = useMemo(() => {
    const startIdx = (currentPage - 1) * rowsPerPage;
    return filteredRows.slice(startIdx, startIdx + rowsPerPage);
  }, [filteredRows, currentPage, rowsPerPage]);

  const handleTableChange = (name: string) => {
    setSelectedTable(name);
    setSearchQuery('');
    setCurrentPage(1);
  };

  const handleClearTable = () => {
    if (!selectedTable) return;
    if (confirm(`Are you absolutely sure you want to clear all ${activeTable?.rows.length} rows inside "${selectedTable}"?`)) {
      onTruncateTable(selectedTable);
      showToast(`Successfully cleared all records inside table "${selectedTable}"`, 'success');
      setCurrentPage(1);
    }
  };

  const handleDeleteRecord = (origIdx: number) => {
    if (!selectedTable) return;
    onDeleteRow(selectedTable, origIdx);
    showToast('Record deleted from table sandbox', 'success');
    
    // adjust pagination if needed
    const updatedFilteredLength = filteredRows.length - 1;
    const maxPage = Math.ceil(updatedFilteredLength / rowsPerPage) || 1;
    if (currentPage > maxPage) {
      setCurrentPage(maxPage);
    }
  };

  return (
    <div className="flex flex-col gap-6 font-sans">
      
      {/* 1. TABLE EXPLORER HEADER BAR */}
      <div className="bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 bg-brand-100 rounded flex items-center justify-center text-[#2D2D2D] border border-[#E5E2DA] shadow-sm shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-sans font-semibold text-gray-900 text-sm leading-tight">Database Grid Explorer</h3>
            <p className="text-[11px] text-[#828079] mt-0.5">
              Inspect database schema values, query columns, and delete sandbox rows.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedTable}
            onChange={(e) => handleTableChange(e.target.value)}
            disabled={!isConnected || dbTables.length === 0}
            className="bg-brand-50 border border-[#E5E2DA] disabled:bg-gray-100 disabled:text-gray-400 rounded-md py-2 px-3 text-xs text-[#2D2D2D] font-mono focus:outline-none focus:border-[#2D2D2D] focus:bg-white transition-all cursor-pointer shrink-0"
          >
            <option value="">-- Choose Table to Inspect --</option>
            {dbTables.map((table) => (
              <option key={table.name} value={table.name}>
                {table.name} ({table.rows.length} rows)
              </option>
            ))}
          </select>

          {activeTable && activeTable.rows.length > 0 && (
            <button
              onClick={handleClearTable}
              className="text-xs font-medium text-rose-600 hover:bg-rose-50 border border-rose-100 bg-white py-2 px-3 rounded cursor-pointer transition-colors shrink-0"
            >
              Truncate Table
            </button>
          )}
        </div>
      </div>

      {/* 2. LIVE QUERY SEARCH & DATA GRID */}
      {activeTable ? (
        <div className="bg-white border border-[#E5E2DA] rounded-lg shadow-sm overflow-hidden flex flex-col min-h-[400px]">
          
          {/* Search Box Header */}
          <div className="p-4 border-b border-[#E5E2DA] bg-[#F2F0EB]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                type="text"
                placeholder={`Search records across ${activeTable.columns.length} columns...`}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full bg-white border border-[#E5E2DA] rounded-md py-2 pl-10 pr-4 text-xs text-[#2D2D2D] placeholder-gray-400 focus:outline-none focus:border-[#2D2D2D] transition-all"
              />
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="text-[11px] font-semibold text-[#6B6B6B] font-sans">
                Found {filteredRows.length} of {activeTable.rows.length} rows
              </span>
            </div>
          </div>

          {/* Grid Table */}
          {paginatedRows.length > 0 ? (
            <div className="flex-1 overflow-x-auto overflow-y-auto max-h-[420px]">
              <table className="w-full border-collapse text-left font-sans text-xs">
                <thead>
                  <tr className="bg-[#F2F0EB]/40 border-b border-[#E5E2DA] sticky top-0 z-10">
                    <th className="px-4 py-3 bg-brand-50 border-r border-[#E5E2DA] w-12 text-center select-none font-mono text-[11px] font-bold text-gray-700">
                      #
                    </th>
                    {activeTable.columns.map((col) => (
                      <th
                        key={col.name}
                        className="font-mono text-[11px] font-bold text-gray-700 px-4 py-3 border-r border-[#E5E2DA] select-none bg-brand-50"
                      >
                        {col.name}
                        <span className="block text-[9px] font-medium text-gray-400 mt-0.5 font-mono">
                          {col.type}
                        </span>
                      </th>
                    ))}
                    <th className="px-4 py-3 bg-brand-50 text-center w-16 font-semibold text-gray-500">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-150">
                  {paginatedRows.map((row, pIdx) => {
                    const rowNum = (currentPage - 1) * rowsPerPage + pIdx + 1;
                    const origIndex = row.__originalIndex;

                    return (
                      <tr key={pIdx} className="hover:bg-gray-50/50">
                        <td className="px-4 py-2.5 border-r border-[#E5E2DA] font-mono text-[10px] text-gray-400 text-center select-none bg-brand-50">
                          {rowNum}
                        </td>
                        
                        {activeTable.columns.map((col) => {
                          const val = row[col.name];
                          return (
                            <td
                              key={col.name}
                              className="px-4 py-2.5 border-r border-[#E5E2DA] text-[#2D2D2D] font-mono text-[11px] truncate max-w-xs"
                              title={val !== undefined ? String(val) : ''}
                            >
                              {val !== undefined ? String(val) : <span className="text-gray-300 italic">NULL</span>}
                            </td>
                          );
                        })}

                        <td className="px-4 py-2.5 text-center">
                          <button
                            onClick={() => handleDeleteRecord(origIndex)}
                            className="text-gray-400 hover:text-rose-500 hover:bg-rose-50 p-1.5 rounded transition-all cursor-pointer"
                            title="Delete row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-brand-50/20">
              <Inbox className="w-10 h-10 text-gray-300 mb-2" />
              <h4 className="font-sans font-bold text-gray-800 text-sm">No Records Match Search Filter</h4>
              <p className="text-xs text-gray-400 max-w-sm mt-1 leading-relaxed">
                Adjust your query or try search terms that correspond with the column values inside table "{selectedTable}".
              </p>
            </div>
          )}

          {/* Pagination Footer */}
          {filteredRows.length > 0 && (
            <div className="bg-[#F2F0EB]/50 border-t border-[#E5E2DA] p-4 flex items-center justify-between font-sans">
              <span className="text-[11px] font-semibold text-[#6B6B6B] font-mono">
                Showing {Math.min(filteredRows.length, (currentPage - 1) * rowsPerPage + 1)}-{Math.min(filteredRows.length, currentPage * rowsPerPage)} of {filteredRows.length} matching rows
              </span>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentPage(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="px-3 py-1.5 border border-[#E5E2DA] disabled:opacity-40 hover:bg-white rounded text-xs font-semibold text-[#2D2D2D] bg-white transition-colors cursor-pointer"
                >
                  Prev
                </button>
                <span className="text-xs font-bold font-mono text-gray-700 bg-[#E5E2DA]/50 px-3 py-1.5 rounded">
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="px-3 py-1.5 border border-[#E5E2DA] disabled:opacity-40 hover:bg-white rounded text-xs font-semibold text-[#2D2D2D] bg-white transition-colors cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#E5E2DA] rounded-lg shadow-sm p-12 text-center flex flex-col items-center justify-center min-h-[400px]">
          <HelpCircle className="w-12 h-12 text-gray-300 mb-3" />
          <h4 className="font-sans font-semibold text-gray-900 text-base leading-tight">No Database Table Selected</h4>
          <p className="text-xs text-[#828079] max-w-md mt-2 leading-relaxed">
            Select an active table from the dropdown in the header to view its dataset, run search filters, and manage columns.
          </p>
        </div>
      )}
    </div>
  );
}
