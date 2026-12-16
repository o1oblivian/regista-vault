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
  function pageImage(dataUrl) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        try {
          var scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          var pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          var top = canvas.height;
          var bottom = -1;
          var left = canvas.width;
          var right = -1;
          var step = 3;
          for (var y = 0; y < canvas.height; y += step) {
            for (var x = 0; x < canvas.width; x += step) {
              var i = (y * canvas.width + x) * 4;
              var lum = pixels[i] * 0.3 + pixels[i + 1] * 0.59 + pixels[i + 2] * 0.11;
              if (lum < 188) continue;
              if (y < top) top = y;
              if (y > bottom) bottom = y;
              if (x < left) left = x;
              if (x > right) right = x;
            }
          }
          var full = canvas.toDataURL('image/jpeg', 0.92);
          if (bottom < top || right < left) { resolve(full); return; }
          var pad = 12;
          var x0 = Math.max(0, left - pad);
          var y0 = Math.max(0, top - pad);
          var w = Math.min(canvas.width - x0, right - left + pad * 2);
          var h = Math.min(canvas.height - y0, bottom - top + pad * 2);
          if (w * h < canvas.width * canvas.height * 0.2) { resolve(full); return; }
          var out = document.createElement('canvas');
          out.width = w;
          out.height = h;
          out.getContext('2d').drawImage(canvas, x0, y0, w, h, 0, 0, w, h);
          resolve(out.toDataURL('image/jpeg', 0.92));
        } catch (error) {
          resolve(dataUrl);
        }
      };
      img.onerror = function () { resolve(dataUrl); };
      img.src = dataUrl;
    });
  }
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.min.js';
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(new Error('pdf reader failed')); };
      document.head.appendChild(script);
    });
  }
  function paintPage(page) {
    var base = page.getViewport({ scale: 1 });
    var scale = Math.min(2, 1400 / Math.max(base.width, 1));
    var viewport = page.getViewport({ scale: scale });
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return page.render({ canvasContext: ctx, viewport: viewport }).promise.then(function () {
      return canvas;
    });
  }
  function renderPdf(dataUrl) {
    return loadPdfJs().then(function () {
      var comma = dataUrl.indexOf(',');
      var binary = atob(dataUrl.slice(comma + 1));
      var bytes = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      return window.pdfjsLib.getDocument({ data: bytes, disableWorker: true }).promise;
    }).then(function (pdf) {
      var count = pdf.numPages || 1;
      var indexes = count === 1 ? [1] : [1, count];
      return Promise.all(indexes.map(function (n) { return pdf.getPage(n); })).then(function (pages) {
        return Promise.all(pages.map(paintPage));
      });
    }).then(function (canvases) {
      if (canvases.length === 1) return canvases[0].toDataURL('image/jpeg', 0.92);
      var width = 0;
      var height = 0;
      canvases.forEach(function (canvas) {
        width = Math.max(width, canvas.width);
        height += canvas.height + 24;
      });
      var sheet = document.createElement('canvas');
      sheet.width = width;
      sheet.height = height;
      var ctx = sheet.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sheet.width, sheet.height);
      var y = 0;
      canvases.forEach(function (canvas) {
        ctx.drawImage(canvas, 0, y);
        y += canvas.height + 24;
      });
      return sheet.toDataURL('image/jpeg', 0.92);
    });
  }
  function onIncoming(event) {
    var payload;
    try { payload = JSON.parse(event.data); } catch (error) { return; }
    if (!payload || !payload.image || !worker) return;
    var id = payload.id;
    var mode = payload.psm ? String(payload.psm) : '6';
    var params = { tessedit_pageseg_mode: mode };
    if (mode === '3') params.preserve_interword_spaces = '1';
    var prepared = payload.pdf ? renderPdf(payload.image) : (mode === '3' ? pageImage(payload.image) : Promise.resolve(payload.image));
    worker.setParameters(params).then(function () {
      return prepared;
    }).then(function (image) {
      return worker.recognize(image);
    }).then(function (result) {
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
