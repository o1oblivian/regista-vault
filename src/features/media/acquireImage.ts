import { Alert, Linking, Platform } from 'react-native';

import { captureImage, type CaptureOptions, type CaptureSource, type CapturedImage } from './capture';

export function chooseCaptureSource(title: string): Promise<CaptureSource | null> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      undefined,
      [
        { text: 'Take Photo', onPress: () => resolve('camera') },
        { text: 'Choose from Library', onPress: () => resolve('library') },
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
      ],
      { cancelable: true, onDismiss: () => resolve(null) }
    );
  });
}

function explainCameraDenied(canAskAgain: boolean) {
  Alert.alert(
    'Camera access needed',
    canAskAgain
      ? 'Regista needs the camera to capture photos and receipts. Try again and allow access.'
      : 'Camera access is turned off for Regista. Enable it in Settings to take photos.',
    canAskAgain
      ? [{ text: 'OK' }]
      : [{ text: 'Not now', style: 'cancel' }, { text: 'Open Settings', onPress: () => void Linking.openSettings() }]
  );
}

/**
 * Asks where the image should come from, captures it and reports problems to the user.
 * Resolves with the image, or null when the user cancelled or something went wrong.
 */
export async function acquireImage(title: string, options?: CaptureOptions): Promise<CapturedImage | null> {
  const source = await chooseCaptureSource(title);
  if (source === null) return null;
  // The alert is still closing when this resumes. Opening the library in that same moment
  // is dropped on Android, so Choose from library looks like it did nothing.
  await new Promise((resolve) => setTimeout(resolve, Platform.OS === 'android' ? 400 : 250));
  return captureWithFeedback(source, options);
}

/** Skips the chooser and goes straight to `source`. */
export async function captureWithFeedback(
  source: CaptureSource,
  options?: CaptureOptions
): Promise<CapturedImage | null> {
  const result = await captureImage(source, options);
  switch (result.status) {
    case 'ok':
      return result.image;
    case 'denied':
      explainCameraDenied(result.canAskAgain);
      return null;
    case 'error':
      Alert.alert('Could not get the image', result.message);
      return null;
    case 'canceled':
      return null;
  }
}
