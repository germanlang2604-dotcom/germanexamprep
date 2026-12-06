// Microphone for the Sprechen exam (window.gepRec), used from Dart through
// JS interop (lib/exams/sprechen_audio.dart).
// - Records with MediaRecorder: WebM/Opus where supported, MP4/AAC on
//   Safari. Echo cancellation is on, so the exam's own voices are not
//   recorded.
// - Measures the level (for the meter) and counts pauses over 2 s after
//   the speaker has started (a fluency signal; the transcription model
//   gives no word timestamps).
// - Keeps only the last recording, in memory, until it is uploaded
//   (upload) or dropped (discard). Nothing is stored in the browser.
// - snippet(): a 16 kHz mono WAV piece of the last recording (base64), for
//   the Aussprache evaluation.
(() => {
  let stream = null, ctx = null, analyser = null, buf = null;
  let rec = null, chunks = [], mime = '', startedAt = 0, meter = null;
  let heard = false, silentSince = 0, pauses = 0, peak = 0;
  let last = null; // { blob, sec, pauses, peak }
  const SPEECH = 0.015;

  const pickMime = () => ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/ogg;codecs=opus']
    .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';

  async function ensureMic() {
    if (stream && stream.getAudioTracks().some((t) => t.readyState === 'live')) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) return false;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      return false;
    }
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const src = ctx.createMediaStreamSource(stream);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    src.connect(analyser);
    buf = new Float32Array(analyser.fftSize);
    return true;
  }

  function level() {
    if (!analyser) return 0;
    analyser.getFloatTimeDomainData(buf);
    let s = 0;
    for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  }

  function tick() {
    const l = level(), now = performance.now();
    if (l > peak) peak = l;
    if (l > SPEECH) {
      if (heard && silentSince && now - silentSince > 2000) pauses++;
      heard = true;
      silentSince = 0;
    } else if (heard && !silentSince) {
      silentSince = now;
    }
  }

  async function start() {
    if (!(await ensureMic())) return false;
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    if (rec && rec.state !== 'inactive') rec.stop();
    last = null;
    mime = pickMime();
    rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
    chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    heard = false; silentSince = 0; pauses = 0; peak = 0;
    rec.start(1000);
    startedAt = performance.now();
    clearInterval(meter);
    meter = setInterval(tick, 100);
    return true;
  }

  function stop() {
    return new Promise((resolve) => {
      clearInterval(meter);
      if (!rec || rec.state === 'inactive') return resolve(null);
      const sec = (performance.now() - startedAt) / 1000;
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: (rec.mimeType || mime || 'audio/webm').split(';')[0] });
        chunks = [];
        last = { blob, sec, pauses, peak };
        resolve({ sec, pauses, peak, bytes: blob.size, mime: blob.type });
      };
      rec.stop();
    });
  }

  const ext = (type) => (type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm');

  /** Sends the last recording as multipart "file" plus the fields; resolves { status, text }. */
  async function upload(url, headers, fields) {
    if (!last) return { status: 0, text: 'no_recording' };
    const form = new FormData();
    form.append('file', last.blob, `turn.${ext(last.blob.type)}`);
    form.append('sec', String(Math.round(last.sec * 10) / 10));
    form.append('pauses', String(last.pauses));
    for (const [k, v] of Object.entries(fields || {})) form.append(k, String(v));
    try {
      const r = await fetch(url, { method: 'POST', headers, body: form });
      return { status: r.status, text: await r.text() };
    } catch (e) {
      return { status: 0, text: String(e) };
    }
  }

  function discard() { last = null; }

  /** Plays the last recording (microphone test); resolves when it ends. */
  function playLast() {
    return new Promise((resolve) => {
      if (!last) return resolve(false);
      const url = URL.createObjectURL(last.blob);
      const a = new Audio(url);
      const done = (ok) => { URL.revokeObjectURL(url); resolve(ok); };
      a.onended = () => done(true);
      a.onerror = () => done(false);
      a.play().catch(() => done(false));
    });
  }

  function toBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  /** 16 kHz mono 16-bit WAV of [start, start+len) seconds of the last recording, as base64 (or '' on failure). */
  async function snippet(start, len) {
    try {
      if (!last) return '';
      const c = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const decoded = await c.decodeAudioData(await last.blob.arrayBuffer());
      const from = Math.max(0, Math.min(start, Math.max(0, decoded.duration - 1)));
      const dur = Math.max(0.5, Math.min(len, decoded.duration - from));
      const rate = 16000;
      const off = new OfflineAudioContext(1, Math.ceil(dur * rate), rate);
      const src = off.createBufferSource();
      src.buffer = decoded;
      src.connect(off.destination);
      src.start(0, from, dur);
      const pcm = (await off.startRendering()).getChannelData(0);
      const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
      const w = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
      w(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
      out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
      out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
      w(36, 'data'); out.setUint32(40, pcm.length * 2, true);
      for (let i = 0; i < pcm.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true);
      return toBase64(new Uint8Array(out.buffer));
    } catch (e) {
      return '';
    }
  }

  /** Stops the microphone (leaving the page). */
  function release() {
    clearInterval(meter);
    try { if (rec && rec.state !== 'inactive') rec.stop(); } catch (e) { /* ignore */ }
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null; analyser = null; last = null;
  }

  window.gepRec = { ensureMic, start, stop, level, upload, discard, playLast, snippet, release, supported: () => Boolean(window.MediaRecorder && navigator.mediaDevices) };
})();
