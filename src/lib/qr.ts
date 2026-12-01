import createQrCode from 'qrcode-generator';

/**
 * A QR code as an inline SVG string that scales to its container. Modules are drawn as one path in
 * `color` with crisp edges, so it prints sharply inside a PDF. Error correction is low because the code is
 * printed clean on paper, which keeps the module count (and so the printed module size) small.
 */
export function qrCodeSvg(text: string, color: string): string {
  const qr = createQrCode(0, 'L');
  qr.addData(text);
  qr.make();

  const quietZone = 2;
  const count = qr.getModuleCount();
  const size = count + quietZone * 2;
  let path = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) path += `M${col + quietZone} ${row + quietZone}h1v1h-1z`;
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="Verification QR code"><path fill="${color}" d="${path}"/></svg>`;
}
