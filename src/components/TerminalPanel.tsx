import React, { useState, useRef, useEffect } from 'react';
import { Play, Square, RefreshCw, Download, Star, MoreHorizontal, Trash2, Unlock } from 'lucide-react';
import StyledSelect from './StyledSelect';
import { ConnectionTab, Format, LogEntry } from '../types';
import { FORMAT_HINTS } from '../formats';

interface TerminalPanelProps {
  tab: ConnectionTab;
  onConnect: (id: string) => void;
  onDisconnect: (id: string) => void;
  onSend: (id: string, text: string, format: Format) => void;
  onFormatChange: (id: string, format: Format) => void;
  onClearLogs: (id: string) => void;
  onReleasePort: (id: string) => void;
}

export default function TerminalPanel({ tab, onConnect, onDisconnect, onSend, onFormatChange, onClearLogs, onReleasePort }: TerminalPanelProps) {
  const [inputText, setInputText] = useState('');
  const [confirmRelease, setConfirmRelease] = useState(false);
  const consoleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (consoleRef.current) {
      consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
    }
  }, [tab.logs]);

  const toggleConnection = () => {
    if (tab.isConnected) onDisconnect(tab.id);
    else onConnect(tab.id);
  };

  const downloadLogs = () => {
    const text = tab.logs.map(l => `[${l.timestamp}] ${l.type}: ${l.content}`).join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `log_${tab.name.replace(/\s+/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSend = () => {
    const value = inputText.trim();
    if (!value) return;

    onSend(tab.id, value, tab.format);
    setInputText('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleSend();
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const lastCmd = tab.history[tab.history.length - 1];
      if (lastCmd) setInputText(lastCmd);
    }
  };

  const TYPE_COLORS: Record<LogEntry["type"], string> = {
    TX: "text-purple-400",
    RX: "text-cyan-400",
    SYSTEM: "text-yellow-400",
    ERROR: "text-red-500",
  };

  const formatBytes = (n: number) =>
    n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`;

  return (
    <div className="bg-[#1C1C1E] rounded-2xl p-6 shadow-lg shadow-black/20 flex flex-col h-full overflow-hidden">
      {/* Header del Panel */}
      <div className="flex items-center justify-between p-3 mb-4 bg-[#232326] rounded-xl">
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold text-primary">{tab.protocol}</span>

          <StyledSelect
            value={tab.address}
            className="w-48 font-mono"
          >
            <option>{tab.address}</option>
          </StyledSelect>

          <button
            onClick={toggleConnection}
            className={`btn border-0 btn-sm gap-2 px-3 py-1.5 rounded-full font-medium transition-colors ${
              tab.isConnected ? 'bg-error text-white hover:bg-red-600' : 'bg-success text-white hover:bg-green-600'
            }`}
          >
            {tab.isConnected ? <><Square className="w-4 h-4"/> Desconectar</> : <><Play className="w-4 h-4"/> Conectar</>}
          </button>

          {tab.needsRelease && (
            confirmRelease ? (
              <div className="flex items-center gap-1">
                <span className="text-xs text-warning">¿Terminar el proceso?</span>
                <button
                  onClick={() => {
                    setConfirmRelease(false);
                    onReleasePort(tab.id);
                  }}
                  className="btn btn-sm border-0 rounded-full bg-warning text-black hover:bg-amber-500 px-2"
                >
                  Sí
                </button>
                <button
                  onClick={() => setConfirmRelease(false)}
                  className="btn btn-ghost btn-sm border-0 rounded-full text-gray-300 px-2"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmRelease(true)}
                title="Termina el proceso que tiene ocupado el puerto"
                className="btn border-0 btn-sm gap-2 px-3 py-1.5 rounded-full bg-warning text-black hover:bg-amber-500 font-medium transition-colors"
              >
                <Unlock className="w-4 h-4" /> Liberar
              </button>
            )
          )}

          {!tab.isConnected && (
            <button className="text-gray-400 hover:text-white p-1.5 rounded-full border-0" title="Refrescar puertos">
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1">
          <div className="text-right hidden md:block text-xs">
            <span className="text-gray-400">TX </span>
            <span className="font-semibold text-purple-400">{formatBytes(tab.txBytes ?? 0)}</span>
            <span className="text-gray-600"> · </span>
            <span className="text-gray-400">RX </span>
            <span className="font-semibold text-cyan-400">{formatBytes(tab.rxBytes ?? 0)}</span>
          </div>

          <div className="flex items-center gap-1">
            <button className="text-gray-400 hover:text-white hover:bg-[#2C2C2E] p-1.5 rounded-full transition-colors border-0" title="Favorito">
              <Star className="w-5 h-5 text-yellow-500" />
            </button>
            <button className="text-gray-400 hover:text-white hover:bg-[#2C2C2E] p-1.5 rounded-full transition-colors border-0" title="Más opciones">
              <MoreHorizontal className="w-5 h-5" />
            </button>
            <button onClick={() => onClearLogs(tab.id)} className="text-gray-400 hover:text-white hover:bg-[#2C2C2E] p-1.5 rounded-full transition-colors border-0" title="Borrar Logs">
              <Trash2 className="w-5 h-5" />
            </button>
            <button onClick={downloadLogs} className="text-gray-400 hover:text-white hover:bg-[#2C2C2E] p-1.5 rounded-full transition-colors border-0" title="Descargar Logs">
              <Download className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Consola (Logs) */}
      <div
        ref={consoleRef}
        className="flex-1 bg-[#0F0F11] p-4 font-mono text-sm overflow-y-auto mb-4"
        style={{ scrollbarWidth: 'thin' }}
      >
        {tab.logs.map((log) => (
          <div key={log.id} className="mb-2 flex gap-2">
            <span className="text-gray-600 w-24 shrink-0">[{log.timestamp}]</span>
            <span className={`font-bold ${TYPE_COLORS[log.type]}`}>{log.type}:</span>
            <span className="text-gray-300 break-all whitespace-pre-wrap">{log.content}</span>
            {log.bytes !== undefined && (
              <span className="text-gray-600 shrink-0">({log.bytes} B)</span>
            )}
          </div>
        ))}
        <div className="flex-1" />
      </div>

      {/* Input Area */}
      <div className="p-3 bg-[#232326] rounded-b-2xl flex items-center gap-3">
        <StyledSelect
          value={tab.format}
          onChange={(e) => onFormatChange(tab.id, e.target.value as Format)}
          className="w-28"
        >
          <option value="ASCII">ASCII</option>
          <option value="HEX">HEX</option>
          <option value="DEC">DEC</option>
          <option value="BIN">BIN</option>
        </StyledSelect>

        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`${tab.format}: ${FORMAT_HINTS[tab.format]}`}
          className="flex-1 font-mono bg-[#1C1C1E] text-white placeholder-gray-500 px-3 py-2 rounded-xl focus:bg-[#232326] focus:ring-1 focus:ring-white/10 transition-colors"
          disabled={!tab.isConnected}
        />

        <button
          onClick={handleSend}
          disabled={!tab.isConnected || !inputText}
          className="btn border-0 bg-[#3B82F6] hover:bg-blue-600 text-white px-5 py-2 rounded-full font-medium text-sm transition-colors disabled:opacity-50"
        >
          Enviar →
        </button>
      </div>
    </div>
  );
}
