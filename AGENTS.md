# AGENTS

Instrucciones para agentes que trabajan en este repositorio.

## Contexto del proyecto

`aquiles-port` es un cliente de terminal serie/TCP/UDP de escritorio con Tauri 2 (Rust) + React 19 + TypeScript + Vite + Tailwind CSS v4 + DaisyUI.

## Estructura relevante

- `src/` — frontend (React). Ver `src/types.ts` para los tipos compartidos.
- `src/hooks/useConnection.ts` — capa de comunicación con Tauri (`invoke` + `listen` al evento `aquiles:data`).
- `src/components/` — UI: `Sidebar`, `TabBar`, `ConnectionModal`, `TerminalPanel`, `ConsoleView`, `InputArea`.
- `src/App.tsx` — estado global y cableado.
- `src-tauri/src/` — backend Rust (`main.rs`, `lib.rs`). Actualmente solo expone el comando `greet`.

## Reglas de trabajo

1. **No ejecutar comandos de compilación** (`tsc`, `npm run build`, `cargo build`, etc.) salvo que el usuario lo pida explícitamente.
2. El frontend espera comandos Tauri `connection_open`, `connection_close`, `connection_send` y el evento `aquiles:data` que **aún no están implementados en Rust**. No asumas que funcionan.
3. `src/App.css` existe pero ya no se importa desde `App.tsx` (se usa `src/index.css`). No borres `App.css` sin consultar.
4. Mantén cambios mínimos (estilo ponytail): una sola responsabilidad por archivo, sin abstracciones innecesarias.
5. Si tocas `useConnection.ts`, actualiza también `src/types.ts` si cambian las interfaces.

## Comandos útiles (solo si el usuario los pide)

- `npm run dev` — servidor Vite en el puerto 1420.
- `npm run build` — TypeScript + Vite build.
- `npm run tauri` — CLI de Tauri.
