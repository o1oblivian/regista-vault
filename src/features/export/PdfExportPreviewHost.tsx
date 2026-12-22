import { useEffect, useRef, useState } from 'react';
import { Modal } from 'react-native';

import { PdfExportPreview } from './PdfExportPreview';
import { setExportPdfPreview, type ExportPdfChoice, type ExportPdfRequest } from './previewExportPdf';

interface Session {
  request: ExportPdfRequest;
  resolve: (choice: ExportPdfChoice) => void;
}

/** Mounted once at the root so an export can be read and zoomed before it is shared or printed. */
export function PdfExportPreviewHost() {
  const [session, setSession] = useState<Session | null>(null);
  const sessionRef = useRef<Session | null>(null);

  useEffect(() => {
    setExportPdfPreview(
      (request) =>
        new Promise((resolve) => {
          sessionRef.current?.resolve('cancel');
          const next = { request, resolve };
          sessionRef.current = next;
          setSession(next);
        })
    );
    return () => setExportPdfPreview(null);
  }, []);

  const finish = (choice: ExportPdfChoice) => {
    const current = sessionRef.current;
    sessionRef.current = null;
    setSession(null);
    current?.resolve(choice);
  };

  return (
    <Modal visible={session !== null} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => finish('cancel')}>
      {session ? <PdfExportPreview request={session.request} onChoice={finish} /> : null}
    </Modal>
  );
}
