import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { ConnectionTab, Format, LogEntry, Protocol } from "../types";

type ConnectOptions = { protocol: Protocol; address: string; baudRate?: number };

const hexToBytes = (text: string): number[] | null => {
  const clean = text.replace(/\s+/g, "");
  if (!clean || clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) return null;
  return (clean.match(/.{2}/g) ?? []).map((b) => parseInt(b, 16));
};

export function useConnection() {
  const [tabs, setTabs] = useState<ConnectionTab[]>([]);
  const [activeLeftId, setActiveLeftId] = useState<string | null>(null);
  const [activeRightId, setActiveRightId] = useState<string | null>(null);

  const addLog = useCallback(
    (tabId: string, type: LogEntry["type"], content: string, bytes?: number) => {
      const entry: LogEntry = {
        id: crypto.randomUUID(),
        timestamp: new Date().toLocaleTimeString("en-US", { hour12: false }),
        type,
        content,
        bytes,
      };
      setTabs((current) =>
        current.map((t) =>
          t.id === tabId
            ? { ...t, logs: [...t.logs.slice(-1000), entry] }
            : t
        )
      );
    },
    []
  );

  useEffect(() => {
    let disposed = false;
    const release: Array<() => void> = [];

    const subscribe = async () => {
      const add = async <T,>(name: string, onPayload: (payload: T) => void) => {
        const unlisten = await listen<T>(name, (event) => onPayload(event.payload));
        if (disposed) unlisten();
        else release.push(unlisten);
      };

      await add<{ id: string; data: number[] }>("data-rx", ({ id, data }) => {
        const bytes = new Uint8Array(data);
        setTabs((current) =>
          current.map((t) => {
            if (t.id !== id) return t;
            const content = t.format === "HEX"
              ? Array.from(bytes)
                  .map((b) => b.toString(16).padStart(2, "0").toUpperCase())
                  .join(" ")
              : new TextDecoder().decode(bytes);
            return {
              ...t,
              rxBytes: (t.rxBytes ?? 0) + bytes.length,
              logs: [
                ...t.logs.slice(-1000),
                {
                  id: crypto.randomUUID(),
                  timestamp: new Date().toLocaleTimeString("en-US", { hour12: false }),
                  type: "RX" as const,
                  content,
                  bytes: bytes.length,
                },
              ],
            };
          })
        );
      });

      await add<{ id: string; status: string }>("conn-status", ({ id, status }) => {
        setTabs((current) =>
          current.map((t) =>
            t.id === id ? { ...t, isConnected: status === "connected" } : t
          )
        );
      });

      await add<{ id: string; message: string }>("conn-error", ({ id, message }) => {
        addLog(id, "ERROR", message);
        setTabs((current) =>
          current.map((t) => (t.id === id ? { ...t, isConnected: false } : t))
        );
      });
    };

    subscribe();
    return () => {
      disposed = true;
      release.forEach((fn) => fn());
    };
  }, [addLog]);

  const connect = useCallback(
    async (id: string, options: ConnectOptions) => {
      await invoke("connect", {
        id,
        protocol: options.protocol,
        address: options.address,
        baudRate: options.baudRate ?? null,
      });
      const newTab: ConnectionTab = {
        id,
        name: options.address,
        protocol: options.protocol,
        address: options.address,
        baudRate: options.baudRate?.toString(),
        isConnected: true,
        format: "ASCII",
        txBytes: 0,
        rxBytes: 0,
        logs: [],
        history: [],
      };
      setTabs((current) => [...current, newTab]);
      setActiveLeftId(id);
    },
    []
  );

  const close = useCallback(async (id: string) => {
    await invoke("disconnect", { id });
    setTabs((current) =>
      current.map((t) => (t.id === id ? { ...t, isConnected: false } : t))
    );
    if (activeLeftId === id) setActiveLeftId(null);
    if (activeRightId === id) setActiveRightId(null);
  }, [activeLeftId, activeRightId]);

  const send = useCallback(
    async (tabId: string, text: string, format: Format) => {
      const data =
        format === "HEX" ? hexToBytes(text) : Array.from(new TextEncoder().encode(text));
      if (!data) {
        addLog(tabId, "ERROR", 'HEX inválido: usa pares como "FF 01"');
        return;
      }
      await invoke("send_data", { id: tabId, data });
      setTabs((current) =>
        current.map((t) =>
          t.id === tabId
            ? { ...t, txBytes: (t.txBytes ?? 0) + data.length }
            : t
        )
      );
      addLog(tabId, "TX", text, data.length);
    },
    [addLog]
  );

  const activeLeft = tabs.find((t) => t.id === activeLeftId) ?? null;
  const activeRight = tabs.find((t) => t.id === activeRightId) ?? null;

  return {
    tabs,
    activeLeftId,
    setActiveLeftId,
    activeRightId,
    setActiveRightId,
    activeLeft,
    activeRight,
    connect,
    close,
    send,
  };
}
