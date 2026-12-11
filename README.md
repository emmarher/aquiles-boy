# aquiles-port

Cliente de terminal serie/TCP/UDP de escritorio construido con **Tauri 2**, **React 19**, **TypeScript**, **Vite**, **Tailwind CSS v4** y **DaisyUI**.

Permite abrir varias conexiones (Serial, TCP, UDP) en pestañas, ver los datos entrantes/salientes en una consola y enviar comandos, con la lógica de comunicación delegada al backend Rust de Tauri.

## Estructura del frontend (`src/`)

```
src/
├── components/
│   ├── Sidebar.tsx         # menú lateral (+ Serial, + TCP, + UDP, API local)
│   ├── TabBar.tsx          # pestañas superiores y botón Split
│   ├── ConnectionModal.tsx # formulario para crear la conexión
│   ├── TerminalPanel.tsx   # panel completo (Header, Consola, Input)
│   ├── ApiModal.tsx        # puerto, token y ejemplos de la API HTTP
│   ├── ConsoleView.tsx     # caja negra con los logs
│   └── InputArea.tsx       # input y selector de formato
├── hooks/
│   └── useConnection.ts    # hook que se comunica con Rust (Tauri)
├── formats.ts              # codificación/decodificación ASCII, HEX, DEC y BIN
├── types.ts                # interfaces de TypeScript
├── App.tsx                 # componente principal y estado global
└── index.css               # Tailwind + DaisyUI
```

## Formatos de trama

El selector del panel controla tanto el envío como la visualización RX de esa pestaña:

| Formato | Entrada | Ejemplo |
|---|---|---|
| ASCII | Texto UTF-8 | `AT+CSQ` |
| HEX | Pares hexadecimales | `41 54 0D 0A` |
| DEC | Bytes 0–255 separados por espacios o comas | `65 84 13 10` |
| BIN | Grupos de exactamente 8 bits | `01000001 01010100 00001101 00001010` |

Una trama inválida se registra como `ERROR` y no se envía.

## Backend (`src-tauri/`)

El código Rust vive en `src-tauri/src/`. Cada conexión corre en su propio hilo (`serial.rs`, `tcp.rs`, `udp.rs`) y se controla desde `lib.rs` mediante los comandos `connect`, `send_data` y `disconnect`. Los eventos que emite al frontend son `data-rx`, `conn-status` y `conn-error`.

## API HTTP local

El backend levanta un servidor **Axum** en `127.0.0.1:1430` (solo loopback). Se puede cambiar el puerto con `AQUILES_API_PORT`; el token se genera al arrancar y se puede fijar con `AQUILES_API_TOKEN`. La UI lo muestra en **API local** (Sidebar).

Endpoints:

- `GET /api/health` — público.
- `GET /api/connections` — requiere `Authorization: Bearer <token>`.
- `POST /api/send` — requiere token; cuerpo `{ "connection_id": "...", "data": "...", "format": "ascii" }` (`ascii`, `hex`, `dec` o `bin`; por defecto `ascii`). Límite de 64 KiB.

```bash
TOKEN="<token>"
curl -s http://127.0.0.1:1430/api/health
curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:1430/api/connections
curl -s -X POST http://127.0.0.1:1430/api/send \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"connection_id":"ID","data":"41 54 0D 0A","format":"hex"}'
```

Respuestas: `200` enviado, `400` datos/formato inválido, `401` token ausente o incorrecto, `404` conexión inexistente y `410` conexión cerrada.

## Scripts

- `npm run dev` — dev de Vite (puerto 1420)
- `npm run build` — build de producción (tsc + vite)
- `npm run tauri` — CLI de Tauri
