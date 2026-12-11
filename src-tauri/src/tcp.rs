use std::io::{Read, Write};
use std::net::TcpStream;
use std::sync::mpsc::{Receiver, TryRecvError};
use std::time::Duration;

use tauri::AppHandle;

use crate::{emit_data, emit_error, emit_status, emit_tx, finish};

pub fn spawn(
    app: AppHandle,
    id: String,
    address: String,
    rx_write: Receiver<Vec<u8>>,
    rx_close: Receiver<()>,
) {
    std::thread::spawn(move || {
        let mut stream = match TcpStream::connect(&address) {
            Ok(stream) => stream,
            Err(e) => {
                emit_error(&app, &id, format!("Error TCP connect: {e}"));
                finish(&app, &id);
                return;
            }
        };

        let _ = stream.set_read_timeout(Some(Duration::from_millis(100)));
        let _ = stream.set_nodelay(true);
        emit_status(&app, &id, "connected");

        let mut buf = [0u8; 4096];

        loop {
            match rx_close.try_recv() {
                Ok(()) | Err(TryRecvError::Disconnected) => break,
                Err(TryRecvError::Empty) => {}
            }

            if let Ok(data) = rx_write.try_recv() {
                if let Err(e) = (&stream).write_all(&data).and_then(|_| (&stream).flush()) {
                    emit_error(&app, &id, format!("Error de escritura: {e}"));
                    break;
                }
                emit_tx(&app, &id, data);
            }

            match stream.read(&mut buf) {
                Ok(n) if n > 0 => emit_data(&app, &id, buf[..n].to_vec()),
                Ok(_) => {}
                Err(ref e)
                    if e.kind() == std::io::ErrorKind::TimedOut
                        || e.kind() == std::io::ErrorKind::WouldBlock => {}
                Err(e) => {
                    emit_error(&app, &id, format!("Conexión TCP perdida: {e}"));
                    break;
                }
            }
        }

        finish(&app, &id);
    });
}
