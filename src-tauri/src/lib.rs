mod api;
mod serial;
mod tcp;
mod udp;

use std::collections::{HashMap, VecDeque};
use std::sync::mpsc;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Emitter, Manager};

/// Presupuesto de historial por conexión; se descarta lo más viejo al llenarse.
pub(crate) const HISTORY_BYTES: usize = 1024 * 1024;

pub(crate) struct ConnectionHandle {
    pub(crate) tx_write: mpsc::Sender<Vec<u8>>,
    pub(crate) tx_close: mpsc::Sender<()>,
    pub(crate) protocol: String,
    pub(crate) address: String,
}

pub(crate) struct HistoryChunk {
    pub(crate) seq: u64,
    pub(crate) timestamp: u128,
    pub(crate) data: Vec<u8>,
}

pub(crate) struct History {
    pub(crate) chunks: VecDeque<HistoryChunk>,
    pub(crate) bytes: usize,
    pub(crate) next_seq: u64,
    pub(crate) dropped: u64,
}

impl History {
    fn new() -> Self {
        Self {
            chunks: VecDeque::new(),
            bytes: 0,
            next_seq: 1,
            dropped: 0,
        }
    }

    fn push(&mut self, timestamp: u128, data: &[u8]) {
        if data.len() > HISTORY_BYTES {
            self.dropped += 1;
            self.next_seq += 1;
            return;
        }
        while self.bytes + data.len() > HISTORY_BYTES {
            let Some(old) = self.chunks.pop_front() else {
                break;
            };
            self.bytes -= old.data.len();
            self.dropped += 1;
        }
        self.chunks.push_back(HistoryChunk {
            seq: self.next_seq,
            timestamp,
            data: data.to_vec(),
        });
        self.bytes += data.len();
        self.next_seq += 1;
    }

    pub(crate) fn oldest_seq(&self) -> u64 {
        self.chunks.front().map(|c| c.seq).unwrap_or(self.next_seq)
    }
}

pub(crate) struct ApiStatus {
    pub(crate) active: bool,
    pub(crate) error: Option<String>,
}

pub struct AppState {
    pub(crate) connections: Mutex<HashMap<String, ConnectionHandle>>,
    pub(crate) histories: Mutex<HashMap<String, History>>,
    pub(crate) api_token: String,
    pub(crate) api_port: u16,
    pub(crate) api_status: Mutex<ApiStatus>,
}

pub(crate) enum SendError {
    NotFound,
    Closed,
    Unavailable,
}

impl SendError {
    pub(crate) fn message(&self) -> &'static str {
        match self {
            Self::NotFound => "Conexión no encontrada",
            Self::Closed => "La conexión se cerró",
            Self::Unavailable => "No se pudo acceder al estado de las conexiones",
        }
    }
}

pub(crate) fn send_to_connection(
    state: &AppState,
    id: &str,
    data: Vec<u8>,
) -> Result<(), SendError> {
    let connections = state
        .connections
        .lock()
        .map_err(|_| SendError::Unavailable)?;
    let handle = connections.get(id).ok_or(SendError::NotFound)?;
    handle
        .tx_write
        .send(data)
        .map_err(|_| SendError::Closed)
}

pub(crate) fn emit_status(app: &AppHandle, id: &str, status: &str) {
    let _ = app.emit(
        "conn-status",
        serde_json::json!({ "id": id, "status": status }),
    );
}

pub(crate) fn emit_error(app: &AppHandle, id: &str, message: String) {
    let _ = app.emit(
        "conn-error",
        serde_json::json!({ "id": id, "message": message }),
    );
}

pub(crate) fn emit_data(app: &AppHandle, id: &str, data: Vec<u8>) {
    let timestamp = now_ms();
    if let Some(state) = app.try_state::<AppState>() {
        // Evita revivir el historial de una conexión ya cerrada (y sus datos huérfanos).
        let connected = state
            .connections
            .lock()
            .map(|connections| connections.contains_key(id))
            .unwrap_or(false);
        if connected {
            if let Ok(mut histories) = state.histories.lock() {
                histories
                    .entry(id.to_string())
                    .or_insert_with(History::new)
                    .push(timestamp, &data);
            }
        }
    }
    let _ = app.emit(
        "data-rx",
        serde_json::json!({ "id": id, "data": data, "timestamp": timestamp }),
    );
}

fn now_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

pub(crate) fn clear_history(app: &AppHandle, id: &str) {
    if let Some(state) = app.try_state::<AppState>() {
        if let Ok(mut histories) = state.histories.lock() {
            histories.remove(id);
        }
    }
}

pub(crate) fn emit_tx(app: &AppHandle, id: &str, data: Vec<u8>) {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let _ = app.emit(
        "data-tx",
        serde_json::json!({ "id": id, "data": data, "timestamp": timestamp }),
    );
}

/// Elimina la conexión del estado al terminar su hilo y avisa al frontend.
pub(crate) fn finish(app: &AppHandle, id: &str) {
    if let Some(state) = app.try_state::<AppState>() {
        if let Ok(mut connections) = state.connections.lock() {
            connections.remove(id);
        }
    }
    clear_history(app, id);
    emit_status(app, id, "disconnected");
}

fn set_api_error(app: &AppHandle, message: String) {
    if let Some(state) = app.try_state::<AppState>() {
        if let Ok(mut status) = state.api_status.lock() {
            status.active = false;
            status.error = Some(message);
        }
    }
}

fn random_token() -> String {
    use rand::RngCore;
    let mut bytes = [0u8; 32];
    rand::rng().fill_bytes(&mut bytes);
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

#[tauri::command]
fn connect(
    app: AppHandle,
    state: tauri::State<AppState>,
    id: String,
    protocol: String,
    address: String,
    baud_rate: Option<u32>,
) -> Result<(), String> {
    let baud_rate = match protocol.as_str() {
        "SERIAL" => Some(baud_rate.ok_or("Falta el baud rate para Serial")?),
        "TCP" | "UDP" => None,
        _ => return Err("Protocolo no soportado".into()),
    };

    let mut connections = state.connections.lock().map_err(|e| e.to_string())?;
    if connections.contains_key(&id) {
        return Err("La conexión ya está activa".into());
    }

    let (tx_write, rx_write) = mpsc::channel();
    let (tx_close, rx_close) = mpsc::channel();
    connections.insert(
        id.clone(),
        ConnectionHandle {
            tx_write,
            tx_close,
            protocol: protocol.clone(),
            address: address.clone(),
        },
    );

    match protocol.as_str() {
        "SERIAL" => serial::spawn(app, id, address, baud_rate.unwrap(), rx_write, rx_close),
        "TCP" => tcp::spawn(app, id, address, rx_write, rx_close),
        _ => udp::spawn(app, id, address, rx_write, rx_close),
    }

    Ok(())
}

#[tauri::command]
fn send_data(
    state: tauri::State<AppState>,
    id: String,
    data: Vec<u8>,
) -> Result<(), String> {
    send_to_connection(state.inner(), &id, data).map_err(|e| e.message().to_string())
}

#[tauri::command]
fn disconnect(app: AppHandle, state: tauri::State<AppState>, id: String) -> Result<(), String> {
    let mut connections = state.connections.lock().map_err(|e| e.to_string())?;
    let handle = connections
        .remove(&id)
        .ok_or("La conexión no existe")?;
    let _ = handle.tx_close.send(());
    drop(connections);
    clear_history(&app, &id);
    Ok(())
}

#[tauri::command]
fn list_serial_ports() -> Result<Vec<String>, String> {
    serialport::available_ports()
        .map(|ports| ports.into_iter().map(|p| p.port_name).collect())
        .map_err(|e| format!("No se pudieron listar los puertos: {e}"))
}

#[cfg(unix)]
fn serial_port_pids(port: &str) -> Result<Vec<u32>, String> {
    let lsof = if cfg!(target_os = "macos") { "/usr/sbin/lsof" } else { "lsof" };
    let output = std::process::Command::new(lsof)
        .arg("-t")
        .arg(port)
        .output()
        .map_err(|e| format!("No se pudo ejecutar lsof: {e}"))?;
    let own = std::process::id();
    Ok(String::from_utf8_lossy(&output.stdout)
        .split_whitespace()
        .filter_map(|pid| pid.parse::<u32>().ok())
        .filter(|pid| *pid != own)
        .collect())
}

/// Termina los procesos que tienen abierto el puerto (SIGTERM y, si persiste, SIGKILL).
#[cfg(unix)]
#[tauri::command]
async fn release_serial_port(port: String) -> Result<Vec<u32>, String> {
    if !port.starts_with("/dev/") {
        return Err("Ruta de puerto no válida".into());
    }

    tauri::async_runtime::spawn_blocking(move || {
        let pids = serial_port_pids(&port)?;
        if pids.is_empty() {
            return Err("No se encontró ningún proceso usando el puerto.".into());
        }

        for pid in &pids {
            let _ = std::process::Command::new("kill")
                .arg("-TERM")
                .arg(pid.to_string())
                .status();
        }
        std::thread::sleep(std::time::Duration::from_millis(400));

        let remaining = serial_port_pids(&port)?;
        if !remaining.is_empty() {
            for pid in &remaining {
                let _ = std::process::Command::new("kill")
                    .arg("-KILL")
                    .arg(pid.to_string())
                    .status();
            }
            std::thread::sleep(std::time::Duration::from_millis(200));

            let still = serial_port_pids(&port)?;
            if !still.is_empty() {
                let list = still
                    .iter()
                    .map(|pid| pid.to_string())
                    .collect::<Vec<_>>()
                    .join(", ");
                return Err(format!(
                    "No se pudo liberar el puerto (PIDs: {list}). Puede requerir permisos de administrador."
                ));
            }
        }

        Ok(pids)
    })
    .await
    .map_err(|e| format!("Error al liberar el puerto: {e}"))?
}

#[cfg(not(unix))]
#[tauri::command]
async fn release_serial_port(_port: String) -> Result<Vec<u32>, String> {
    Err("Liberar puerto no está soportado en este sistema.".into())
}

#[tauri::command]
fn api_info(state: tauri::State<AppState>) -> Result<serde_json::Value, String> {
    let status = state.api_status.lock().map_err(|e| e.to_string())?;
    Ok(serde_json::json!({
        "port": state.api_port,
        "token": &state.api_token,
        "active": status.active,
        "error": &status.error,
    }))
}

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let api_port = std::env::var("AQUILES_API_PORT")
                .ok()
                .and_then(|value| value.parse::<u16>().ok())
                .unwrap_or(1430);
            let api_token = std::env::var("AQUILES_API_TOKEN")
                .ok()
                .filter(|value| !value.is_empty())
                .unwrap_or_else(random_token);

            let (listener, api_status) =
                match std::net::TcpListener::bind(("127.0.0.1", api_port)) {
                    Ok(listener) => (
                        Some(listener),
                        ApiStatus {
                            active: true,
                            error: None,
                        },
                    ),
                    Err(e) => (
                        None,
                        ApiStatus {
                            active: false,
                            error: Some(format!(
                                "No se pudo abrir el puerto {api_port} en 127.0.0.1: {e}"
                            )),
                        },
                    ),
                };

            app.manage(AppState {
                connections: Mutex::new(HashMap::new()),
                histories: Mutex::new(HashMap::new()),
                api_token,
                api_port,
                api_status: Mutex::new(api_status),
            });

            if let Some(listener) = listener {
                if let Err(e) = listener.set_nonblocking(true) {
                    set_api_error(
                        app.handle(),
                        format!("No se pudo configurar el servidor API: {e}"),
                    );
                } else {
                    let app_handle = app.handle().clone();
                    tauri::async_runtime::spawn(async move {
                        match tokio::net::TcpListener::from_std(listener) {
                            Ok(listener) => {
                                if let Err(e) =
                                    axum::serve(listener, api::router(app_handle.clone())).await
                                {
                                    set_api_error(
                                        &app_handle,
                                        format!("El servidor API se detuvo: {e}"),
                                    );
                                }
                            }
                            Err(e) => set_api_error(
                                &app_handle,
                                format!("No se pudo iniciar el servidor API: {e}"),
                            ),
                        }
                    });
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            list_serial_ports,
            release_serial_port,
            connect,
            send_data,
            disconnect,
            api_info
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::{History, HISTORY_BYTES};

    #[test]
    fn history_evicts_oldest_and_tracks_gap() {
        let mut history = History::new();
        let chunk = vec![0u8; HISTORY_BYTES / 2 + 1];
        history.push(1, &chunk); // seq 1
        history.push(2, &chunk); // seq 2, expulsa seq 1
        assert_eq!(history.next_seq, 3);
        assert_eq!(history.oldest_seq(), 2);
        assert_eq!(history.dropped, 1);
        assert!(history.bytes <= HISTORY_BYTES);
    }

    #[test]
    fn history_rejects_oversized_chunk_but_keeps_sequence() {
        let mut history = History::new();
        history.push(1, &[1, 2, 3]);
        history.push(2, &vec![0u8; HISTORY_BYTES + 1]);
        history.push(3, &[4]);
        assert_eq!(history.next_seq, 4);
        assert_eq!(history.dropped, 1);
        assert_eq!(history.oldest_seq(), 1);
        assert_eq!(history.chunks.back().unwrap().seq, 3);
    }
}
