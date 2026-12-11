# Changelog

## [0.1.0] - 2026-12-11

### Añadido
- Esqueleto del frontend: `App.tsx`, `index.css`, `types.ts`.
- Componentes: `Sidebar`, `TabBar`, `ConnectionModal`, `TerminalPanel`, `ConsoleView`, `InputArea`.
- Hook `useConnection` para comunicarse con Rust vía Tauri (`invoke` + eventos `data-rx`, `conn-status`, `conn-error`).
- Backend Tauri con conexiones Serial/TCP/UDP en hilos independientes, comandos `connect`/`send_data`/`disconnect` y estado global de conexiones.
- Listado y búsqueda de puertos seriales disponibles (`list_serial_ports`) en el modal de nueva conexión.
- Opción para liberar un puerto serial ocupado (`release_serial_port`, termina el proceso que lo retiene) y baudios de 50 a 460800.
- Contador de bytes TX/RX por sesión y por cada entrada del log.
- Formatos de trama ASCII, HEX, DEC y BIN para envío y visualización RX.
- API HTTP local con Axum (`/api/health`, `/api/connections`, `/api/send`), token Bearer y bind solo a loopback.
- Evento `data-tx` para mostrar en la terminal los envíos del API y de la UI tras escribirlos en la conexión.
- Modal **API local** con puerto, token, estado y ejemplos curl.

### Pendiente
- Conectar el selector de temas DaisyUI a la UI.
