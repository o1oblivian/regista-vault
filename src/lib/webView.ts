import type { ComponentType, Ref } from 'react';
import type { WebView as WebViewInstance, WebViewProps } from 'react-native-webview';

import { optionalModule } from './optionalModule';

/** The package types its component as a generic class whose default makes every prop `never`, so it is typed here by hand. */
export type BrowserProps = WebViewProps & { ref?: Ref<WebViewInstance> };

/** The WebView component, or null where this build has no native WebView. */
export const getWebView = optionalModule(
  () => require('react-native-webview').WebView as ComponentType<BrowserProps>
);
