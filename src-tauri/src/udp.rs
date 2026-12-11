use std::net::UdpSocket;
use std::sync::mpsc::{Receiver, TryRecvError};
use std::time::Duration;

use tauri::AppHandle;

use crate::{emit_data, emit_error, emit_status, emit_tx, finish};

pub fn spawn(
    app: AppHandle,
    id: String,
    target_addr: String,
    rx_write: Receiver<Vec<u8>>,
    rx_close: Receiver<()>,
) {
    std::thread::spawn(move || {
        let socket = match UdpSocket::bind("0.0.0.0:0") {
            Ok(socket) => socket,
            Err(e) => {
                emit_error(&app, &id, format!("Error UDP bind: {e}"));
                finish(&app, &id);
                return;
            }
        };

        let _ = socket.set_read_timeout(Some(Duration::from_millis(100)));
        emit_status(&app, &id, "connected");

        let mut buf = [0u8; 4096];

        loop {
            match rx_close.try_recv() {
                Ok(()) | Err(TryRecvError::Disconnected) => break,
                Err(TryRecvError::Empty) => {}
            }

            if let Ok(data) = rx_write.try_recv() {
                if let Err(e) = socket.send_to(&data, &target_addr) {
                    emit_error(&app, &id, format!("Error UDP send: {e}"));
                    break;
                }
                emit_tx(&app, &id, data);
            }

            match socket.recv_from(&mut buf) {
                Ok((n, _)) if n > 0 => emit_data(&app, &id, buf[..n].to_vec()),
                Ok(_) => {}
                Err(ref e)
                    if e.kind() == std::io::ErrorKind::TimedOut
                        || e.kind() == std::io::ErrorKind::WouldBlock => {}
                Err(e) => {
                    emit_error(&app, &id, format!("Error UDP recv: {e}"));
                    break;
                }
            }
        }

        finish(&app, &id);
    });
}
