import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { RefreshCw } from 'lucide-react';
import { Protocol } from '../types';
import StyledSelect from './StyledSelect';

interface ConnectionModalProps {
  protocol: Protocol;
  onClose: () => void;
  onCreate: (data: any) => void;
}

export default function ConnectionModal({ protocol, onClose, onCreate }: ConnectionModalProps) {
  const [address, setAddress] = useState('');
  const [baudRate, setBaudRate] = useState('115200');
  const [ports, setPorts] = useState<string[]>([]);
  const [showPorts, setShowPorts] = useState(false);
  const [portsError, setPortsError] = useState('');
  const [loadingPorts, setLoadingPorts] = useState(false);

  const loadPorts = async () => {
    setLoadingPorts(true);
    setPortsError('');
    try {
      const found = await invoke<string[]>('list_serial_ports');
      setPorts(found);
      if (!found.length) setPortsError('No se encontraron puertos seriales.');
    } catch {
      setPortsError('No se pudieron listar los puertos. Escribe la ruta manualmente.');
    } finally {
      setLoadingPorts(false);
    }
  };

  useEffect(() => {
    if (protocol === 'SERIAL') loadPorts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [protocol]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) return;
    onCreate({
      name: `${protocol} - ${address}`,
      protocol,
      address,
      baudRate: protocol === 'SERIAL' ? baudRate : undefined,
    });
  };

  const filteredPorts = ports.filter((port) =>
    port.toLowerCase().includes(address.toLowerCase())
  );

  return (
    <div className="modal modal-open" onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}>
      <div className="modal-box bg-[#1C1C1E] rounded-2xl p-6 shadow-lg shadow-black/20">
        <h3 className="text-white font-bold text-lg mb-4">
          Nueva conexión {protocol}
        </h3>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-gray-400">
              {protocol === 'SERIAL' ? 'Puerto serial' : 'Dirección IP y Puerto'}
            </label>

            {protocol === 'SERIAL' ? (
              <div className="relative">
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  onFocus={() => setShowPorts(true)}
                  onBlur={() => setShowPorts(false)}
                  placeholder="Buscar o escribir puerto (ej. /dev/ttyUSB0)"
                  className="w-full bg-[#1C1C1E] text-white placeholder-gray-500 pl-3 pr-10 py-2 rounded-xl focus:bg-[#232326] focus:ring-1 focus:ring-white/10 transition-colors"
                  required
                  autoFocus
                />
                <button
                  type="button"
                  title="Actualizar puertos"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={loadPorts}
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 rounded-full border-0 text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
                >
                  <RefreshCw size={14} className={loadingPorts ? 'animate-spin' : ''} />
                </button>

                {showPorts && (
                  <ul className="absolute z-10 mt-1 w-full max-h-44 overflow-auto rounded-xl bg-[#232326] p-1 shadow-lg shadow-black/40">
                    {filteredPorts.length ? (
                      filteredPorts.map((port) => (
                        <li key={port}>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setAddress(port);
                              setShowPorts(false);
                            }}
                            className="w-full text-left px-3 py-2 rounded-lg border-0 text-sm font-mono text-gray-300 hover:bg-white/5 hover:text-white transition-colors"
                          >
                            {port}
                          </button>
                        </li>
                      ))
                    ) : (
                      <li className="px-3 py-2 text-sm text-gray-500">
                        {loadingPorts ? 'Buscando…' : 'Sin resultados'}
                      </li>
                    )}
                  </ul>
                )}
              </div>
            ) : (
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="192.168.1.10:8080"
                className="w-full bg-[#1C1C1E] text-white placeholder-gray-500 px-3 py-2 rounded-xl focus:bg-[#232326] focus:ring-1 focus:ring-white/10 transition-colors"
                required
                autoFocus
              />
            )}

            {protocol === 'SERIAL' && portsError && (
              <p className="text-xs text-gray-500">{portsError}</p>
            )}
          </div>

          {protocol === 'SERIAL' && (
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-400">Baud Rate</label>
              <StyledSelect
                value={baudRate}
                onChange={(e) => setBaudRate(e.target.value)}
                className="w-full"
              >
                {[50, 75, 110, 134, 150, 200, 300, 600, 1200, 2400, 4800, 9600, 14400, 19200, 38400, 57600, 115200, 230400, 460800].map((rate) => (
                  <option key={rate} value={rate}>{rate}</option>
                ))}
              </StyledSelect>
            </div>
          )}

          <div className="modal-action flex justify-end gap-3 pt-4">
            <button type="button" className="btn btn-ghost border-0 rounded-full text-gray-300 hover:text-white" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn border-0 bg-[#3B82F6] hover:bg-blue-600 text-white px-5 py-2.5 rounded-full font-medium text-sm transition-colors">
              Crear
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
