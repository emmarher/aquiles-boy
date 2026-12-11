import React from 'react';

interface StyledSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export default function StyledSelect({ label, className, ...props }: StyledSelectProps) {
  return (
    <div className={`flex flex-col gap-1 ${className ?? ''}`}>
      {label && (
        <label className="text-xs font-medium text-gray-400">{label}</label>
      )}
      <select
        className="w-full bg-[#1C1C1E] border-transparent text-white text-sm px-3 py-2 rounded-xl focus:ring-1 focus:ring-white/10 transition-colors appearance-none cursor-pointer"
        {...props}
      />
    </div>
  );
}
