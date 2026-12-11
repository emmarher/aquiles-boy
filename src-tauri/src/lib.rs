mod api;
mod serial;
mod tcp;
mod udp;

use std::collections::HashMap;
use std::sync::mpsc;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Emitter, Manager};

pub(crate) struct ConnectionHandle {
    pub(crate) tx_write: mpsc::Sender<Vec<u8>>,
    pub(crate) tx_close: mpsc::Sender<()>,
    pub(crate) protocol: String,
    pub(crate) address: String,
}

pub(crate) struct ApiStatus {
    pub(crate) active: bool,
    pub(crate) error: Option<String>,
}

pub struct AppState {
    pub(crate) connections: Mutex<HashMap<String, ConnectionHandle>>,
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
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let _ = app.emit(
        "data-rx",
        serde_json::json!({ "id": id, "data": data, "timestamp": timestamp }),
    );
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
fn disconnect(state: tauri::State<AppState>, id: String) -> Result<(), String> {
    let mut connections = state.connections.lock().map_err(|e| e.to_string())?;
    let handle = connections
        .remove(&id)
        .ok_or("La conexión no existe")?;
    let _ = handle.tx_close.send(());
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
