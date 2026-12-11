# Changelog

## [0.1.0] - 2026-12-11

### Añadido
- Esqueleto del frontend: `App.tsx`, `index.css`, `types.ts`.
- Componentes: `Sidebar`, `TabBar`, `ConnectionModal`, `TerminalPanel`, `ConsoleView`, `InputArea`.
- Hook `useConnection` para comunicarse con Rust vía Tauri (`invoke` + listener `aquiles:data`).
- Backend Tauri con comando por defecto `greet` (plantilla).

### Pendiente
- Implementar en Rust los comandos `connection_open`, `connection_close`, `connection_send` y el evento `aquiles:data`.
