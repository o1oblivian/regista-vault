/** A message from the on-phone plate reader. The photo never leaves the phone; only this result comes back. */
export type PlateReaderMessage =
  | { type: 'ready' }
  | { type: 'text'; text: string; id?: number }
  | { type: 'error'; message: string; id?: number };

/** Turns one WebView message into a result. Anything else is ignored. */
export function parsePlateReaderMessage(raw: string): PlateReaderMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const message = parsed as { type?: unknown; text?: unknown; message?: unknown; id?: unknown };
  if (message.type === 'ready') return { type: 'ready' };
  if (message.type === 'text') {
    const text = typeof message.text === 'string' ? message.text : '';
    return typeof message.id === 'number' ? { type: 'text', text, id: message.id } : { type: 'text', text };
  }
  if (message.type === 'error') {
    const text = typeof message.message === 'string' ? message.message : 'reader failed';
    return typeof message.id === 'number' ? { type: 'error', message: text, id: message.id } : { type: 'error', message: text };
  }
  return null;
}

/**
 * Page that reads one photo in the WebView. The engine is downloaded once; the photo is passed in and stays here.
 * Expo Go has no built-in text reader, and this page is what lets a pin read a printed plate there.
 */
export const PLATE_READER_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body>
<script src="https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js"></script>
<script>
  var worker = null;
  function reply(message) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
  }
  function boot() {
    Tesseract.createWorker('eng', 1, {
      workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
      corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
      langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int'
    }).then(function (created) {
      worker = created;
      return worker.setParameters({ tessedit_pageseg_mode: '6' });
    }).then(function () {
      reply({ type: 'ready' });
    }).catch(function (error) {
      reply({ type: 'error', message: String(error && error.message ? error.message : error) });
    });
  }
  function onIncoming(event) {
    var payload;
    try { payload = JSON.parse(event.data); } catch (error) { return; }
    if (!payload || !payload.image || !worker) return;
    var id = payload.id;
    worker.recognize(payload.image).then(function (result) {
      var text = result && result.data && result.data.text ? result.data.text : '';
      reply({ type: 'text', id: id, text: text });
    }).catch(function (error) {
      reply({ type: 'error', id: id, message: String(error && error.message ? error.message : error) });
    });
  }
  document.addEventListener('message', onIncoming);
  window.addEventListener('message', onIncoming);
  boot();
</script>
</body>
</html>`;
