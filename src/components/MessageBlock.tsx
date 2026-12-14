import { memo, useState } from 'react';
import type { Format, LogEntry } from '../types';
import { formatFrame } from '../formats';

const FORMATS: Format[] = ['HEX', 'ASCII', 'DEC', 'BIN'];

const TYPE_STYLES: Record<LogEntry['type'], string> = {
  RX: 'border-cyan-400/30 bg-cyan-400/5 text-cyan-200',
  TX: 'border-purple-400/30 bg-purple-400/5 text-purple-200',
  SYSTEM: 'border-yellow-400/30 bg-yellow-400/5 text-yellow-200',
  ERROR: 'border-red-500/40 bg-red-500/10 text-red-300',
};

interface Props {
  entry: LogEntry;
  defaultFormat: Format;
}

function MessageBlock({ entry, defaultFormat }: Props) {
  const [format, setFormat] = useState<Format>(defaultFormat);
  const bytes = entry.data;
  const text = bytes ? formatFrame(bytes, format) : entry.content;
  const meta = `${entry.timestamp}${entry.bytes !== undefined ? ` · ${entry.bytes} B` : ''}`;

  return (
    <div
      className={`rounded-lg border px-2 py-1 ${TYPE_STYLES[entry.type]} ${
        bytes ? 'max-w-full' : 'w-full'
      }`}
      title={meta}
    >
      <span className="mr-2 text-[10px] font-bold uppercase opacity-60">{entry.type}</span>
      {bytes && (
        <button
          type="button"
          onClick={() =>
            setFormat(FORMATS[(FORMATS.indexOf(format) + 1) % FORMATS.length])
          }
          title="Cambiar el formato de este bloque"
          aria-label={`Formato ${format}, clic para cambiar`}
          className="mr-2 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold hover:bg-white/20"
        >
          {format}
        </button>
      )}
      <span className="font-mono text-xs break-all whitespace-pre-wrap">{text}</span>
    </div>
  );
}

export default memo(MessageBlock);
