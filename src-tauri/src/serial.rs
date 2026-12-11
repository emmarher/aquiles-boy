use std::io::{Read, Write};
use std::sync::mpsc::{Receiver, TryRecvError};
use std::time::Duration;

use serialport::{ClearBuffer, SerialPort};
use tauri::AppHandle;

use crate::{emit_data, emit_error, emit_status, emit_tx, finish};

pub fn spawn(
    app: AppHandle,
    id: String,
    port_name: String,
    baud_rate: u32,
    rx_write: Receiver<Vec<u8>>,
    rx_close: Receiver<()>,
) {
    std::thread::spawn(move || {
        let mut port = match serialport::new(&port_name, baud_rate)
            .timeout(Duration::from_millis(50))
            .open()
        {
            Ok(port) => port,
            Err(e) => {
                emit_error(&app, &id, format!("Fallo al abrir puerto: {e}"));
                finish(&app, &id);
                return;
            }
        };

        let _ = port.clear(ClearBuffer::All);
        emit_status(&app, &id, "connected");

        let mut buf = [0u8; 1024];

        loop {
            match rx_close.try_recv() {
                Ok(()) | Err(TryRecvError::Disconnected) => break,
                Err(TryRecvError::Empty) => {}
            }

            if let Ok(data) = rx_write.try_recv() {
                if let Err(e) = port.write_all(&data).and_then(|_| port.flush()) {
                    emit_error(&app, &id, format!("Error de escritura: {e}"));
                    break;
                }
                emit_tx(&app, &id, data);
            }

            match port.read(&mut buf) {
                Ok(n) if n > 0 => emit_data(&app, &id, buf[..n].to_vec()),
                Ok(_) => {}
                Err(ref e)
                    if e.kind() == std::io::ErrorKind::TimedOut
                        || e.kind() == std::io::ErrorKind::WouldBlock => {}
                Err(e) => {
                    emit_error(&app, &id, format!("Puerto desconectado: {e}"));
                    break;
                }
            }
        }

        finish(&app, &id);
    });
}
