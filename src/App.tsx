import React, { useState } from 'react';
import Sidebar from './components/Sidebar';
import TabBar from './components/TabBar';
import TerminalPanel from './components/TerminalPanel';
import ConnectionModal from './components/ConnectionModal';
import { ConnectionTab, Protocol } from './types';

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

  const handleOpenModal = (protocol: Protocol) => {
    setModalProtocol(protocol);
    setIsModalOpen(true);
  };

  const handleCreateConnection = (newTabData: Omit<ConnectionTab, 'id' | 'logs' | 'history' | 'isConnected'>) => {
    const newTab: ConnectionTab = {
      ...newTabData,
      id: crypto.randomUUID(),
      logs: [],
      history: [],
      isConnected: false, // O true si quieres autoconectar
    };
    setTabs([...tabs, newTab]);
    if (!activeLeftId) setActiveLeftId(newTab.id);
    else if (isSplit && !activeRightId) setActiveRightId(newTab.id);
    setIsModalOpen(false);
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
                onUpdateTab={(updatedTab) => setTabs(tabs.map(t => t.id === updatedTab.id ? updatedTab : t))}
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
                  onUpdateTab={(updatedTab) => setTabs(tabs.map(t => t.id === updatedTab.id ? updatedTab : t))}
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