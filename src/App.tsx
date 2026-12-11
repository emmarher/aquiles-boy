import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import Sidebar from './components/Sidebar';
import TabBar from './components/TabBar';
import TerminalPanel from './components/TerminalPanel';
import ConnectionModal from './components/ConnectionModal';
import { ConnectionTab, Format, LogEntry, Protocol } from './types';

const makeLog = (type: LogEntry['type'], content: string, bytes?: number): LogEntry => ({
  id: crypto.randomUUID(),
  timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
  type,
  content,
  bytes,
});

const isPortBusy = (message: string) =>
  /busy|temporarily unavailable|ocupad/i.test(message);

function App() {
  const [tabs, setTabs] = useState<ConnectionTab[]>([]);
  const [activeLeftId, setActiveLeftId] = useState<string | null>(null);
  const [activeRightId, setActiveRightId] = useState<string | null>(null);
  const [isSplit, setIsSplit] = useState(false);
  const [focusedPanel, setFocusedPanel] = useState<'left' | 'right'>('left');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalProtocol, setModalProtocol] = useState<Protocol>('SERIAL');

  // Estado para futuros temas (DaisyUI)
  const [theme, setTheme] = useState('aquiles-dark');

  const appendLog = useCallback(
    (tabId: string, type: LogEntry['type'], content: string) => {
      setTabs((current) =>
        current.map((t) =>
          t.id === tabId
            ? { ...t, logs: [...t.logs.slice(-1000), makeLog(type, content)] }
            : t
        )
      );
    },
    []
  );

  useEffect(() => {
    // Sin runtime de Tauri (p. ej. Vite en el navegador) no hay eventos IPC.
    if (!('__TAURI_INTERNALS__' in window)) return;

    let disposed = false;
    const release: Array<() => void> = [];

    const subscribe = async () => {
      const add = async <T,>(name: string, onPayload: (payload: T) => void) => {
        const unlisten = await listen<T>(name, (event) => onPayload(event.payload));
        if (disposed) unlisten();
        else release.push(unlisten);
      };

      await add<{ id: string; data: number[] }>('data-rx', ({ id, data }) => {
        const bytes = new Uint8Array(data);
        setTabs((current) =>
          current.map((t) => {
            if (t.id !== id) return t;
            const content = t.format === 'HEX'
              ? Array.from(bytes)
                  .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
                  .join(' ')
              : new TextDecoder().decode(bytes);
            return {
              ...t,
              rxBytes: (t.rxBytes ?? 0) + bytes.length,
              logs: [
                ...t.logs.slice(-1000),
                makeLog('RX', content, bytes.length),
              ],
            };
          })
        );
      });

      await add<{ id: string; status: string }>('conn-status', ({ id, status }) => {
        setTabs((current) =>
          current.map((t) =>
            t.id === id
              ? {
                  ...t,
                  isConnected: status === 'connected',
                  needsRelease: status === 'connected' ? false : t.needsRelease,
                }
              : t
          )
        );
      });

      await add<{ id: string; message: string }>('conn-error', ({ id, message }) => {
        appendLog(id, 'ERROR', message);
        setTabs((current) =>
          current.map((t) =>
            t.id === id
              ? { ...t, isConnected: false, needsRelease: isPortBusy(message) }
              : t
          )
        );
      });
    };

    subscribe();
    return () => {
      disposed = true;
      release.forEach((fn) => fn());
    };
  }, [appendLog]);

  const handleOpenModal = (protocol: Protocol) => {
    setModalProtocol(protocol);
    setIsModalOpen(true);
  };

  const handleCreateConnection = (newTabData: Omit<ConnectionTab, 'id' | 'logs' | 'history' | 'isConnected' | 'format'>) => {
    const newTab: ConnectionTab = {
      ...newTabData,
      id: crypto.randomUUID(),
      logs: [],
      history: [],
      isConnected: false, // O true si quieres autoconectar
      format: 'ASCII',
      txBytes: 0,
      rxBytes: 0,
    };
    setTabs([...tabs, newTab]);
    if (!activeLeftId) setActiveLeftId(newTab.id);
    else if (isSplit && !activeRightId) setActiveRightId(newTab.id);
    setIsModalOpen(false);
  };

  const handleConnect = async (id: string) => {
    const tab = tabs.find((t) => t.id === id);
    if (!tab) return;
    try {
      await invoke('connect', {
        id,
        protocol: tab.protocol,
        address: tab.address,
        baudRate: tab.baudRate ? Number(tab.baudRate) : null,
      });
    } catch (e) {
      const message = String(e);
      appendLog(id, 'ERROR', message);
      setTabs((current) =>
        current.map((t) =>
          t.id === id ? { ...t, needsRelease: isPortBusy(message) } : t
        )
      );
    }
  };

  const handleReleasePort = async (id: string) => {
    const tab = tabs.find((t) => t.id === id);
    if (!tab) return;
    try {
      const pids = await invoke<number[]>('release_serial_port', { port: tab.address });
      appendLog(id, 'SYSTEM', `Puerto liberado (PIDs: ${pids.join(', ')}).`);
      setTabs((current) =>
        current.map((t) => (t.id === id ? { ...t, needsRelease: false } : t))
      );
      await handleConnect(id);
    } catch (e) {
      appendLog(id, 'ERROR', String(e));
    }
  };

  const handleDisconnect = async (id: string) => {
    try {
      await invoke('disconnect', { id });
    } catch (e) {
      appendLog(id, 'ERROR', String(e));
    }
  };

  const handleSend = async (id: string, text: string, format: Format) => {
    let data: number[];
    if (format === 'HEX') {
      const clean = text.replace(/\s+/g, '');
      if (!clean || clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) {
        appendLog(id, 'ERROR', 'HEX inválido: usa pares como "FF 01"');
        return;
      }
      data = (clean.match(/.{2}/g) ?? []).map((b) => parseInt(b, 16));
    } else {
      data = Array.from(new TextEncoder().encode(text));
    }

    try {
      await invoke('send_data', { id, data });
      setTabs((current) =>
        current.map((t) =>
          t.id === id
            ? {
                ...t,
                txBytes: (t.txBytes ?? 0) + data.length,
                logs: [
                  ...t.logs.slice(-1000),
                  makeLog('TX', text, data.length),
                ],
                history: [...t.history, text],
              }
            : t
        )
      );
    } catch (e) {
      appendLog(id, 'ERROR', String(e));
    }
  };

  const handleFormatChange = (id: string, format: Format) => {
    setTabs((current) =>
      current.map((t) => (t.id === id ? { ...t, format } : t))
    );
  };

  const handleClearLogs = (id: string) => {
    setTabs((current) =>
      current.map((t) => (t.id === id ? { ...t, logs: [] } : t))
    );
  };

  const handleTabClick = (id: string) => {
    if (isSplit) {
      if (focusedPanel === 'left') setActiveLeftId(id);
      else setActiveRightId(id);
    } else {
      setActiveLeftId(id);
    }
  };

  const handleCloseTab = (id: string) => {
    const tab = tabs.find((t) => t.id === id);
    if (tab?.isConnected) {
      invoke('disconnect', { id }).catch(() => {});
    }
    setTabs(tabs.filter(t => t.id !== id));
    if (activeLeftId === id) setActiveLeftId(tabs.find(t => t.id !== id)?.id || null);
    if (activeRightId === id) {
      setActiveRightId(null);
      setIsSplit(false); // Si cerramos el panel derecho, quitamos el split
    }
  };

  return (
    <div data-theme={theme} className="flex h-screen w-screen bg-base-100 text-base-content overflow-hidden font-sans">
      <Sidebar onAddConnection={handleOpenModal} />
      
      <main className="flex flex-col flex-1 h-full">
        <TabBar 
          tabs={tabs} 
          activeLeftId={activeLeftId} 
          activeRightId={activeRightId}
          isSplit={isSplit}
          onTabClick={handleTabClick}
          onCloseTab={handleCloseTab}
          onToggleSplit={() => {
            setIsSplit(!isSplit);
            if (!isSplit && !activeRightId && tabs.length > 1) {
              // Autoseleccionar la siguiente pestaña disponible si no hay ninguna en la derecha
              const nextTab = tabs.find(t => t.id !== activeLeftId);
              if (nextTab) setActiveRightId(nextTab.id);
            }
          }}
        />

        {/* Contenedor de Terminales */}
        <div className="flex flex-1 p-4 gap-4 overflow-hidden">
          {activeLeftId && (
            <div 
              className="flex-1 rounded-xl transition-all"
              onClick={() => setFocusedPanel('left')}
            >
              <TerminalPanel 
                tab={tabs.find(t => t.id === activeLeftId)!} 
                onConnect={handleConnect}
                onDisconnect={handleDisconnect}
                onSend={handleSend}
                onFormatChange={handleFormatChange}
                onClearLogs={handleClearLogs}
                onReleasePort={handleReleasePort}
              />
            </div>
          )}

          {isSplit && (
            <div 
              className="flex-1 rounded-xl transition-all"
              onClick={() => setFocusedPanel('right')}
            >
              {activeRightId ? (
                <TerminalPanel 
                  tab={tabs.find(t => t.id === activeRightId)!} 
                  onConnect={handleConnect}
                  onDisconnect={handleDisconnect}
                  onSend={handleSend}
                  onFormatChange={handleFormatChange}
                  onClearLogs={handleClearLogs}
                  onReleasePort={handleReleasePort}
                />
              ) : (
                <div className="flex items-center justify-center h-full text-base-content/50 bg-base-200 rounded-xl border-2 border-dashed border-base-300">
                  Selecciona una pestaña arriba para visualizarla aquí
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {isModalOpen && (
        <ConnectionModal 
          protocol={modalProtocol} 
          onClose={() => setIsModalOpen(false)} 
          onCreate={handleCreateConnection} 
        />
      )}
    </div>
  );
}

export default App;
