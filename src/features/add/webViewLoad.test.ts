import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { initialWebViewLoadState, reduceWebViewLoad, type WebViewLoadState } from './webViewLoad';

const PAGE_ERROR = 'That page could not be opened. Check the connection, or try another page.';
const HTTP_ERROR = 'That page did not open. Try another one.';

function reduce(state: WebViewLoadState, event: Parameters<typeof reduceWebViewLoad>[1]): WebViewLoadState {
  return reduceWebViewLoad(state, event);
}

describe('WebView page-open error banner lifecycle', () => {
  it('clears the error on the next load start and URL change', () => {
    let state = reduce(initialWebViewLoadState, { type: 'loadStart', url: 'https://one.example.test/a' });
    state = reduce(state, { type: 'error', url: 'https://one.example.test/a', notice: PAGE_ERROR });
    assert.equal(state.error, PAGE_ERROR);

    state = reduce(state, { type: 'loadStart', url: 'https://two.example.test/b' });
    assert.equal(state.error, null);
    assert.equal(state.failed, false);

    state = reduce(state, { type: 'error', url: 'https://two.example.test/b', notice: PAGE_ERROR });
    state = reduce(state, { type: 'navigation', url: 'https://three.example.test/c' });
    assert.equal(state.error, null);
    assert.equal(state.url, 'https://three.example.test/c');
  });

  it('clears the error when a subsequent navigation finishes loading successfully', () => {
    let state = reduce(initialWebViewLoadState, { type: 'loadStart', url: 'https://one.example.test/a' });
    state = reduce(state, { type: 'error', url: 'https://one.example.test/a', notice: PAGE_ERROR });
    state = reduce(state, { type: 'loadStart', url: 'https://two.example.test/b' });
    state = reduce(state, { type: 'loadEnd', url: 'https://two.example.test/b' });
    assert.equal(state.error, null);
    assert.equal(state.loaded, true);
  });

  it('keeps a fatal main-frame error through that failed load until the next navigation', () => {
    let state = reduce(initialWebViewLoadState, { type: 'loadStart', url: 'https://one.example.test/a' });
    state = reduce(state, { type: 'error', url: 'https://one.example.test/a', notice: PAGE_ERROR });
    state = reduce(state, { type: 'loadEnd', url: 'https://one.example.test/a' });
    assert.equal(state.error, PAGE_ERROR);
    assert.equal(state.loaded, false);

    state = reduce(state, { type: 'loadStart', url: 'https://two.example.test/b' });
    assert.equal(state.error, null);
  });

  it('never shows an error for subresource, CORS or bot-check blocks after the main frame loaded', () => {
    let state = reduce(initialWebViewLoadState, { type: 'loadStart', url: 'https://one.example.test/a' });
    state = reduce(state, { type: 'loadEnd', url: 'https://one.example.test/a' });
    assert.equal(state.loaded, true);

    state = reduce(state, { type: 'error', url: 'https://one.example.test/a', notice: PAGE_ERROR });
    assert.equal(state.error, null);
    state = reduce(state, { type: 'httpError', url: 'https://cdn.example.test/x.js', notice: HTTP_ERROR });
    assert.equal(state.error, null);
    assert.equal(state.loaded, true);
  });

  it('clears a transient HTTP error when the main frame finishes loading', () => {
    let state = reduce(initialWebViewLoadState, { type: 'loadStart', url: 'https://one.example.test/a' });
    state = reduce(state, { type: 'httpError', url: 'https://one.example.test/a', notice: HTTP_ERROR });
    assert.equal(state.error, HTTP_ERROR);
    state = reduce(state, { type: 'loadEnd', url: 'https://one.example.test/a' });
    assert.equal(state.error, null);
    assert.equal(state.loaded, true);
  });
});
