use axum::{
    extract::{rejection::JsonRejection, DefaultBodyLimit, Query, State},
    http::{header::AUTHORIZATION, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use crate::{send_to_connection, AppState, SendError};

const MAX_BODY_BYTES: usize = 64 * 1024;
const MAX_PAGE_CHUNKS: usize = 500;
const MAX_PAGE_BYTES: usize = 256 * 1024;

pub fn router(app: AppHandle) -> Router {
    Router::new()
        .route("/api/health", get(health))
        .route("/api/connections", get(connections))
        .route("/api/messages", get(messages))
        .route("/api/send", post(send))
        .layer(DefaultBodyLimit::max(MAX_BODY_BYTES))
        .with_state(app)
}

async fn health() -> Json<Value> {
    Json(json!({ "ok": true, "service": "aquiles-boy" }))
}

async fn connections(State(app): State<AppHandle>, headers: HeaderMap) -> Response {
    if !authorized(&app, &headers) {
        return error_response(StatusCode::UNAUTHORIZED, "Token inválido o ausente.");
    }

    let state = app.state::<AppState>();
    let connections = match state.connections.lock() {
        Ok(connections) => connections,
        Err(_) => {
            return error_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                "No se pudo acceder al estado de las conexiones.",
            )
        }
    };

    let list: Vec<Value> = connections
        .iter()
        .map(|(id, handle)| {
            json!({
                "id": id,
                "protocol": &handle.protocol,
                "address": &handle.address,
            })
        })
        .collect();

    Json(json!({ "ok": true, "connections": list })).into_response()
}

#[derive(Deserialize)]
struct MessagesQuery {
    connection_id: String,
    #[serde(default)]
    after: Option<u64>,
    #[serde(default)]
    limit: Option<usize>,
}

async fn messages(
    State(app): State<AppHandle>,
    headers: HeaderMap,
    Query(query): Query<MessagesQuery>,
) -> Response {
    if !authorized(&app, &headers) {
        return error_response(StatusCode::UNAUTHORIZED, "Token inválido o ausente.");
    }

    let state = app.state::<AppState>();
    let exists = state
        .connections
        .lock()
        .map(|connections| connections.contains_key(&query.connection_id))
        .unwrap_or(false);
    if !exists {
        return error_response(
            StatusCode::NOT_FOUND,
            format!("Conexión no encontrada: {}", query.connection_id),
        );
    }

    let after = query.after.unwrap_or(0);
    let limit = query.limit.unwrap_or(100).clamp(1, MAX_PAGE_CHUNKS);

    let page = {
        let histories = match state.histories.lock() {
            Ok(histories) => histories,
            Err(_) => {
                return error_response(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "No se pudo acceder al historial de la conexión.",
                )
            }
        };
        let history = histories.get(&query.connection_id);
        let oldest_seq = history.map_or(1, |h| h.oldest_seq());
        let head_seq = history.map_or(1, |h| h.next_seq);
        let dropped = history.map_or(0, |h| h.dropped);

        if after > 0 && after.saturating_add(1) < oldest_seq {
            return gap_response(oldest_seq, head_seq, dropped);
        }

        let mut items = Vec::new();
        let mut bytes = 0;
        let mut last_seq = after;
        let mut has_more = false;
        if let Some(history) = history {
            for chunk in history.chunks.iter().filter(|chunk| chunk.seq > after) {
                if items.len() >= limit || bytes + chunk.data.len() > MAX_PAGE_BYTES {
                    has_more = true;
                    break;
                }
                bytes += chunk.data.len();
                last_seq = chunk.seq;
                items.push(json!({
                    "seq": chunk.seq,
                    "timestamp": chunk.timestamp,
                    "data": to_hex(&chunk.data),
                }));
            }
        }
        (oldest_seq, head_seq, dropped, last_seq, has_more, items)
    };

    let (oldest_seq, head_seq, dropped, next_seq, has_more, items) = page;
    Json(json!({
        "ok": true,
        "connection_id": query.connection_id,
        "oldest_seq": oldest_seq,
        "head_seq": head_seq,
        "next_seq": next_seq,
        "dropped": dropped,
        "has_more": has_more,
        "messages": items,
    }))
    .into_response()
}

fn gap_response(oldest_seq: u64, head_seq: u64, dropped: u64) -> Response {
    (
        StatusCode::GONE,
        Json(json!({
            "ok": false,
            "error": "El cursor quedó atrás del historial retenido: hubo pérdida de datos.",
            "oldest_seq": oldest_seq,
            "head_seq": head_seq,
            "dropped": dropped,
        })),
    )
        .into_response()
}

fn to_hex(data: &[u8]) -> String {
    data.iter()
        .map(|byte| format!("{byte:02X}"))
        .collect::<Vec<_>>()
        .join(" ")
}

#[derive(Deserialize)]
struct SendRequest {
    connection_id: String,
    data: String,
    #[serde(default)]
    format: Option<String>,
}

async fn send(
    State(app): State<AppHandle>,
    headers: HeaderMap,
    payload: Result<Json<SendRequest>, JsonRejection>,
) -> Response {
    if !authorized(&app, &headers) {
        return error_response(StatusCode::UNAUTHORIZED, "Token inválido o ausente.");
    }

    let Json(request) = match payload {
        Ok(payload) => payload,
        Err(rejection) => {
            return error_response(
                StatusCode::BAD_REQUEST,
                format!("JSON inválido: {rejection}"),
            )
        }
    };

    let format = request
        .format
        .as_deref()
        .unwrap_or("ascii")
        .to_ascii_lowercase();
    let bytes = match decode_data(&request.data, &format) {
        Ok(bytes) => bytes,
        Err(error) => return error_response(StatusCode::BAD_REQUEST, error),
    };
    let byte_count = bytes.len();

    let state = app.state::<AppState>();
    match send_to_connection(state.inner(), &request.connection_id, bytes) {
        Ok(()) => (
            StatusCode::OK,
            Json(json!({
                "ok": true,
                "connection_id": &request.connection_id,
                "bytes": byte_count,
            })),
        )
            .into_response(),
        Err(SendError::NotFound) => error_response(
            StatusCode::NOT_FOUND,
            format!("Conexión no encontrada: {}", request.connection_id),
        ),
        Err(SendError::Closed) => error_response(
            StatusCode::GONE,
            format!("La conexión se cerró: {}", request.connection_id),
        ),
        Err(SendError::Unavailable) => error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            SendError::Unavailable.message(),
        ),
    }
}

fn authorized(app: &AppHandle, headers: &HeaderMap) -> bool {
    let Some(state) = app.try_state::<AppState>() else {
        return false;
    };
    let expected = format!("Bearer {}", state.api_token);
    headers
        .get(AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| value == expected.as_str())
}

fn error_response(status: StatusCode, message: impl Into<String>) -> Response {
    let message = message.into();
    (status, Json(json!({ "ok": false, "error": message }))).into_response()
}

fn split_parts(data: &str) -> Vec<&str> {
    data.split(|c: char| c.is_whitespace() || c == ',')
        .filter(|part| !part.is_empty())
        .collect()
}

fn decode_data(data: &str, format: &str) -> Result<Vec<u8>, String> {
    if data.is_empty() {
        return Err("La trama está vacía.".into());
    }

    match format {
        "ascii" => Ok(data.as_bytes().to_vec()),
        "hex" => {
            let clean: String = data
                .chars()
                .filter(|c| !c.is_whitespace() && *c != ',')
                .collect();
            if clean.is_empty()
                || clean.len() % 2 != 0
                || !clean.chars().all(|c| c.is_ascii_hexdigit())
            {
                return Err("HEX inválido: usa pares como \"FF 01\".".into());
            }
            let mut bytes = Vec::with_capacity(clean.len() / 2);
            for i in (0..clean.len()).step_by(2) {
                bytes.push(
                    u8::from_str_radix(&clean[i..i + 2], 16)
                        .map_err(|_| "HEX inválido: usa pares como \"FF 01\".".to_string())?,
                );
            }
            Ok(bytes)
        }
        "dec" => {
            let parts = split_parts(data);
            if parts.is_empty() {
                return Err("La trama está vacía.".into());
            }
            parts
                .iter()
                .map(|part| {
                    part.parse::<u8>().map_err(|_| {
                        "DEC inválido: usa bytes de 0 a 255, ej. \"255 1 10\".".to_string()
                    })
                })
                .collect()
        }
        "bin" => {
            let parts = split_parts(data);
            if parts.is_empty() {
                return Err("La trama está vacía.".into());
            }
            parts
                .iter()
                .map(|part| {
                    if part.len() != 8 || !part.chars().all(|c| c == '0' || c == '1') {
                        return Err(
                            "BIN inválido: usa grupos de 8 bits, ej. \"11111111 00000001\"."
                                .to_string(),
                        );
                    }
                    u8::from_str_radix(part, 2)
                        .map_err(|_| "BIN inválido: usa grupos de 8 bits.".to_string())
                })
                .collect()
        }
        other => Err(format!(
            "Formato no soportado: {other}. Usa ascii, hex, dec o bin."
        )),
    }
}
