/** What the owner chose after reading the export preview. */
export type ExportPdfChoice = 'share' | 'print' | 'cancel';

export interface ExportPdfRequest {
  title: string;
  /** Finished PDF on this phone. Native exports preview this file. */
  uri?: string;
  /** PDF bytes from `printToFileAsync`. Expo Go cannot always read the print file back. */
  base64?: string;
  /** The printable document. When this is set, the in-app preview shows it. */
  html?: string;
  /** Share is offered when the finished PDF can be handed on. */
  canShare: boolean;
  /**
   * When set, Share runs this and the preview stays open. The preview closes only when the owner taps Close.
   */
  onShare?: () => Promise<void>;
  /**
   * When set, Print / Save PDF runs this and the preview stays open. The preview closes only when the owner taps Close.
   */
  onPrint?: () => Promise<void>;
}

type PreviewOpener = (request: ExportPdfRequest) => Promise<ExportPdfChoice>;

let opener: PreviewOpener | null = null;

/** The root preview host registers here. Passing null unregisters it. */
export function setExportPdfPreview(next: PreviewOpener | null): void {
  opener = next;
}

/**
 * Shows the export for checking. A request with HTML opens the in-app preview.
 * A phone request with only a PDF file still opens that file. If the preview host is not mounted,
 * the export continues so a missing screen cannot block the file.
 */
export async function confirmExportPdf(request: ExportPdfRequest): Promise<ExportPdfChoice> {
  if (request.html) {
    if (!opener) return request.canShare ? 'share' : 'print';
    return opener(request);
  }
  if (request.uri || request.base64) {
    const { openNativePdf } = await import('./openNativePdf');
    return openNativePdf(request);
  }
  if (!opener) return request.canShare ? 'share' : 'print';
  return opener(request);
}
