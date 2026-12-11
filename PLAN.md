# Plan: formatos DEC/BIN + API HTTP local con Axum

> Objetivo: enviar/recibir tramas en ASCII, HEX, DEC y BIN desde la UI, y exponer una API HTTP local estable (Axum puro, sin `tauri-plugin-httpd`) para que clientes externos o agentes IA inyecten datos en una conexión activa.

## Decisiones

- `Format` pasa a `'ASCII' | 'HEX' | 'DEC' | 'BIN'`.
- El selector del panel controla **envío y visualización RX** de esa pestaña.
- API con **Axum 0.8** directo, servida desde el runtime async de Tauri.
- Bind exclusivo a `127.0.0.1`; nunca `0.0.0.0`.
- Puerto por defecto **1430** (1420 lo ocupa Vite en desarrollo). Override: `AQUILES_API_PORT`.
- Token obligatorio en `/api/send` y `/api/connections`. `/api/health` público.
- Token generado al arrancar (32 bytes aleatorios en hex) y visible en la UI. Override: `AQUILES_API_TOKEN`.
- Sin dependencia npm adicional: el servidor se levanta desde Rust.

---

## Fase 1 — Formatos de entrada/salida

### Reglas

| Formato | Entrada aceptada | Salida RX |
|---|---|---|
| ASCII | Texto libre; se codifica UTF-8 | Texto decodificado |
| HEX | Pares hex separados por espacios: `FF 01` | `FF 01` |
| DEC | Decimales 0–255 separados por espacios o comas: `255 1` | `255 1` |
| BIN | Grupos de exactamente 8 bits separados por espacios: `11111111 00000001` | `11111111 00000001` |

Errores (log `ERROR`, sin envío):
- HEX: longitud impar o caracteres no hex.
- DEC: valor fuera de 0–255, decimal con punto o texto.
- BIN: grupo distinto de 8 bits o caracteres distintos de `0/1`.
- Entrada vacía.

El conteo actual se mantiene: bytes por entrada (`LogEntry.bytes`) y totales `txBytes`/`rxBytes` por sesión.

### Tareas

- [ ] `src/types.ts`: ampliar `Format` con `'DEC' | 'BIN'`.
- [ ] Crear `src/formats.ts`:
  - [ ] `encodeFrame(text, format): { data: number[] } | { error: string }`.
  - [ ] `formatFrame(bytes, format): string`.
  - [ ] `FORMAT_HINTS` con placeholder/ejemplo por formato.
- [ ] `src/App.tsx`:
  - [ ] Reemplazar el parseo HEX inline de `handleSend` por `encodeFrame`.
  - [ ] Reemplazar el formateo RX inline por `formatFrame`.
- [ ] `src/components/TerminalPanel.tsx`:
  - [ ] Añadir opciones DEC y BIN al selector (`w-28`).
  - [ ] Usar placeholder dinámico por formato.
  - [ ] Tipar callbacks con `Format` en vez de `'ASCII' | 'HEX'`.
- [ ] `src/hooks/useConnection.ts`: usar `encodeFrame`/`formatFrame` (consistencia; el hook no está cableado en App).
- [ ] Verificar visualmente que el historial (flecha arriba) conserva el texto crudo y muestra error si el formato cambió y ya no es válido.

### Aceptación

- [ ] `Hola` ASCII, `48 6F 6C 61` HEX, `72 111 108 97` DEC y `01001000 01101111 01101100 01100001` BIN producen los mismos 4 bytes.
- [ ] `DEC 256`, `BIN 101`, `HEX F` muestran error y no envían.
- [ ] RX se muestra en el formato activo y los contadores cuadran.

---

## Fase 2 — Backend Axum

### Dependencias (`src-tauri/Cargo.toml`)

```toml
axum = "0.8"
tokio = { version = "1", features = ["net"] }
rand = "0.9"
```

No se añade `tauri-plugin-httpd` ni el paquete npm asociado.

### Estado (`src-tauri/src/lib.rs`)

```rust
pub(crate) struct ConnectionHandle {
    pub(crate) tx_write: mpsc::Sender<Vec<u8>>,
    pub(crate) tx_close: mpsc::Sender<()>,
    pub(crate) protocol: String,
    pub(crate) address: String,
}

pub struct AppState {
    connections: Mutex<HashMap<String, ConnectionHandle>>,
    api_token: String,
    api_port: u16,
    api_active: bool,
    api_error: Option<String>,
}
```

- `connect` guarda `protocol` y `address` para listarlos por HTTP.
- Extraer `pub(crate) fn send_to_connection(state: &AppState, id: &str, data: Vec<u8>) -> Result<(), String>`, usado por `send_data` y por el handler HTTP.
- Nuevo comando `api_info() -> { port, token, active, error }`.

### Nuevo `src-tauri/src/api.rs`

- `pub fn router(app: AppHandle) -> Router` con estado `AppHandle`.
- Rutas:
  - `GET /api/health` → `{"ok":true,"service":"aquiles-port"}`; sin token.
  - `GET /api/connections` → `{"connections":[{"id","protocol","address"}]}`; con token.
  - `POST /api/send` → inyecta bytes; con token.

#### Contrato `/api/send`

```http
POST /api/send
Authorization: Bearer <token>
Content-Type: application/json

{
  "connection_id": "tab-123",
  "data": "65 66 67",
  "format": "dec"
}
```

- `format` opcional, por defecto `"ascii"`; acepta `ascii | hex | dec | bin` (case-insensitive).
- OK `200`: `{"ok":true,"connection_id":"tab-123","bytes":3}`.
- `401` token ausente/incorrecto.
- `400` JSON inválido, formato desconocido o datos mal formados.
- `404` `connection_id` inexistente.
- `410` conexión cerrada o canal roto.
- Límite de payload: 64 KiB; rechazar por encima.

#### Decodificación en Rust

- ASCII: `data.into_bytes()`.
- HEX: ignorar whitespace, exigir pares válidos.
- DEC: separar por whitespace/comas, `u8` (0–255).
- BIN: separar por whitespace, grupos de exactamente 8 bits.

### Arranque (`run()`)

- [ ] Leer `AQUILES_API_PORT` (default `1430`) y `AQUILES_API_TOKEN` (default aleatorio hex de 32 bytes).
- [ ] Hacer `std::net::TcpListener::bind(("127.0.0.1", port))` antes de construir el estado para saber si el puerto está libre.
- [ ] Guardar en `AppState`: `api_active`, `api_error`.
- [ ] `.manage(AppState { ... })`.
- [ ] En `.setup`, si el bind fue correcto:
  - [ ] `listener.set_nonblocking(true)`.
  - [ ] Convertir con `tokio::net::TcpListener::from_std`.
  - [ ] `tauri::async_runtime::spawn(async move { axum::serve(listener, api::router(app)).await })`.
- [ ] Si el puerto está ocupado, la app sigue funcionando y `api_info` reporta `active:false` + error.
- [ ] Registrar `api_info` en `generate_handler!` (mantener comandos como `fn` privadas por el conflicto E0255 de edition 2024).

### Seguridad

- [ ] Bind solo loopback.
- [ ] Token en cabecera `Authorization: Bearer`.
- [ ] No loguear el token.
- [ ] Sin CORS (clientes locales/CLI).
- [ ] El token solo se expone al webview mediante `api_info`.

---

## Fase 3 — UI de la API

- [ ] Crear `src/components/ApiModal.tsx`:
  - [ ] Puerto, estado (`activo` / error), token con botón copiar.
  - [ ] Ejemplos `curl` para ASCII, HEX, DEC y BIN.
- [ ] `src/components/Sidebar.tsx`: botón “API local” al final con icono `Globe`.
- [ ] `src/App.tsx`: estado `isApiOpen`, render del modal y callback del Sidebar.
- [ ] `src/types.ts`: tipo `ApiInfo { port, token, active, error? }` si se usa en TS.

---

## Fase 4 — Documentación

- [ ] `README.md`: sección “API HTTP local” con puerto, token, `/api/health`, `/api/connections`, `/api/send` y ejemplos curl/PowerShell.
- [ ] `CHANGELOG.md`: formatos DEC/BIN y API Axum.
- [ ] `AGENTS.md`: comandos/eventos existentes + nueva API HTTP y archivo `api.rs`.

---

## Fase 5 — Verificación

> Solo ejecutar compilación/app si el usuario lo pide explícitamente (regla del repo).

- [ ] `npm run tauri dev`.
- [ ] `GET /api/health` sin token → 200.
- [ ] `GET /api/connections` sin token → 401; con token → lista.
- [ ] `POST /api/send` con token y una conexión activa:
  - [ ] ASCII `"AT+CSQ\r\n"`.
  - [ ] HEX `"41 54 0D 0A"`.
  - [ ] DEC `"65 84 13 10"`.
  - [ ] BIN `"01000001 01010100 00001101 00001010"`.
- [ ] Verificar log TX, `bytes` y contadores.
- [ ] ID inexistente → 404; token inválido → 401; payload inválido → 400.
- [ ] `lsof -iTCP:1430 -sTCP:LISTEN` muestra solo `127.0.0.1`.
- [ ] Cerrar la app detiene el servidor.

---

## Orden de implementación

1. `formats.ts` + `types.ts`.
2. `App.tsx`, `TerminalPanel.tsx`, `useConnection.ts`.
3. Backend: dependencias, metadata, `api.rs`, arranque Axum.
4. Comando `api_info` + modal + Sidebar.
5. Documentación.
6. Verificación manual.

## Riesgos

- `edition = "2024"` + Tauri 2: los comandos deben seguir siendo `fn` privadas para evitar macros duplicadas (E0255).
- El puerto 1430 puede estar ocupado; la app debe degradar sin romperse.
- DEC/BIN en RX se interpretan por evento recibido, no por línea lógica; tramas partidas generan varias entradas.
- Si en el futuro se necesita HTTPS o acceso desde la red, habría que añadir TLS/CORS y cambiar el bind; fuera de alcance.
