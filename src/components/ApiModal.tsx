import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Check, Copy } from 'lucide-react';
import type { ApiInfo } from '../types';

interface ApiModalProps {
  onClose: () => void;
}

export default function ApiModal({ onClose }: ApiModalProps) {
  const [info, setInfo] = useState<ApiInfo | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!('__TAURI_INTERNALS__' in window)) {
      setError('La API solo está disponible en la app de escritorio.');
      return;
    }
    invoke<ApiInfo>('api_info')
      .then(setInfo)
      .catch((e) => setError(String(e)));
  }, []);

  const copyToken = async () => {
    if (!info) return;
    try {
      await navigator.clipboard.writeText(info.token);
      setCopied(true);
    } catch {
      setError('No se pudo copiar el token.');
    }
  };

  const base = `http://127.0.0.1:${info?.port ?? 1430}`;
  const token = info?.token ?? '<token>';
  const examples = [
    `curl -s ${base}/api/health`,
    `curl -s -H "Authorization: Bearer ${token}" ${base}/api/connections`,
    `curl -s -H "Authorization: Bearer ${token}" "${base}/api/messages?connection_id=ID&after=0&limit=100"`,
    `curl -s -X POST ${base}/api/send -H "Authorization: Bearer ${token}" -H "Content-Type: application/json" -d '{"connection_id":"ID","data":"AT+CSQ","format":"ascii"}'`,
    `curl -s -X POST ${base}/api/send -H "Authorization: Bearer ${token}" -H "Content-Type: application/json" -d '{"connection_id":"ID","data":"41 54 0D 0A","format":"hex"}'`,
    `curl -s -X POST ${base}/api/send -H "Authorization: Bearer ${token}" -H "Content-Type: application/json" -d '{"connection_id":"ID","data":"65 84 13 10","format":"dec"}'`,
    `curl -s -X POST ${base}/api/send -H "Authorization: Bearer ${token}" -H "Content-Type: application/json" -d '{"connection_id":"ID","data":"01000001 01010100 00001101 00001010","format":"bin"}'`,
  ].join('\n\n');

  return (
    <div
      className="modal modal-open"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-box bg-[#1C1C1E] rounded-2xl p-6 shadow-lg shadow-black/20 max-w-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-bold text-lg">API HTTP local</h3>
          {info && (
            <span
              className={`badge border-0 rounded-full ${
                info.active ? 'bg-success text-white' : 'bg-error text-white'
              }`}
            >
              {info.active ? 'Activa' : 'Inactiva'}
            </span>
          )}
        </div>

        {error && <p className="text-sm text-red-400 mb-4">{error}</p>}
        {info?.error && <p className="text-sm text-red-400 mb-4">{info.error}</p>}

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-gray-400">Puerto (loopback)</span>
            <code className="text-sm text-white font-mono">{base}</code>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-gray-400">Token</span>
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-[#0F0F11] text-gray-300 text-xs font-mono p-2 rounded-xl break-all">
                {info?.token ?? '—'}
              </code>
              <button
                type="button"
                onClick={copyToken}
                disabled={!info}
                className="btn border-0 btn-sm bg-[#232326] hover:bg-[#2C2C2E] text-gray-300 gap-2 rounded-full disabled:opacity-50"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-gray-400">Ejemplos</span>
            <pre className="bg-[#0F0F11] text-gray-300 text-xs font-mono p-3 rounded-xl overflow-auto whitespace-pre">
              {examples}
            </pre>
          </div>

          <p className="text-xs text-gray-500">
            Cambia el puerto con <code>AQUILES_API_PORT</code> y el token con{' '}
            <code>AQUILES_API_TOKEN</code>.
          </p>
        </div>

        <div className="modal-action">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost border-0 rounded-full text-gray-300 hover:text-white"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
