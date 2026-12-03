const MAX_PENDING_BYTES: usize = 4_096;
const MAX_EVENT_BYTES: usize = 64;
const MAX_DATA_BYTES: usize = 512;
const MAX_ID_BYTES: usize = 128;

#[derive(Debug)]
pub(crate) struct SseFrame {
    pub(crate) event: String,
    pub(crate) data: String,
}

#[derive(Default)]
pub(crate) struct BoundedSseParser {
    pending: Vec<u8>,
}

impl BoundedSseParser {
    pub(crate) fn push(&mut self, mut chunk: &[u8]) -> Result<Vec<SseFrame>, ()> {
        let mut frames = Vec::new();
        while !chunk.is_empty() {
            let available = MAX_PENDING_BYTES.saturating_sub(self.pending.len());
            if available == 0 {
                return Err(());
            }
            let count = chunk.len().min(available);
            self.pending.extend_from_slice(&chunk[..count]);
            chunk = &chunk[count..];

            while let Some((end, delimiter_len)) = find_frame_end(&self.pending) {
                let frame: Vec<u8> = self.pending.drain(..end + delimiter_len).collect();
                if let Some(frame) = parse_frame(&frame) {
                    frames.push(frame);
                }
            }
        }
        Ok(frames)
    }
}

fn find_frame_end(bytes: &[u8]) -> Option<(usize, usize)> {
    let lf = bytes.windows(2).position(|window| window == b"\n\n");
    let crlf = bytes.windows(4).position(|window| window == b"\r\n\r\n");
    match (lf, crlf) {
        (Some(lf), Some(crlf)) if crlf < lf => Some((crlf, 4)),
        (Some(lf), _) => Some((lf, 2)),
        (None, Some(crlf)) => Some((crlf, 4)),
        (None, None) => None,
    }
}

fn parse_frame(frame: &[u8]) -> Option<SseFrame> {
    let frame = std::str::from_utf8(frame).ok()?;
    let mut event = None;
    let mut data = None;
    let mut id_seen = false;
    for raw_line in frame.split('\n') {
        let line = raw_line.strip_suffix('\r').unwrap_or(raw_line);
        if line.is_empty() || line.starts_with(':') {
            continue;
        }
        let (field, value) = line.split_once(':')?;
        let value = value.strip_prefix(' ').unwrap_or(value);
        match field {
            "event" if event.is_none() && value.len() <= MAX_EVENT_BYTES => {
                event = Some(value.to_owned())
            }
            "data" if data.is_none() && value.len() <= MAX_DATA_BYTES => {
                data = Some(value.to_owned())
            }
            // Room playback events include an SSE sequence ID; it is transport metadata only.
            "id" if !id_seen && value.len() <= MAX_ID_BYTES && !value.contains('\0') => {
                id_seen = true;
            }
            _ => return None,
        }
    }
    Some(SseFrame {
        event: event?,
        data: data?,
    })
}
