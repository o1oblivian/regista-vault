import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState, type ComponentType, type Ref } from 'react';
import { ActivityIndicator, Alert, BackHandler, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WebView as WebViewInstance, WebViewMessageEvent, WebViewProps } from 'react-native-webview';

import { PrimaryButton } from '@/components/primary-button';
import { ThemedView } from '@/components/themed-view';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { LABEL_FONT, SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { rememberItemPhoto, stagePendingFormPhoto } from '@/features/add/itemPhoto';
import { downloadPageImage } from '@/features/catalog/online/downloadPageImage';
import {
  COLLECT_IMAGES_SCRIPT,
  PAGE_DETAILS_SCRIPT,
  fieldsFromPage,
  parsePageMessage,
  pickBestImage,
  pickModeScript,
  searchPhrase,
  webAddress,
  type PageDetails,
} from '@/features/catalog/online/pageImage';
import { itemNameFromQuery } from '@/features/catalog/online/scanWebFallback';
import type { CapturedImage } from '@/features/media/capture';
import { PhotoCropper } from '@/features/media/PhotoCropper';
import { haptics } from '@/lib/haptics';
import { persistMedia } from '@/lib/media-storage';
import { optionalModule } from '@/lib/optionalModule';

/** The package types its component as a generic class whose default makes every prop `never`, so it is typed here by hand. */
type BrowserProps = WebViewProps & { ref?: Ref<WebViewInstance> };

const getWebView = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('react-native-webview').WebView as ComponentType<BrowserProps>
);
const Browser = getWebView();

const USER_AGENT = Platform.select({
  ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  default:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
});

interface FindOnlineProps {
  /** A product page, or words to search for one. Opened on arrival. */
  query: string;
  /** Words used to choose the product photo. Defaults to a search phrase from `query`. */
  photoQuery?: string;
  /**
   * What the scan already found. When this is set, the photo (or continuing without one) opens Add item with
   * these fields, instead of starting a fresh item from the photo alone.
   */
  carry?: Record<string, string>;
}

const PHOTO_BLOCKED = 'This site blocked that photo, so it cannot be cropped. Pick another picture on the page, or continue to the item.';

/**
 * A real browser for a product page. One button takes the page's main product photo; another lets the person
 * tap the exact picture. The picture is saved on the phone before the cropper opens. After a scan, continuing
 * opens the item form with what the scan already read.
 */
export function FindOnline({ query, photoQuery, carry }: FindOnlineProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const browser = useRef<WebViewInstance>(null);
  const canGoBack = useRef(false);
  const detailsRef = useRef<PageDetails | null>(null);
  const goTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [typed, setTyped] = useState(query.trim());
  const [uri, setUri] = useState(() => webAddress(query));
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [framing, setFraming] = useState<CapturedImage | null>(null);

  /** What the product is called. A page address or a barcode search is not a name. */
  const productName = itemNameFromQuery(photoQuery) || itemNameFromQuery(query) || itemNameFromQuery(searchPhrase(typed));

  const goToItem = (photo?: string, facts?: PageDetails | null) => {
    if (goTimer.current) {
      clearTimeout(goTimer.current);
      goTimer.current = null;
    }
    void deliver(photo, facts);
  };

  /**
   * Copies a cropped photo into the app's documents, then puts that file on the form.
   * Returning to the open Step 1 sets the photo on the form that is already there, so a new mount cannot
   * drop the file or let the barcode lookup replace it. A first arrival passes a short id instead of the
   * `file://` address, which a route tends to mangle.
   */
  const deliver = async (photo?: string, facts?: PageDetails | null) => {
    const params = fieldsFromPage(carry ?? {}, facts ?? detailsRef.current, undefined);
    const fromForm = params.fromForm === '1';
    delete params.fromForm;
    const named = productName !== '' && !/^https?:\/\//i.test(productName);
    if (named && (params.name ?? '').trim() === '') params.name = productName;
    const raw = photo?.trim() ?? '';
    let stored = raw;
    if (raw && !/^https?:\/\//i.test(raw)) {
      setBusy(true);
      try {
        stored = await persistMedia(raw, 'photos', 'image/jpeg');
      } catch {
        stored = raw;
      } finally {
        setBusy(false);
      }
    }
    if (stored && !/^https?:\/\//i.test(stored)) {
      if (fromForm) stagePendingFormPhoto(stored);
      else {
        params.photoRef = rememberItemPhoto(stored);
        delete params.photo;
      }
    } else if (stored) {
      params.photo = stored;
    }
    // The form is already open under this screen. Going back keeps its fields and applies the cropped file there.
    if (fromForm) {
      router.back();
      return;
    }
    router.replace({ pathname: '/asset/new', params });
  };

  const remember = (facts: PageDetails) => {
    detailsRef.current = facts;
  };

  // Back inside the page first, so a few taps through a shop do not close the whole screen.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack.current) return false;
      browser.current?.goBack();
      return true;
    });
    return () => {
      subscription.remove();
      if (goTimer.current) clearTimeout(goTimer.current);
    };
  }, []);

  const open = () => {
    const next = webAddress(typed);
    if (next === '') return;
    setNotice(null);
    setPicking(false);
    setUri(next);
  };

  const keep = async (url: string, page: string) => {
    setBusy(true);
    setNotice(null);
    setPicking(false);
    try {
      const image = await downloadPageImage(url, page || uri);
      let decoded: { width: number; height: number; scale: number };
      try {
        decoded = await Image.loadAsync(image.uri);
      } catch {
        throw new Error(PHOTO_BLOCKED);
      }
      const scale = decoded.scale > 0 ? decoded.scale : 1;
      const width = Math.round(decoded.width * scale);
      const height = Math.round(decoded.height * scale);
      if (width < 32 || height < 32) throw new Error(PHOTO_BLOCKED);
      haptics.success();
      setFraming({ ...image, width, height });
    } catch (error) {
      const message = error instanceof Error ? error.message : PHOTO_BLOCKED;
      const pageUrl = page || uri;
      Alert.alert('Could not use that photo', message, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Retry', onPress: () => void keep(url, pageUrl) },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const onMessage = (event: WebViewMessageEvent) => {
    const message = parsePageMessage(event.nativeEvent.data);
    if (!message) return;
    if (message.type === 'details') {
      remember(message.details);
      if (goTimer.current) goToItem(undefined, message.details);
      return;
    }
    if (message.type === 'pickMiss') {
      setNotice('That is not a photo. Tap the picture itself.');
      return;
    }
    if (message.type === 'picked') {
      remember(message.details);
      setPicking(false);
      void keep(message.url, message.page);
      return;
    }
    remember(message.details);
    const best = pickBestImage(message.images, message.details.name || productName);
    if (!best) {
      setNotice('No product photo found on this page. Open the product’s own page, or tap Pick a photo.');
      return;
    }
    void keep(best.url, message.url);
  };

  const continueToItem = () => {
    if (!Browser || uri === '') {
      goToItem();
      return;
    }
    browser.current?.injectJavaScript(PAGE_DETAILS_SCRIPT);
    if (goTimer.current) clearTimeout(goTimer.current);
    goTimer.current = setTimeout(() => goToItem(), 700);
  };

  const takePagePhoto = () => {
    setNotice(null);
    browser.current?.injectJavaScript(COLLECT_IMAGES_SCRIPT);
  };

  const togglePicking = () => {
    const next = !picking;
    setPicking(next);
    setNotice(next ? 'Tap the photo you want.' : null);
    browser.current?.injectJavaScript(pickModeScript(next));
  };

  const canAct = Boolean(Browser) && uri !== '' && !busy;

  return (
    <ThemedView style={styles.screen}>
      <View style={[styles.addressRow, { borderBottomColor: colors.border }]}>
        <SymbolView name={{ ios: 'magnifyingglass', android: 'search' }} tintColor={colors.text} size={18} />
        <TextInput
          accessibilityLabel="Search the web or enter a web address"
          value={typed}
          onChangeText={setTyped}
          onSubmitEditing={open}
          placeholder="Search for the product, or paste its page"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          selectionColor={colors.accent}
          style={[styles.input, { color: colors.text }]}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Go" hitSlop={Spacing.two} onPress={open}>
          <Text style={[styles.go, { color: colors.accent }]}>GO</Text>
        </Pressable>
      </View>

      <View style={styles.page}>
        {!Browser ? (
          <Text style={[styles.message, { color: colors.textSecondary }]}>
            This build cannot open web pages. Continue to the item and add a photo from the form.
          </Text>
        ) : uri === '' ? (
          <Text style={[styles.message, { color: colors.textSecondary }]}>
            Search for the product above, or paste the address of its page. Then take its photo from the page.
          </Text>
        ) : (
          <Browser
            ref={browser}
            source={{ uri }}
            userAgent={USER_AGENT}
            originWhitelist={['https://*', 'http://*']}
            setSupportMultipleWindows={false}
            javaScriptEnabled
            domStorageEnabled
            onMessage={onMessage}
            onLoadStart={() => {
              setLoading(true);
              setPicking(false);
            }}
            onLoadEnd={() => {
              setLoading(false);
              browser.current?.injectJavaScript(PAGE_DETAILS_SCRIPT);
            }}
            onNavigationStateChange={(state) => {
              canGoBack.current = state.canGoBack;
            }}
            onError={() => setNotice('That page could not be opened. Check the connection, or try another page.')}
            onHttpError={() => setNotice('That page did not open. Try another one.')}
            style={styles.browser}
          />
        )}
        {busy ? (
          <View style={[styles.preparing, { backgroundColor: colors.background }]} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.accent} />
            <Text style={[styles.preparingText, { color: colors.text }]}>Preparing the photo…</Text>
          </View>
        ) : loading ? (
          <View pointerEvents="none" style={styles.busy}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : null}
      </View>

      <View style={[styles.bar, { borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
        {notice ? (
          <Text accessibilityLiveRegion="polite" style={[styles.notice, { color: colors.text }]}>
            {notice}
          </Text>
        ) : null}
        <View style={styles.buttons}>
          <PrimaryButton label="Use page photo" onPress={takePagePhoto} disabled={!canAct || picking} style={styles.button} />
          <PrimaryButton
            label={picking ? 'Stop picking' : 'Pick a photo'}
            variant="secondary"
            onPress={togglePicking}
            disabled={!canAct}
            style={styles.button}
          />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Continue to the item" onPress={continueToItem} disabled={busy} hitSlop={LINK_HIT_SLOP}>
          <Text style={[styles.library, { color: colors.accent }]}>Continue to the item</Text>
        </Pressable>
      </View>

      {framing ? (
        <PhotoCropper
          enhance
          image={framing}
          onCancel={() => setFraming(null)}
          onUnavailable={() => {
            setFraming(null);
            Alert.alert('Could not use that photo', PHOTO_BLOCKED);
          }}
          onConfirm={(image) => {
            setFraming(null);
            goToItem(image.uri, detailsRef.current);
          }}
        />
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 2,
    marginHorizontal: Spacing.three,
    height: 52,
    borderBottomWidth: 1,
  },
  input: { flex: 1, fontFamily: SERIF_FONT, fontSize: 17, paddingVertical: 0 },
  go: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4 },
  page: { flex: 1 },
  browser: { flex: 1 },
  message: { padding: Spacing.four, fontFamily: SERIF_FONT, fontSize: 16, lineHeight: 23 },
  busy: { position: 'absolute', top: Spacing.three, alignSelf: 'center' },
  preparing: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    top: '40%',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.four,
    paddingHorizontal: Spacing.four,
  },
  preparingText: { fontFamily: SERIF_FONT, fontSize: 17, textAlign: 'center' },
  bar: { gap: Spacing.two, paddingHorizontal: Spacing.three, paddingTop: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  notice: { fontSize: 14, lineHeight: 20 },
  buttons: { flexDirection: 'row', gap: Spacing.two },
  button: { flex: 1, paddingHorizontal: Spacing.two },
  library: { fontSize: 13, textAlign: 'center', paddingVertical: Spacing.one },
});
