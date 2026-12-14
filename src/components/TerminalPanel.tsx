import React, { useState, useRef, useEffect } from 'react';
import { Play, Square, RefreshCw, Download, Trash2, Unlock, LayoutGrid, Rows3 } from 'lucide-react';
import StyledSelect from './StyledSelect';
import MessageBlock from './MessageBlock';
import ConsoleView from './ConsoleView';
import { ConnectionTab, Format, ViewMode } from '../types';
import { FORMAT_HINTS, formatFrame } from '../formats';

interface TerminalPanelProps {
  tab: ConnectionTab;
  onConnect: (id: string) => void;
  onDisconnect: (id: string) => void;
  onSend: (id: string, text: string, format: Format) => void;
  onFormatChange: (id: string, format: Format) => void;
  onViewModeChange: (id: string, mode: ViewMode) => void;
  onClearLogs: (id: string) => void;
  onReleasePort: (id: string) => void;
}

export default function TerminalPanel({ tab, onConnect, onDisconnect, onSend, onFormatChange, onViewModeChange, onClearLogs, onReleasePort }: TerminalPanelProps) {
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
    const text = tab.logs
      .map(l => `[${l.timestamp}] ${l.type}: ${l.data ? formatFrame(l.data, 'HEX') : l.content}`)
      .join('\n');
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
          <div className="text-right hidden md:block text-md">
            <span className="text-gray-400">TX </span>
            <span className="font-semibold text-purple-400">{formatBytes(tab.txBytes ?? 0)}</span>
            <span className="text-gray-600"> · </span>
            <span className="text-gray-400">RX </span>
            <span className="font-semibold text-cyan-400">{formatBytes(tab.rxBytes ?? 0)}</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() =>
                onViewModeChange(tab.id, tab.viewMode === 'BLOCK' ? 'TRADITIONAL' : 'BLOCK')
              }
              className="text-gray-400 hover:text-white hover:bg-[#2C2C2E] p-1.5 rounded-full transition-colors border-0"
              title={tab.viewMode === 'BLOCK' ? 'Ver como líneas' : 'Ver como bloques'}
              aria-pressed={tab.viewMode === 'BLOCK'}
            >
              {tab.viewMode === 'BLOCK' ? <Rows3 className="w-5 h-5" /> : <LayoutGrid className="w-5 h-5" />}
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
        {tab.viewMode === 'BLOCK' ? (
          <div className="flex flex-wrap content-start gap-2">
            {tab.logs.map((log) => (
              <MessageBlock key={log.id} entry={log} defaultFormat={tab.format} />
            ))}
          </div>
        ) : (
          <ConsoleView logs={tab.logs} format={tab.format} />
        )}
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
