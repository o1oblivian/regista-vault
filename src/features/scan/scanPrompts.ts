import { Alert } from 'react-native';

import type { ScanPrompts } from './routeScanCore';

/** The questions a scan can ask, as native alerts. Dismissing any of them is a "no". */
export const alertPrompts: ScanPrompts = {
  confirmLink: ({ host, secure }) =>
    new Promise((resolve) => {
      Alert.alert(
        'Open this link?',
        `This code points to ${host}.${secure ? '' : ' The link is not encrypted.'} Regista can read the page to fill in the product details. If you do not open it, Regista fills in what it can from the code itself.`,
        [
          { text: 'Do not open', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Open link', onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) }
      );
    }),
  chooseOwned: ({ asset, others }) =>
    new Promise((resolve) => {
      const more = others > 0 ? ` and ${others} more like it` : '';
      Alert.alert(
        'You already have this',
        `${asset.name}${more} ${others > 0 ? 'are' : 'is'} already filed. Open ${others > 0 ? 'the first' : 'it'}, or add another one?`,
        [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve('cancel') },
          { text: 'Add another', onPress: () => resolve('add') },
          { text: 'Open', onPress: () => resolve('open') },
        ],
        { cancelable: true, onDismiss: () => resolve('cancel') }
      );
    }),
  notify: (title, message) => {
    Alert.alert(title, message);
  },
};
