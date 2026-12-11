import React, { useState } from 'react';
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
              {protocol === 'SERIAL' ? 'Puerto COM (ej. COM3 o /dev/ttyUSB0)' : 'Dirección IP y Puerto'}
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={protocol === 'SERIAL' ? "COM3" : "192.168.1.10:8080"}
              className="w-full bg-[#1C1C1E] text-white placeholder-gray-500 px-3 py-2 rounded-xl focus:bg-[#232326] focus:ring-1 focus:ring-white/10 transition-colors"
              required
              autoFocus
            />
          </div>

          {protocol === 'SERIAL' && (
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-400">Baud Rate</label>
              <StyledSelect
                value={baudRate}
                onChange={(e) => setBaudRate(e.target.value)}
                className="w-full"
              >
                <option value="9600">9600</option>
                <option value="115200">115200</option>
                <option value="921600">921600</option>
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
