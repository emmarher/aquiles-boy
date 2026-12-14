# AGENTS

Instrucciones para agentes que trabajan en este repositorio.

## Contexto del proyecto

`aquiles-boy` es un cliente de terminal serie/TCP/UDP de escritorio con Tauri 2 (Rust) + React 19 + TypeScript + Vite + Tailwind CSS v4 + DaisyUI.

## Estructura relevante

- `src/` — frontend (React). Ver `src/types.ts` para los tipos compartidos.
- `src/hooks/useConnection.ts` — capa de comunicación con Tauri (`invoke` + `listen` a eventos `data-rx`, `conn-status`, `conn-error`).
- `src/components/` — UI: `Sidebar`, `TabBar`, `ConnectionModal`, `TerminalPanel`, `ApiModal`, `ConsoleView`, `InputArea`.
- `src/formats.ts` — codificación/decodificación de tramas ASCII, HEX, DEC y BIN.
- `src/App.tsx` — estado global y cableado.
- `src-tauri/src/` — backend Rust: `lib.rs` (estado global + comandos), `serial.rs`, `tcp.rs`, `udp.rs` (un hilo por conexión) y `api.rs` (servidor HTTP local con Axum).

## Reglas de trabajo

1. **No ejecutar comandos de compilación** (`tsc`, `npm run build`, `cargo build`, etc.) salvo que el usuario lo pida explícitamente.
2. El backend expone los comandos `connect`, `send_data`, `disconnect`, `api_info`, `list_serial_ports` y `release_serial_port`; emite los eventos `data-rx`, `data-tx`, `conn-status` y `conn-error`. Cada conexión corre en su propio hilo; no bloquees el hilo principal.
   - API HTTP local (Axum): `GET /api/health`, `GET /api/connections`, `GET /api/messages?connection_id=&after=&limit=`, `POST /api/send` en `127.0.0.1:1430`. Token Bearer obligatorio salvo en health. `messages` lee el historial en memoria (1 MiB por conexión, se borra al desconectar) con cursor `seq`; responde `410` si el cursor quedó atrás. Overrides: `AQUILES_API_PORT`, `AQUILES_API_TOKEN`.
3. `src/App.css` existe pero ya no se importa desde `App.tsx` (se usa `src/index.css`). No borres `App.css` sin consultar.
4. Mantén cambios mínimos (estilo ponytail): una sola responsabilidad por archivo, sin abstracciones innecesarias.
5. Si tocas `useConnection.ts`, actualiza también `src/types.ts` si cambian las interfaces.

## Comandos útiles (solo si el usuario los pide)

- `npm run dev` — servidor Vite en el puerto 1420.
- `npm run build` — TypeScript + Vite build.
- `npm run tauri` — CLI de Tauri.
