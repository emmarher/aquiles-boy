# aquiles-port

Cliente de terminal serie/TCP/UDP de escritorio construido con **Tauri 2**, **React 19**, **TypeScript**, **Vite**, **Tailwind CSS v4** y **DaisyUI**.

Permite abrir varias conexiones (Serial, TCP, UDP) en pestañas, ver los datos entrantes/salientes en una consola y enviar comandos, con la lógica de comunicación delegada al backend Rust de Tauri.

## Estructura del frontend (`src/`)

```
src/
├── components/
│   ├── Sidebar.tsx         # menú lateral (+ Serial, + TCP, + UDP)
│   ├── TabBar.tsx          # pestañas superiores y botón Split
│   ├── ConnectionModal.tsx # formulario para crear la conexión
│   ├── TerminalPanel.tsx   # panel completo (Header, Consola, Input)
│   ├── ConsoleView.tsx     # caja negra con los logs
│   └── InputArea.tsx       # input y switch ASCII/HEX
├── hooks/
│   └── useConnection.ts    # hook que se comunica con Rust (Tauri)
├── types.ts                # interfaces de TypeScript
├── App.tsx                 # componente principal y estado global
└── index.css               # Tailwind + DaisyUI
```

## Backend (`src-tauri/`)

El código Rust vive en `src-tauri/src/`. Cada conexión corre en su propio hilo (`serial.rs`, `tcp.rs`, `udp.rs`) y se controla desde `lib.rs` mediante los comandos `connect`, `send_data` y `disconnect`. Los eventos que emite al frontend son `data-rx`, `conn-status` y `conn-error`.

## Scripts

- `npm run dev` — dev de Vite (puerto 1420)
- `npm run build` — build de producción (tsc + vite)
- `npm run tauri` — CLI de Tauri
