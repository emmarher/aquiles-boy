import { Globe, Plus } from 'lucide-react';
import { Protocol } from '../types';
import { version } from '../../package.json';

interface SidebarProps {
  onAddConnection: (protocol: Protocol) => void;
  onOpenApi: () => void;
}

export default function Sidebar({ onAddConnection, onOpenApi }: SidebarProps) {
  const options: Protocol[] = ['SERIAL', 'TCP', 'UDP'];

  return (
    <aside className="w-64 bg-[#0F0F11] flex flex-col p-4 h-full">
      {/* Perfil de usuario */}
      <div className="flex items-center gap-3 mb-8">
        <img src="/aquiles-boy.svg" alt="Aquiles Boy" className="w-10 h-10" />
        <div>
          <h2 className="text-white font-semibold text-sm">Aquiles Boy</h2>
          <p className="text-gray-400 text-xs">by emmarher</p>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        {options.map((proto) => (
          <button
            key={proto}
            onClick={() => onAddConnection(proto)}
            className="flex items-center gap-3 w-full p-3 rounded-full text-gray-400 hover:bg-white/5 hover:text-white transition-colors mb-1 group border-0"
          >
            <Plus className="w-5 h-5 text-primary group-hover:text-white" />
            <span className="font-medium">{proto}</span>
          </button>
        ))}
      </div>

      <button
        onClick={onOpenApi}
        className="flex items-center gap-3 w-full p-3 rounded-full text-gray-400 hover:bg-white/5 hover:text-white transition-colors mt-auto group border-0"
      >
        <Globe className="w-5 h-5 text-primary group-hover:text-white" />
        <span className="font-medium">API local</span>
      </button>

      <p className="text-gray-500 text-xs text-center pt-3">v{version}</p>
    </aside>
  );
}
