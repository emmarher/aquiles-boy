import type { Format } from './types';

export type EncodeResult =
  | { ok: true; data: number[] }
  | { ok: false; error: string };

export const FORMAT_HINTS: Record<Format, string> = {
  ASCII: 'texto ASCII',
  HEX: 'FF 01 0A',
  DEC: '255 1 10',
  BIN: '11111111 00000001 00001010',
};

export function encodeFrame(text: string, format: Format): EncodeResult {
  if (!text.length) return { ok: false, error: 'La trama está vacía.' };
  if (format === 'ASCII') {
    return { ok: true, data: Array.from(new TextEncoder().encode(text)) };
  }

  if (format === 'HEX') {
    const clean = text.replace(/[\s,]+/g, '');
    if (!clean || clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) {
      return { ok: false, error: 'HEX inválido: usa pares como "FF 01".' };
    }
    return {
      ok: true,
      data: (clean.match(/.{2}/g) ?? []).map((b) => parseInt(b, 16)),
    };
  }

  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (!parts.length) return { ok: false, error: 'La trama está vacía.' };

  if (format === 'DEC') {
    if (!parts.every((p) => /^\d+$/.test(p) && Number(p) <= 255)) {
      return { ok: false, error: 'DEC inválido: usa bytes de 0 a 255, ej. "255 1 10".' };
    }
    return { ok: true, data: parts.map(Number) };
  }

  if (!parts.every((p) => /^[01]{8}$/.test(p))) {
    return { ok: false, error: 'BIN inválido: usa grupos de 8 bits, ej. "11111111 00000001".' };
  }
  return { ok: true, data: parts.map((p) => parseInt(p, 2)) };
}

export function formatFrame(bytes: ArrayLike<number>, format: Format): string {
  const list = Array.from(bytes);
  switch (format) {
    case 'HEX':
      return list.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
    case 'DEC':
      return list.join(' ');
    case 'BIN':
      return list.map((b) => b.toString(2).padStart(8, '0')).join(' ');
    default:
      return new TextDecoder().decode(new Uint8Array(list));
  }
}
