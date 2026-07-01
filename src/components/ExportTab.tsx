import { useState } from 'react';
import { DownloadCloud, FileSpreadsheet, ChevronRight, HelpCircle, Table2, Info } from 'lucide-react';
import * as XLSX from 'xlsx';
import { DbTable } from '../types';

interface ExportTabProps {
  dbTables: DbTable[];
  isConnected: boolean;
  showToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export default function ExportTab({ dbTables, isConnected, showToast }: ExportTabProps) {
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [exportFormat, setExportFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const [customFilename, setCustomFilename] = useState<string>('');

  const activeTable = dbTables.find((t) => t.name === selectedTable);

  const handleExportExecute = () => {
    if (!isConnected) {
      showToast('Database is disconnected.', 'error');
      return;
    }
    if (!selectedTable || !activeTable) {
      showToast('Please select a table to export.', 'warning');
      return;
    }

    if (activeTable.rows.length === 0) {
      showToast('The selected table contains no data records to export.', 'warning');
      return;
    }

    try {
      const filename = customFilename.trim()
        ? customFilename.trim().replace(/\.[^/.]+$/, '') // remove existing extension if any
        : `${activeTable.name}_export`;

      const fullFilename = `${filename}.${exportFormat}`;

      if (exportFormat === 'xlsx') {
        // Create SheetJS Worksheet from JSON objects
        const ws = XLSX.utils.json_to_sheet(activeTable.rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, activeTable.name);
        
        // Write file and download immediately
        XLSX.writeFile(wb, fullFilename);
      } else {
        // Export to CSV
        const ws = XLSX.utils.json_to_sheet(activeTable.rows);
        const csvContent = XLSX.utils.sheet_to_csv(ws);
        
        // trigger direct blob download
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', fullFilename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }

      showToast(`Successfully generated and downloaded: "${fullFilename}"`, 'success');
    } catch (err) {
      showToast('Export failed. An unexpected error occurred.', 'error');
      console.error(err);
    }
  };

  const handleTableChange = (name: string) => {
    setSelectedTable(name);
    setCustomFilename(`${name}_export`);
  };

  return (
    <div className="flex flex-col gap-6 font-sans">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* A. Configuration Panel */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          <div className="bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm flex flex-col gap-5">
            <div>
              <h3 className="font-sans font-semibold text-gray-900 text-sm flex items-center gap-2">
                <Table2 className="w-4 h-4 text-[#2D2D2D]" />
                Table Export Settings
              </h3>
              <p className="text-[11px] text-[#828079] mt-1">
                Configure your file options to trigger a direct local export.
              </p>
            </div>

            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-[#6B6B6B] uppercase tracking-wider">
                  Select Table to Export
                </label>
                <select
                  value={selectedTable}
                  onChange={(e) => handleTableChange(e.target.value)}
                  disabled={!isConnected || dbTables.length === 0}
                  className="w-full bg-brand-50 border border-[#E5E2DA] disabled:bg-gray-100 disabled:text-gray-400 rounded-md py-2 px-3 text-xs text-[#2D2D2D] font-mono focus:outline-none focus:border-[#2D2D2D] focus:bg-white transition-all cursor-pointer"
                >
                  <option value="">-- Choose Export Table --</option>
                  {dbTables.map((table) => (
                    <option key={table.name} value={table.name}>
                      {table.name} ({table.rows.length} rows)
                    </option>
                  ))}
                </select>
              </div>

              {selectedTable && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#6B6B6B] uppercase tracking-wider">
                      Export Format
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={() => setExportFormat('xlsx')}
                        className={`py-2 px-3 rounded text-xs font-semibold border flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          exportFormat === 'xlsx'
                            ? 'border-[#2D2D2D] bg-[#F2F0EB]/50 text-[#2D2D2D] font-bold shadow-sm'
                            : 'border-[#E5E2DA] hover:border-gray-400 bg-white text-gray-600'
                        }`}
                      >
                        <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                        Excel (.xlsx)
                      </button>

                      <button
                        onClick={() => setExportFormat('csv')}
                        className={`py-2 px-3 rounded text-xs font-semibold border flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          exportFormat === 'csv'
                            ? 'border-[#2D2D2D] bg-[#F2F0EB]/50 text-[#2D2D2D] font-bold shadow-sm'
                            : 'border-[#E5E2DA] hover:border-gray-400 bg-white text-gray-600'
                        }`}
                      >
                        <Info className="w-4 h-4 text-sky-600" />
                        Delimited (.csv)
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#6B6B6B] uppercase tracking-wider">
                      Output File Name
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={customFilename}
                        onChange={(e) => setCustomFilename(e.target.value)}
                        placeholder="e.g. quarterly_financials"
                        className="w-full bg-brand-50 border border-[#E5E2DA] rounded-md py-2 px-3 pr-16 text-xs text-[#2D2D2D] font-mono focus:outline-none focus:border-[#2D2D2D] focus:bg-white transition-all"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 font-mono text-xs pointer-events-none">
                        .{exportFormat}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              onClick={handleExportExecute}
              disabled={!isConnected || !selectedTable || (activeTable && activeTable.rows.length === 0)}
              className="w-full bg-[#2D2D2D] hover:bg-black disabled:bg-gray-100 disabled:text-gray-400 font-sans font-medium text-xs text-white py-2.5 px-4 rounded transition-all cursor-pointer shadow-sm flex items-center justify-center gap-2"
            >
              <DownloadCloud className="w-4 h-4" />
              Compile & Download Spreadsheet
            </button>
          </div>
        </div>

        {/* B. Preview Panel */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="bg-white border border-[#E5E2DA] rounded-lg shadow-sm overflow-hidden flex flex-col h-full min-h-[350px]">
            <div className="p-4 border-b border-[#E5E2DA] bg-[#F2F0EB]/50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Table2 className="w-4 h-4 text-[#2D2D2D] shrink-0" />
                <h3 className="font-sans font-semibold text-gray-900 text-sm">
                  Database Table Preview: {selectedTable ? `"${selectedTable}"` : 'Select a Table'}
                </h3>
              </div>
              {activeTable && (
                <span className="bg-[#E5E2DA] text-[#2D2D2D] font-mono text-[10px] font-bold px-2 py-0.5 rounded leading-none shrink-0">
                  {activeTable.rows.length} Total Records
                </span>
              )}
            </div>

            {activeTable ? (
              activeTable.rows.length > 0 ? (
                <div className="flex-1 overflow-x-auto overflow-y-auto max-h-[360px]">
                  <table className="w-full border-collapse text-left font-sans text-xs">
                    <thead>
                      <tr className="bg-brand-50 border-b border-[#E5E2DA]">
                        {activeTable.columns.map((col) => (
                          <th
                            key={col.name}
                            className="font-mono text-[11px] font-bold text-gray-700 px-4 py-2.5 border-r border-[#E5E2DA] select-none bg-brand-50 sticky top-0"
                          >
                            {col.name}
                            <span className="block text-[9px] font-medium text-gray-400 mt-0.5">
                              {col.type}
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-150">
                      {activeTable.rows.slice(0, 8).map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-gray-50/50">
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
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-brand-50/20">
                  <Info className="w-8 h-8 text-[#2D2D2D] mb-2" />
                  <h4 className="font-sans font-bold text-gray-800 text-sm">Table Contains No Records</h4>
                  <p className="text-xs text-[#828079] max-w-sm mt-1 leading-relaxed">
                    This table currently has an active column schema, but is empty. Go to the "Import to DB" tab to load data from an Excel workbook.
                  </p>
                </div>
              )
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-brand-50/20">
                <HelpCircle className="w-8 h-8 text-gray-300 mb-2" />
                <h4 className="font-sans font-semibold text-gray-400 text-sm">No Database Table Selected</h4>
                <p className="text-xs text-gray-400 max-w-sm mt-1 leading-relaxed">
                  Select an active database table from the dropdown panel on the left to review its schema layout and preview records.
                </p>
              </div>
            )}
            
            {activeTable && activeTable.rows.length > 8 && (
              <div className="bg-brand-50 p-3 px-4 border-t border-[#E5E2DA] text-right text-[10px] font-semibold text-[#828079] font-mono leading-none">
                Showing top 8 records preview before export
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
