export interface DbColumn {
  name: string;
  type: 'TEXT' | 'INTEGER' | 'REAL' | 'BOOLEAN';
}

export interface DbTable {
  name: string;
  columns: DbColumn[];
  rows: Record<string, any>[];
  createdAt: string;
}

export interface DbState {
  name: string;
  tables: DbTable[];
}

export interface ExcelSheetData {
  columns: string[];
  rows: any[][]; // array of arrays representing rows
}

export interface ExcelFileData {
  filename: string;
  sheets: string[];
  sheetData: Record<string, ExcelSheetData>;
}

export interface ColumnMapping {
  excelColumn: string;
  dbColumn: string; // dbColumn name or '__IGNORE__'
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

export interface MysqlConnectionConfig {
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
}
