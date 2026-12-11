# Plan de implementación — aquiles-port (frontend → backend)

## Estado actual (completado)

### Diseño frontend (sin cambios de comportamiento pendientes)
- `src/App.tsx` — "cerebro" de la UI: estado de pestañas (`tabs`), split panel (`isSplit`), selección izquierda/derecha (`activeLeftId`/`activeRightId`), panel enfocado (`focusedPanel`), tema DaisyUI (`theme`), modal de creación.
- `src/types.ts` — `Protocol` ('SERIAL'|'TCP'|'UDP'), `Format` ('ASCII'|'HEX'), `LogEntry` (id/timestamp/type/content), `ConnectionTab` (id/name/protocol/address/baudRate/isConnected/logs/history).
- `src/components/`:
  - `Sidebar.tsx` — botones +Serial/+TCP/+UDP con `text-aquiles`.
  - `TabBar.tsx` — pestañas con `border-aquiles` en activa, botón Split/Unsplit.
  - `ConnectionModal.tsx` — formulario Serial (puerto + baud rate) o TCP/UDP (host:puerto), botón Crear con `bg-aquiles`.
  - `TerminalPanel.tsx` — header (protocolo, address, conectar/desconectar, descargar logs), consola con logs coloreados por tipo (TX/RX/SYSTEM/ERROR), input con selector ASCII/HEX e historial (Flecha Arriba), botón Enviar `bg-aquiles`.
  - `ConsoleView.tsx` / `InputArea.tsx` — versiones actualizadas a los nuevos tipos.
- `src/hooks/useConnection.ts` — stub Tauri: `invoke("connection_open/close/send")` + listener `aquiles:data`.
- `src/index.css` — Tailwind v4 + `@plugin "daisyui"` con themes [night, dracula, business, light, cupcake] y `@theme` con `--color-aquiles` / `--color-aquiles-hover`.
- `tailwind.config.js` — configuración de contenido, colores `aquiles` y plugins daisyUI.
- `AGENTS.md`, `CHANGELOG.md`, `README.md` actualizados, `.gitignore` extendido.

## Qué falta por implementar (plan)

### 1. Dependencias pendientes
Los componentes importan `lucide-react` (`Plus`, `X`, `Columns`, `Play`, `Square`, `RefreshCw`, `Download`) pero **no está en `package.json`**. Añadir:
```
npm install lucide-react
```
(No ejecutar compilación; solo añadir la dependencia cuando se vaya a construir.)

### 2. Backend Rust (`src-tauri/src/lib.rs`)
Actualmente solo expone el comando `greet`. Implementar:
- `connection_open({ protocol, ...opts }) -> String` — devuelve `id` de conexión.
- `connection_close({ id })` — cierra la conexión.
- `connection_send({ id, text, format })` — envía datos (formato ASCII/HEX).
- Evento Tauri `aquiles:data` con payload `{ tabId, type, content }` para recibir datos RX.
- Listado de puertos seriales disponibles (para el `<select>` de TerminalPanel).
- Manejo de múltiples conexiones concurrentes y estado `isConnected`.

### 3. Cableado real del hook con Rust
En `src/hooks/useConnection.ts` los cuerpos de `connect`, `close` y `send` ya llaman a `invoke(...)`, pero los comandos no existen en Rust todavía. Una vez implementados en el backend, el frontend funcionará sin cambios de firma.

### 4. Temas (DaisyUI)
El estado `theme` en `App.tsx` se aplica como `data-theme={theme}` en el `<div>` raíz. Añadir un selector de tema en la UI (por ejemplo, en `Sidebar` o `TabBar`) que llame a `setTheme(...)` con uno de: `night`, `dracula`, `business`, `light`, `cupcake`.

### 5. Mejoras opcionales (post-MVP)
- Historial de comandos con Flecha Abajo y borrado.
- Limitar consola a 1000 líneas (ya en `TerminalPanel.handleSend`).
- Descarga de logs (ya en `TerminalPanel.downloadLogs`).
- Reconexión automática y tiempo de conexión.

### Prioridad sugerida
1. Añadir `lucide-react`.
2. Implementar comandos Tauri en Rust.
3. Probar conexión Serial/TCP/UDP real.
4. Selector de temas.
