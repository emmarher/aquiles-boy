import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { ConnectionTab, Format, LogEntry, Protocol } from "../types";

type ConnectOptions =
  | { protocol: "SERIAL"; port: string; baudRate: string }
  | { protocol: "TCP" | "UDP"; host: string; port: string };

export function useConnection() {
  const [tabs, setTabs] = useState<ConnectionTab[]>([]);
  const [activeLeftId, setActiveLeftId] = useState<string | null>(null);
  const [activeRightId, setActiveRightId] = useState<string | null>(null);

  const addLog = useCallback(
    (tabId: string, type: LogEntry["type"], content: string) => {
      const entry: LogEntry = {
        id: crypto.randomUUID(),
        timestamp: new Date().toLocaleTimeString("en-US", { hour12: false }),
        type,
        content,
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
    let released = false;
    (async () => {
      const unlisten = await listen<{
        tabId: string;
        type: LogEntry["type"];
        content: string;
      }>("aquiles:data", (event) => {
        if (released) return;
        const { tabId, type, content } = event.payload;
        addLog(tabId, type, content);
      });
      return () => {
        released = true;
        unlisten();
      };
    })();
  }, [addLog]);

  const connect = useCallback(async (protocol: Protocol, options: ConnectOptions) => {
    const id = await invoke<string>("connection_open", {
      protocol,
      ...options,
    });
    const name =
      protocol === "SERIAL"
        ? options.port
        : `${options.host}:${options.port}`;
    const newTab: ConnectionTab = {
      id,
      name,
      protocol,
      address: name,
      baudRate: protocol === "SERIAL" ? options.baudRate : undefined,
      isConnected: true,
      logs: [],
      history: [],
    };
    setTabs((current) => [...current, newTab]);
    setActiveLeftId(id);
    return id;
  }, []);

  const close = useCallback(async (id: string) => {
    await invoke("connection_close", { id });
    setTabs((current) =>
      current.map((t) => (t.id === id ? { ...t, isConnected: false } : t))
    );
    if (activeLeftId === id) setActiveLeftId(null);
    if (activeRightId === id) setActiveRightId(null);
  }, [activeLeftId, activeRightId]);

  const send = useCallback(
    async (tabId: string, text: string, format: Format) => {
      await invoke("connection_send", { id: tabId, text, format });
      addLog(tabId, "TX", text);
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
