export interface ImportRowError {
  numero_pedido: string | number;
  row: number;
  message: string;
}

export interface ImportSalesResult {
  totalRows: number;
  salesCreated: number;
  errors: ImportRowError[];
}