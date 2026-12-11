import React from 'react';
import { Inbox, X, Columns } from 'lucide-react';
import StyledSelect from './StyledSelect';
import { ConnectionTab } from '../types';

interface TabBarProps {
  tabs: ConnectionTab[];
  activeLeftId: string | null;
  activeRightId: string | null;
  isSplit: boolean;
  onTabClick: (id: string) => void;
  onCloseTab: (id: string) => void;
  onToggleSplit: () => void;
}

export default function TabBar({ tabs, activeLeftId, activeRightId, isSplit, onTabClick, onCloseTab, onToggleSplit }: TabBarProps) {
  return (
    <div className="flex items-center justify-between px-4 py-3 bg-[#0F0F11] h-14 shrink-0">
      {/* Tabs */}
      <div className="flex bg-[#1C1C1E] rounded-xl p-1 w-fit gap-1 ml-4">
        {tabs.map((tab) => {
          const isActive = tab.id === activeLeftId || tab.id === activeRightId;
          return (
            <div
              key={tab.id}
              onClick={() => onTabClick(tab.id)}
              className={`px-5 py-1.5 rounded-full text-sm font-medium transition-all ${
                isActive
                  ? 'bg-[#3A3A3C] text-white'
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              {tab.name}
              <button
                onClick={(e) => { e.stopPropagation(); onCloseTab(tab.id); }}
                className="ml-2 hover:bg-white/10 rounded-full p-1 border-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Acciones derecha */}
      <div className="flex items-center gap-2">
        

        <button
          onClick={onToggleSplit}
          className={`flex items-center gap-2 px-5 py-2 rounded-full text-sm font-medium transition-colors border-0 ${
            isSplit ? 'bg-[#3B82F6] text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'
          }`}
          title="Toggle Split Panel"
        >
          <Columns className="w-4 h-4" />
          {isSplit ? 'Unsplit' : 'Split'}
        </button>
      </div>
    </div>
  );
}
