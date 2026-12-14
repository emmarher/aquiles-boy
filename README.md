# Aquiles Boy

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
- `GET /api/messages?connection_id=ID&after=0&limit=100` — requiere token; devuelve las lecturas recibidas como chunks `{ seq, timestamp, data }` en HEX. `after` es el último `seq` procesado (0 = desde lo más antiguo retenido), `limit` se acota a 500 chunks y 256 KiB por respuesta. Historial en memoria: 1 MiB por conexión, se borra al desconectar.
- `POST /api/send` — requiere token; cuerpo `{ "connection_id": "...", "data": "...", "format": "ascii" }` (`ascii`, `hex`, `dec` o `bin`; por defecto `ascii`). Límite de 64 KiB.

```bash
TOKEN="<token>"
curl -s http://127.0.0.1:1430/api/health
curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:1430/api/connections
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:1430/api/messages?connection_id=ID&after=0&limit=100"
curl -s -X POST http://127.0.0.1:1430/api/send \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"connection_id":"ID","data":"41 54 0D 0A","format":"hex"}'
```

Respuestas: `200` correcto, `400` datos/formato inválido, `401` token ausente o incorrecto, `404` conexión inexistente, `410` conexión cerrada o cursor anterior al historial retenido (incluye `oldest_seq`, `head_seq` y `dropped` para resincronizar).

## Scripts

- `npm run dev` — dev de Vite (puerto 1420).
- `npm run build` — build de producción del frontend (tsc + vite → `dist/`).
- `npm run tauri` — CLI de Tauri (atajo de `npx tauri`).

## Compilar y distribuir

Requisitos: Node 18+, Rust estable y el toolchain de MSVC en Windows.

La versión que muestra la UI (sidebar) se lee de `package.json`; la que llevan el ejecutable y los instaladores sale de `src-tauri/tauri.conf.json`, y Cargo tiene la suya en `src-tauri/Cargo.toml`. Las tres están en **2.1.0**: súbelas juntas o la app y el instalador mostrarán números distintos.

### Ejecutable suelto (sin instalador)

```bash
npm run tauri -- build --no-bundle
```

Compila el frontend (`beforeBuildCommand`), el backend Rust en release y deja **solo el binario**:

```
src-tauri/target/release/aquiles-boy.exe
```

No genera MSI ni NSIS. Es portable: se puede copiar a otra máquina Windows con WebView2 (viene preinstalado en Windows 10/11).

### Ejecutable + instaladores

```bash
npm run tauri -- build
```

Produce el mismo binario y además los instaladores, porque `tauri.conf.json` tiene `"bundle": { "targets": "all" }`:

```
src-tauri/target/release/bundle/msi/*.msi
src-tauri/target/release/bundle/nsis/*-setup.exe
```

### Solo backend (sin pipeline de Tauri)

```bash
npm run build
cd src-tauri
cargo build --release
```

Útil para iterar en Rust: no ejecuta `beforeBuildCommand` (usa el `dist/` que ya exista) ni genera instaladores.

Notas:

- El primer build descarga y compila todas las dependencias de Rust; puede tardar varios minutos. Los siguientes son incrementales.
- El binario se llama `aquiles-boy.exe` (nombre del paquete Cargo). `Aquiles Boy` es el `productName` que usan los bundles, accesos directos e instaladores.
- Compilar no requiere el token de la API: se genera en cada arranque (o se fija con `AQUILES_API_TOKEN`).
