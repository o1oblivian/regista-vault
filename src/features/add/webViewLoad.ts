/**
 * The banner state for the in-app browser. Kept pure so the navigations that clear a page-open error, and the
 * late subresource errors that must not show one, can be tested without a WebView.
 */
export interface WebViewLoadState {
  /** The page-open error banner to show, or null. */
  error: string | null;
  /** The address of the navigation the WebView is on. */
  url: string;
  /** True once the main document for this navigation has finished loading successfully. */
  loaded: boolean;
  /** True when the main document for this navigation failed. */
  failed: boolean;
}

export type WebViewLoadEvent =
  | { type: 'loadStart'; url?: string }
  | { type: 'loadEnd'; url?: string }
  | { type: 'navigation'; url: string }
  | { type: 'error'; url?: string; notice: string }
  | { type: 'httpError'; url?: string; notice: string };

export const initialWebViewLoadState: WebViewLoadState = { error: null, url: '', loaded: false, failed: false };

export function reduceWebViewLoad(state: WebViewLoadState, event: WebViewLoadEvent): WebViewLoadState {
  switch (event.type) {
    case 'loadStart':
      return { ...state, url: event.url || state.url, error: null, loaded: false, failed: false };
    case 'navigation':
      if (!event.url || event.url === state.url) return state;
      return { ...state, url: event.url, error: null, loaded: false, failed: false };
    case 'loadEnd':
      // onLoadEnd fires after a failure too; keep the error from this failed load until the next navigation.
      if (state.failed) return state;
      return { ...state, url: event.url || state.url, error: null, loaded: true };
    case 'error':
      // A subresource, CORS or bot-check block after the main frame loaded is not a page-open error.
      if (state.loaded) return state;
      if (event.url && state.url && event.url !== state.url) return state;
      return { ...state, error: event.notice, failed: true, loaded: false };
    case 'httpError':
      // HTTP status blocks can be transient (for example a subresource or bot check). Leave `failed` false so a
      // successful main-frame load clears the banner, and ignore anything after the main frame already loaded.
      if (state.loaded) return state;
      if (event.url && state.url && event.url !== state.url) return state;
      return { ...state, error: event.notice };
  }
}
