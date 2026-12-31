/* Whisper no navegador (transformers.js). Devolve o mesmo JSON do whisper-cli: um item por palavra. */
import { pipeline, env } from '@huggingface/transformers';
env.backends.onnx.wasm.wasmPaths = new URL('./', self.location.href).href; env.allowLocalModels = false;
const REPO = { tiny: 'onnx-community/whisper-tiny_timestamped', base: 'onnx-community/whisper-base_timestamped', small: 'onnx-community/whisper-small_timestamped', turbo: 'onnx-community/whisper-large-v3-turbo_timestamped' };
onmessage = async ({ data: d }) => {
  try {
    const b = await d.wav.arrayBuffer(), v = new DataView(b); let o = 12; while (v.getUint32(o, false) !== 0x64617461) o += 8 + v.getUint32(o + 4, true);
    const i16 = new Int16Array(b.slice(o + 8, b.byteLength - (b.byteLength - o - 8) % 2)), pcm = new Float32Array(i16.length); for (let i = 0; i < i16.length; i++) pcm[i] = i16[i] / 32768;
    const gpu = !!(navigator.gpu && await navigator.gpu.requestAdapter().catch(() => null)), sum = {};
    const pg = p => { if (p.status === 'progress' && p.total) { sum[p.file] = [p.loaded, p.total]; const s = Object.values(sum).reduce((a, x) => [a[0] + x[0], a[1] + x[1]], [0, 0]); postMessage({ p: s[0] / s[1] * .3, label: 'Baixando o modelo' }); } };
    const load = g => pipeline('automatic-speech-recognition', REPO[d.model], { device: g ? 'webgpu' : 'wasm', dtype: g ? { encoder_model: d.model === 'turbo' ? 'fp16' : 'fp32', decoder_model_merged: 'q4' } : 'q8', progress_callback: pg });
    let asr; try { asr = await load(gpu); } catch (e) { if (!gpu) throw e; asr = await load(false); }
    /* a biblioteca dá a cada token o tempo do seguinte; aqui tudo volta uma posição */
    const md = asr.model, ex = md._extract_token_timestamps.bind(md); md._extract_token_timestamps = (...a) => { const t = ex(...a), L = t.dims[1]; for (let i = 0; i < t.dims[0]; i++) t.data.copyWithin(i * L + 1, i * L, (i + 1) * L - 1); return t; };
    /* pedaços de 28 s cortados no ponto mais quieto, para o progresso andar e nenhuma palavra ser partida */
    const R = 16000, tr = [], N = pcm.length; let at = 0;
    while (at < N) {
      let end = Math.min(N, at + 28 * R);
      if (end < N) { let best = Infinity, k = end; for (let i = end - 6 * R; i < end; i += 800) { let s = 0; for (let j = i; j < i + 1600; j += 4) s += Math.abs(pcm[j]); if (s < best) { best = s; k = i + 800; } } end = k; }
      const part = pcm.subarray(at, end); let pk = 0; for (let i = 0; i < part.length; i += 8) pk = Math.max(pk, Math.abs(part[i]));
      if (pk > .008 && part.length > 1600) { const r = await asr(part, { return_timestamps: 'word', language: d.lang === 'auto' ? undefined : d.lang, task: d.translate ? 'translate' : 'transcribe' }); const off = at / R; for (const c of r.chunks || []) { const s = c.timestamp[0], e = c.timestamp[1] == null ? s + .3 : c.timestamp[1]; tr.push({ text: ' ' + c.text.trim(), offsets: { from: Math.round((off + s) * 1000), to: Math.round((off + e) * 1000) } }); } }
      at = end; postMessage({ p: .3 + .7 * at / N, label: 'Ouvindo a fala' });
    }
    postMessage({ json: { transcription: tr } });
  } catch (e) { postMessage({ erro: /fetch|network/i.test(e.message) ? 'O modelo não baixou. Confira a internet.' : String(e.message || e) }); }
};
