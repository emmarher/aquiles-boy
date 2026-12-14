export type Protocol = 'SERIAL' | 'TCP' | 'UDP';
export type Format = 'ASCII' | 'HEX' | 'DEC' | 'BIN';
export type ViewMode = 'TRADITIONAL' | 'BLOCK';

export interface LogEntry {
  id: string;
  timestamp: string;
  type: 'TX' | 'RX' | 'SYSTEM' | 'ERROR';
  content: string; // Texto de SYSTEM/ERROR; vacío en RX/TX (se formatea desde `data`)
  data?: number[]; // Bytes originales de RX/TX para re-formatear por bloque
  bytes?: number;
}

export interface ConnectionTab {
  id: string;
  name: string;
  protocol: Protocol;
  address: string; // Ej: "COM3" o "192.168.1.10:8080"
  baudRate?: string; // Solo para Serial
  isConnected: boolean;
  format: Format; // Formato de envío/visualización de la trama
  viewMode: ViewMode; // Vista de la consola: tradicional (líneas) o bloques
  needsRelease?: boolean; // El puerto está ocupado por otro proceso
  txBytes: number; // Bytes enviados en la sesión
  rxBytes: number; // Bytes recibidos en la sesión
  logs: LogEntry[];
  history: string[]; // Para el historial de comandos (Flecha Arriba)
}

export interface SerialConnectionOptions {
  port: string;
  baudRate: string;
}

export interface NetworkConnectionOptions {
  host: string;
  port: string;
}

export interface ApiInfo {
  port: number;
  token: string;
  active: boolean;
  error: string | null;
}
