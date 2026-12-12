import { File } from 'expo-file-system';
import { useEffect, useRef, type ComponentType, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import type { WebView as WebViewInstance, WebViewMessageEvent, WebViewProps } from 'react-native-webview';

import type { RecognizeText } from '@/features/capture/extract/extractFromImage';
import { optionalModule } from '@/lib/optionalModule';

import { parsePlateReaderMessage, PLATE_READER_HTML } from './plateOcr';

type BrowserProps = WebViewProps & { ref?: Ref<WebViewInstance> };

const getWebView = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('react-native-webview').WebView as ComponentType<BrowserProps>
);
const Browser = getWebView();

const getImageManipulator = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('expo-image-manipulator') as typeof import('expo-image-manipulator')
);

/** How long the engine may take to download the first time. Later reads reuse it. */
const READY_MS = 30_000;
/** Long edge of the photo sent to the reader. Large enough for small print, small enough to pass across. */
const PLATE_EDGE = 1800;

export type PlateReaderStatus = 'starting' | 'ready' | 'failed';

type Waiter = (ok: boolean) => void;

let post: ((payload: string) => void) | null = null;
let ready = false;
let failed = false;
let waiters: Waiter[] = [];
let job = 0;
let pending: ((text: string, id: number | undefined) => void) | null = null;
let pendingFail: ((error: Error, id: number | undefined) => void) | null = null;

function settleWaiters(ok: boolean) {
  const current = waiters;
  waiters = [];
  for (const waiter of current) waiter(ok);
}

function whenReady(): Promise<void> {
  if (ready) return Promise.resolve();
  if (failed) return Promise.reject(new Error('plate reader failed'));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiters = waiters.filter((waiter) => waiter !== finish);
      reject(new Error('plate reader timed out'));
    }, READY_MS);
    const finish: Waiter = (ok) => {
      clearTimeout(timer);
      if (ok) resolve();
      else reject(new Error('plate reader failed'));
    };
    waiters.push(finish);
  });
}

/** Called by the hidden page when it has something to say. */
export function receivePlateReaderMessage(raw: string) {
  const message = parsePlateReaderMessage(raw);
  if (!message) return;
  if (message.type === 'ready') {
    ready = true;
    failed = false;
    settleWaiters(true);
    return;
  }
  if (message.type === 'error' && !ready) {
    failed = true;
    settleWaiters(false);
    return;
  }
  if (message.type === 'text') pending?.(message.text, message.id);
  else if (message.type === 'error') pendingFail?.(new Error(message.message), message.id);
}

function attach(send: (payload: string) => void) {
  post = send;
  ready = false;
  failed = false;
}

function detach() {
  post = null;
  ready = false;
  failed = false;
  settleWaiters(false);
  pendingFail?.(new Error('plate reader closed'), undefined);
  pending = null;
  pendingFail = null;
}

/** Shrinks a still so the reader can take it, then hands back a data URL. The file stays on the phone. */
async function plateImageUrl(uri: string): Promise<string> {
  let target = uri;
  const ImageManipulator = getImageManipulator();
  if (ImageManipulator) {
    try {
      const context = ImageManipulator.ImageManipulator.manipulate(uri);
      context.resize({ width: PLATE_EDGE });
      const rendered = await context.renderAsync();
      const saved = await rendered.saveAsync({ format: ImageManipulator.SaveFormat.JPEG, compress: 0.85 });
      target = saved.uri;
    } catch (error) {
      console.log('[plate] could not resize the still', error instanceof Error ? error.message : String(error));
    }
  }
  const base64 = await new File(target).base64();
  return `data:image/jpeg;base64,${base64}`;
}

/**
 * Reads the printed text in one photo. Resolves once the hidden page is ready, including the first download.
 * Throws when the page is not mounted or the read fails, so the camera can try another frame.
 */
export const recognizePlate: RecognizeText = async (uri) => {
  await whenReady();
  if (!post) throw new Error('plate reader is not open');
  const id = ++job;
  const image = await plateImageUrl(uri);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (pending === resolveText) {
        pending = null;
        pendingFail = null;
      }
      reject(new Error('plate read timed out'));
    }, 20_000);
    const resolveText = (text: string, replyId: number | undefined) => {
      if (replyId !== id) return;
      clearTimeout(timer);
      pending = null;
      pendingFail = null;
      resolve(text);
    };
    const rejectText = (error: Error, replyId: number | undefined) => {
      if (replyId !== undefined && replyId !== id) return;
      clearTimeout(timer);
      pending = null;
      pendingFail = null;
      reject(error);
    };
    pending = resolveText;
    pendingFail = rejectText;
    post?.(JSON.stringify({ id, image }));
  });
};

/**
 * The page that reads a plate. Mounted only while a pin is open on a phone with no built-in text reader.
 * It is a pixel off screen: the camera stays in front, and the photo is sent in when a still is taken.
 */
export function PlateReader({ onStatus }: { onStatus: (status: PlateReaderStatus) => void }) {
  const page = useRef<WebViewInstance>(null);
  const onStatusRef = useRef(onStatus);
  const bootTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    onStatusRef.current = onStatus;
  }, [onStatus]);

  useEffect(() => {
    if (!Browser) {
      onStatusRef.current('failed');
      return;
    }
    onStatusRef.current('starting');
    attach((payload) => page.current?.postMessage(payload));
    bootTimer.current = setTimeout(() => onStatusRef.current('failed'), 35_000);
    return () => {
      if (bootTimer.current) clearTimeout(bootTimer.current);
      detach();
    };
  }, []);

  if (!Browser) return null;

  return (
    <View pointerEvents="none" style={styles.host}>
      <Browser
        ref={page}
        source={{ html: PLATE_READER_HTML, baseUrl: 'https://cdn.jsdelivr.net' }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        cacheEnabled
        mixedContentMode="always"
        onMessage={(event: WebViewMessageEvent) => {
          const wasReady = ready;
          receivePlateReaderMessage(event.nativeEvent.data);
          const message = parsePlateReaderMessage(event.nativeEvent.data);
          if (message?.type === 'ready') {
            if (bootTimer.current) clearTimeout(bootTimer.current);
            onStatusRef.current('ready');
          }
          if (message?.type === 'error' && !wasReady) onStatusRef.current('failed');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', width: 4, height: 4, top: 0, left: 0, opacity: 0.05 },
});
