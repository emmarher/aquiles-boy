import { useCallback, useRef, useState, FormEvent } from "react";
import StyledSelect from "./StyledSelect";
import type { Format } from "../types";

interface Props {
  onSend: (text: string, format: Format) => void;
  format: Format;
  onFormatChange: (format: Format) => void;
  disabled?: boolean;
}

export default function InputArea({
  onSend,
  format,
  onFormatChange,
  disabled,
}: Props) {
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = useCallback(
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const value = text.trim();
      if (!value) return;
      onSend(value, format);
      setText("");
      inputRef.current?.focus();
    },
    [text, format, onSend]
  );

  return (
    <form
      className="flex-none h-10 flex items-center gap-2 px-2 bg-[#232326] shrink-0 rounded-b-xl"
      onSubmit={handleSubmit}
    >
      <StyledSelect
        value={format}
        onChange={(e) => onFormatChange(e.target.value as Format)}
        className="w-24 shrink-0"
        disabled={disabled}
      >
        <option value="ASCII">ASCII</option>
        <option value="HEX">HEX</option>
      </StyledSelect>
      <input
        ref={inputRef}
        className="flex-1 font-mono bg-[#1C1C1E] text-white placeholder-gray-500 px-3 py-2 rounded-xl focus:bg-[#232326] focus:ring-1 focus:ring-white/10 transition-colors"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={`Escribe tu comando en ${format}…`}
        disabled={disabled}
      />
      <button
        type="submit"
        className="btn border-0 bg-[#3B82F6] hover:bg-blue-600 text-white px-5 py-2 rounded-full font-medium text-sm transition-colors disabled:opacity-50"
        disabled={disabled || !text.trim()}
      >
        Enviar →
      </button>
    </form>
  );
}
