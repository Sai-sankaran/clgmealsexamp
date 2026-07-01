import { useState, useRef, DragEvent, ChangeEvent } from 'react';
import { UploadCloud, CheckCircle2, ChevronRight, HelpCircle, FileSpreadsheet, ArrowRight, Table2, PlayCircle, RefreshCw } from 'lucide-react';
import * as XLSX from 'xlsx';
import { DbTable, ExcelFileData, ColumnMapping } from '../types';

interface ImportTabProps {
  dbTables: DbTable[];
  isConnected: boolean;
  onImportData: (
    tableName: string,
    sheetName: string,
    mappings: ColumnMapping[],
    importMode: 'append' | 'truncate' | 'replace',
    rows: any[][]
  ) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export default function ImportTab({
  dbTables,
  isConnected,
  onImportData,
  showToast,
}: ImportTabProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [excelData, setExcelData] = useState<ExcelFileData | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [targetTable, setTargetTable] = useState<string>('');
  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [importMode, setImportMode] = useState<'append' | 'truncate' | 'replace'>('append');
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Parse Excel file client-side using XLSX
  const processExcelFile = (file: File) => {
    if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls') && !file.name.endsWith('.csv')) {
      showToast('Unsupported file type. Please upload a .xlsx, .xls, or .csv file.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        
        const sheetsList = workbook.SheetNames;
        if (sheetsList.length === 0) {
          showToast('The uploaded Excel file contains no sheets', 'error');
          return;
        }

        const parsedSheets: Record<string, { columns: string[]; rows: any[][] }> = {};

        sheetsList.forEach((sheetName) => {
          const sheet = workbook.Sheets[sheetName];
          // Get raw rows including headers
          const rawRows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1 });
          
          if (rawRows.length === 0) {
            parsedSheets[sheetName] = { columns: [], rows: [] };
            return;
          }

          // Extract columns from first row, convert non-string headers to string
          const rawColumns = rawRows[0] as any[];
          const columns = rawColumns.map((col, idx) => {
            if (col === null || col === undefined || col === '') {
              return `Column_${idx + 1}`;
            }
            return String(col).trim();
          });

          // Extract data rows
          const dataRows = rawRows.slice(1) as any[][];

          parsedSheets[sheetName] = {
            columns,
            rows: dataRows,
          };
        });

        const fileData: ExcelFileData = {
          filename: file.name,
          sheets: sheetsList,
          sheetData: parsedSheets,
        };

        setExcelData(fileData);
        setSelectedSheet(sheetsList[0]);
        
        // Auto-match first table if available
        if (dbTables.length > 0) {
          setTargetTable(dbTables[0].name);
        } else {
          setTargetTable('');
        }

        showToast(`Successfully analyzed Excel workbook: "${file.name}"`, 'success');
      } catch (err) {
        showToast('Failed to parse Excel file. It might be corrupted.', 'error');
        console.error(err);
      }
    };

    reader.readAsArrayBuffer(file);
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processExcelFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processExcelFile(e.target.files[0]);
    }
  };

  // When sheet or target table changes, recalculate column mappings with smart auto-match
  const handleSheetOrTableChange = (sheet: string, table: string) => {
    if (!excelData || !sheet) {
      setMappings([]);
      return;
    }

    const excelCols = excelData.sheetData[sheet].columns;
    const selectedDbTable = dbTables.find(t => t.name === table);
    const dbCols = selectedDbTable ? selectedDbTable.columns.map(c => c.name) : [];

    // Create mappings with smart defaults
    const computedMappings = excelCols.map((excelCol) => {
      // Normalize to facilitate matching (e.g. lowercase and strip space, dots, hyphens, underscores)
      const cleanExcel = excelCol.toLowerCase().replace(/[\s\._-]/g, '');
      
      // Look for a close match in db columns
      const matchedDbCol = dbCols.find((dbCol) => {
        const cleanDb = dbCol.toLowerCase().replace(/[\s\._-]/g, '');
        return cleanDb === cleanExcel || cleanExcel.includes(cleanDb) || cleanDb.includes(cleanExcel);
      });

      return {
        excelColumn: excelCol,
        dbColumn: matchedDbCol || '__IGNORE__',
      };
    });

    setMappings(computedMappings);
  };

  // Trigger mapping recomputation when state updates
  useState(() => {
    if (selectedSheet) {
      handleSheetOrTableChange(selectedSheet, targetTable);
    }
  });

  const onUpdateMapping = (excelCol: string, value: string) => {
    const updated = mappings.map((m) => {
      if (m.excelColumn === excelCol) {
        return { ...m, dbColumn: value };
      }
      return m;
    });
    setMappings(updated);
  };

  const handleImportExecute = () => {
    if (!isConnected) {
      showToast('Database is disconnected. Please connect a database first.', 'error');
      return;
    }
    if (!excelData || !selectedSheet) {
      showToast('Please upload an Excel file first.', 'warning');
      return;
    }
    if (!targetTable) {
      showToast('Please select a target database table to import into.', 'warning');
      return;
    }

    const activeMappings = mappings.filter(m => m.dbColumn !== '__IGNORE__');
    if (activeMappings.length === 0) {
      showToast('Please map at least one Excel column to a database column.', 'warning');
      return;
    }

    // Pass the raw row arrays to the importer
    const sheetData = excelData.sheetData[selectedSheet];
    onImportData(
      targetTable,
      selectedSheet,
      mappings,
      importMode,
      sheetData.rows
    );
  };

  const resetUploader = () => {
    setExcelData(null);
    setSelectedSheet('');
    setMappings([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const activeSheetData = excelData && selectedSheet ? excelData.sheetData[selectedSheet] : null;
  const activeDbTable = dbTables.find(t => t.name === targetTable);

  return (
    <div className="flex flex-col gap-6 font-sans">
      
      {/* 1. FILE UPLOAD DROPZONE */}
      {!excelData ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border border-dashed rounded-lg p-12 text-center transition-all duration-300 cursor-pointer flex flex-col items-center justify-center gap-4 ${
            isDragging
              ? 'border-[#2D2D2D] bg-[#F2F0EB] scale-[0.99]'
              : 'border-[#E5E2DA] bg-white hover:border-[#2D2D2D] hover:bg-brand-100/30'
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".xlsx, .xls, .csv"
            className="hidden"
          />
          <div className="w-12 h-12 rounded bg-[#F2F0EB] flex items-center justify-center text-[#2D2D2D] border border-[#E5E2DA] shadow-sm">
            <UploadCloud className="w-6 h-6" />
          </div>
          <div className="max-w-sm flex flex-col gap-1.5">
            <h3 className="font-sans font-semibold text-gray-900 text-base leading-tight">
              Drag & Drop spreadsheet files
            </h3>
            <p className="text-xs text-[#6B6B6B] leading-normal font-sans">
              Compatible formats: <span className="font-mono text-[11px] font-semibold text-[#2D2D2D] bg-brand-100 px-1 py-0.5 rounded">.xlsx</span>, <span className="font-mono text-[11px] font-semibold text-[#2D2D2D] bg-brand-100 px-1 py-0.5 rounded">.xls</span>, or <span className="font-mono text-[11px] font-semibold text-[#2D2D2D] bg-brand-100 px-1 py-0.5 rounded">.csv</span>
            </p>
          </div>
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
            Or Click to Browse Local Files
          </span>
        </div>
      ) : (
        /* FILE LOADED INFO BAR */
        <div className="bg-white border border-[#E5E2DA] rounded-lg shadow-sm p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fadeIn">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 bg-emerald-50 rounded border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0 shadow-sm">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h4 className="font-mono text-xs font-bold text-gray-800 truncate leading-tight">
                  {excelData.filename}
                </h4>
                <span className="bg-emerald-50 text-emerald-800 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="w-3 h-3" /> PARSED
                </span>
              </div>
              <p className="text-[11px] text-[#6B6B6B] mt-1 leading-none font-sans font-medium">
                Contains {excelData.sheets.length} active spreadsheet sheets
              </p>
            </div>
          </div>

          <button
            onClick={resetUploader}
            className="text-xs font-medium text-[#2D2D2D] hover:bg-[#F2F0EB] border border-[#E5E2DA] bg-white py-1.5 px-3 rounded cursor-pointer transition-colors shrink-0"
          >
            Clear Loaded File
          </button>
        </div>
      )}

      {/* 2. WORKSPACE CONTROLS & MAPPER (ONLY SHOWS WHEN FILE IS PARSED) */}
      {excelData && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fadeIn">
          
          {/* A. Left Side: Selector and Mappings */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            
            {/* Database & Sheet Select Configuration */}
            <div className="bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm flex flex-col gap-4">
              <h3 className="font-sans font-semibold text-gray-900 text-sm flex items-center gap-2 border-b border-[#E5E2DA] pb-3">
                <Table2 className="w-4 h-4 text-[#2D2D2D]" />
                Target Configurations
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-[#6B6B6B] uppercase tracking-wider">
                    Source Sheet Select
                  </label>
                  <select
                    value={selectedSheet}
                    onChange={(e) => {
                      setSelectedSheet(e.target.value);
                      handleSheetOrTableChange(e.target.value, targetTable);
                    }}
                    className="w-full bg-brand-50 border border-[#E5E2DA] rounded-md py-2 px-3 text-xs text-[#2D2D2D] font-mono focus:outline-none focus:border-[#2D2D2D] focus:bg-white transition-all"
                  >
                    {excelData.sheets.map((sheet) => (
                      <option key={sheet} value={sheet}>
                        {sheet}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-[#6B6B6B] uppercase tracking-wider">
                    Destination DB Table
                  </label>
                  <select
                    value={targetTable}
                    onChange={(e) => {
                      setTargetTable(e.target.value);
                      handleSheetOrTableChange(selectedSheet, e.target.value);
                    }}
                    disabled={!isConnected || dbTables.length === 0}
                    className="w-full bg-brand-50 border border-[#E5E2DA] disabled:bg-gray-100 disabled:text-gray-400 rounded-md py-2 px-3 text-xs text-[#2D2D2D] font-mono focus:outline-none focus:border-[#2D2D2D] focus:bg-white transition-all"
                  >
                    <option value="">-- Select Destination Table --</option>
                    {dbTables.map((table) => (
                      <option key={table.name} value={table.name}>
                        {table.name} ({table.rows.length} rows)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!isConnected && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-md p-3 text-xs leading-relaxed font-sans font-medium flex gap-2">
                  <HelpCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  Your Database is Disconnected. Please connect the storage engine in the sidebar to enable column mappings.
                </div>
              )}

              {isConnected && dbTables.length === 0 && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-md p-3 text-xs leading-relaxed font-sans font-medium flex gap-2">
                  <HelpCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  No tables exist in your sandbox. Use the Table Designer in the sidebar to create your schema columns.
                </div>
              )}
            </div>

            {/* Column Mapping Workspace Card */}
            <div className="bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm flex flex-col gap-4">
              <div>
                <h3 className="font-sans font-semibold text-gray-900 text-sm flex items-center gap-2">
                  <ArrowRight className="w-4 h-4 text-[#2D2D2D]" />
                  Schema Columns Matcher
                </h3>
                <p className="text-[11px] text-[#828079] mt-1">
                  Correlate your Excel columns with database schema targets.
                </p>
              </div>

              {mappings.length > 0 ? (
                <div className="border border-[#E5E2DA] rounded-md overflow-hidden">
                  <div className="grid grid-cols-12 gap-2 bg-[#F2F0EB]/60 border-b border-[#E5E2DA] px-4 py-2 text-[10px] font-bold text-[#6B6B6B] uppercase tracking-wider font-sans">
                    <span className="col-span-5">Excel Column (Source)</span>
                    <span className="col-span-2 text-center">Correlation</span>
                    <span className="col-span-5">DB Table Column (Target)</span>
                  </div>

                  <div className="divide-y divide-gray-100 max-h-80 overflow-y-auto">
                    {mappings.map((mapping, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-12 gap-2 items-center px-4 py-2.5 hover:bg-brand-50/50 transition-colors"
                      >
                        <div className="col-span-5 min-w-0">
                          <span className="font-mono text-xs font-semibold text-gray-700 truncate block" title={mapping.excelColumn}>
                            {mapping.excelColumn}
                          </span>
                        </div>

                        <div className="col-span-2 flex justify-center text-gray-300">
                          <ArrowRight className="w-4 h-4" />
                        </div>

                        <div className="col-span-5">
                          <select
                            value={mapping.dbColumn}
                            onChange={(e) => onUpdateMapping(mapping.excelColumn, e.target.value)}
                            disabled={!targetTable}
                            className="w-full bg-white border border-[#E5E2DA] disabled:bg-gray-50 disabled:text-gray-400 rounded-md py-1 px-2 text-xs text-[#2D2D2D] font-mono focus:outline-none focus:border-[#2D2D2D] transition-all cursor-pointer"
                          >
                            <option value="__IGNORE__" className="text-gray-400 italic">
                              ❌ Skip / Ignore Column
                            </option>
                            {activeDbTable?.columns.map((col) => (
                              <option key={col.name} value={col.name}>
                                {col.name} ({col.type})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 bg-brand-50 border border-dashed border-[#E5E2DA] rounded-md">
                  <HelpCircle className="w-6 h-6 text-gray-300 mx-auto mb-2" />
                  <span className="text-xs text-[#828079] font-sans block">
                    Please select both sheet and target table to map columns.
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* B. Right Side: Settings & Execution Action Card */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            {/* Settings & Execution Action Card */}
            <div className="bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm flex flex-col gap-4">
              <h3 className="font-sans font-semibold text-gray-900 text-sm flex items-center gap-2 border-b border-[#E5E2DA] pb-3">
                <PlayCircle className="w-4 h-4 text-[#2D2D2D]" />
                Execution Action
              </h3>

              <div className="flex flex-col gap-3">
                <span className="text-[10px] font-bold text-[#6B6B6B] uppercase tracking-wider">
                  Import Integration Mode
                </span>

                <div className="grid grid-cols-1 gap-2.5">
                  <label
                    className={`flex items-start gap-3 p-3 border rounded-md cursor-pointer transition-all ${
                      importMode === 'append'
                        ? 'border-[#2D2D2D] bg-[#F2F0EB]/50'
                        : 'border-[#E5E2DA] hover:border-gray-400 bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="import-mode-radio"
                      value="append"
                      checked={importMode === 'append'}
                      onChange={() => setImportMode('append')}
                      className="mt-1 accent-[#2D2D2D]"
                    />
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-bold text-gray-800">Append Rows</span>
                      <p className="text-[10px] text-[#828079] font-sans">
                        Add rows to the bottom of the table without touching existing data.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-3 border rounded-md cursor-pointer transition-all ${
                      importMode === 'truncate'
                        ? 'border-[#2D2D2D] bg-[#F2F0EB]/50'
                        : 'border-[#E5E2DA] hover:border-gray-400 bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="import-mode-radio"
                      value="truncate"
                      checked={importMode === 'truncate'}
                      onChange={() => setImportMode('truncate')}
                      className="mt-1 accent-[#2D2D2D]"
                    />
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-bold text-gray-800">Truncate Table</span>
                      <p className="text-[10px] text-[#828079] font-sans">
                        Wipe existing records inside the table first, then load the new ones.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-3 border rounded-md cursor-pointer transition-all ${
                      importMode === 'replace'
                        ? 'border-[#2D2D2D] bg-[#F2F0EB]/50'
                        : 'border-[#E5E2DA] hover:border-gray-400 bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="import-mode-radio"
                      value="replace"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="mt-1 accent-[#2D2D2D]"
                    />
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-bold text-gray-800">Overwrite Schema</span>
                      <p className="text-[10px] text-[#828079] font-sans">
                        Drop existing rows and re-write. Best for full synchronization cycles.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              <button
                onClick={handleImportExecute}
                disabled={!isConnected || !targetTable}
                className="w-full bg-[#2D2D2D] hover:bg-black disabled:bg-gray-100 disabled:text-gray-400 font-sans font-medium text-xs text-white py-2.5 px-4 rounded transition-all cursor-pointer shadow-sm active:scale-99"
              >
                Start Data Integration
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. EXCEL PREVIEW GRID SECTION */}
      {activeSheetData && (
        <div className="bg-white border border-[#E5E2DA] rounded-lg overflow-hidden shadow-sm animate-fadeIn">
          <div className="p-4 border-b border-[#E5E2DA] bg-[#F2F0EB]/50 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" />
            <h3 className="font-sans font-semibold text-gray-900 text-sm">
              Excel Grid Preview: "{selectedSheet}"
            </h3>
            <span className="bg-[#E5E2DA] text-[#2D2D2D] font-mono text-[9px] font-bold px-1.5 py-0.5 rounded leading-none shrink-0 ml-1.5">
              Top 8 Rows
            </span>
          </div>

          <div className="overflow-x-auto overflow-y-auto max-h-72">
            <table className="w-full border-collapse text-left font-sans text-xs">
              <thead>
                <tr className="bg-brand-50 border-b border-[#E5E2DA]">
                  {activeSheetData.columns.map((col, idx) => (
                    <th
                      key={idx}
                      className="font-mono text-[11px] font-bold text-gray-700 px-4 py-2.5 border-r border-[#E5E2DA] select-none bg-brand-50 sticky top-0"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-150">
                {activeSheetData.rows.slice(0, 8).map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-gray-50/50">
                    {activeSheetData.columns.map((_, cIdx) => {
                      const val = row[cIdx];
                      return (
                        <td
                          key={cIdx}
                          className="px-4 py-2.5 border-r border-[#E5E2DA] text-[#2D2D2D] font-mono text-[11px] truncate max-w-xs"
                          title={val !== undefined ? String(val) : ''}
                        >
                          {val !== undefined ? String(val) : <span className="text-gray-300 italic">NULL</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                
                {activeSheetData.rows.length === 0 && (
                  <tr>
                    <td colSpan={activeSheetData.columns.length} className="text-center py-6 text-gray-400 font-sans italic">
                      This sheet has header columns but contains no data rows.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          
          <div className="bg-brand-50 p-3.5 border-t border-[#E5E2DA] text-right text-[10px] font-medium text-[#828079] font-mono">
            Showing {Math.min(8, activeSheetData.rows.length)} of {activeSheetData.rows.length} records detected in sheet
          </div>
        </div>
      )}
    </div>
  );
}
