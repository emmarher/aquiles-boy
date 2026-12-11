import { useEffect, useRef } from "react";
import type { LogEntry } from "../types";

interface Props {
  logs: LogEntry[];
}

const TYPE_COLORS: Record<LogEntry["type"], string> = {
  TX: "text-purple-400",
  RX: "text-cyan-400",
  SYSTEM: "text-yellow-400",
  ERROR: "text-red-500",
};

export default function ConsoleView({ logs }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.scrollTop = ref.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div
      ref={ref}
      className="flex flex-col relative bg-[#0F0F11] p-2 overflow-auto font-mono text-sm leading-relaxed min-h-0"
    >
      {logs.map((entry) => (
        <div
          key={entry.id}
          className={`mb-2 flex gap-2 break-all whitespace-pre-wrap ${TYPE_COLORS[entry.type]}`}
        >
          <span className="text-gray-600 w-20 shrink-0">[{entry.timestamp}]</span>
          <span className="font-bold">{entry.type}:</span>
          <span className="text-gray-300">{entry.content}</span>
        </div>
      ))}
      <div className="flex-1" />
    </div>
  );
}
