import type { Format, LogEntry } from '../types';
import { formatFrame } from '../formats';

interface Props {
  logs: LogEntry[];
  format: Format;
}

const TYPE_COLORS: Record<LogEntry['type'], string> = {
  TX: 'text-purple-400',
  RX: 'text-cyan-400',
  SYSTEM: 'text-yellow-400',
  ERROR: 'text-red-500',
};

export default function ConsoleView({ logs, format }: Props) {
  return (
    <>
      {logs.map((entry) => (
        <div
          key={entry.id}
          className={`mb-2 flex gap-2 break-all whitespace-pre-wrap ${TYPE_COLORS[entry.type]}`}
        >
          <span className="text-gray-600 w-20 shrink-0">[{entry.timestamp}]</span>
          <span className="font-bold">{entry.type}:</span>
          <span className="text-gray-300">
            {entry.data ? formatFrame(entry.data, format) : entry.content}
          </span>
        </div>
      ))}
    </>
  );
}
