import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { ON_CAMERA, styles } from './scannerStyles';

interface ScannerTopBarProps {
  onCancel: () => void;
  /** Whether to offer the flash: on a phone, once the camera is allowed. */
  showTorch: boolean;
  torch: boolean;
  onToggleTorch: () => void;
}

/** Cancel on the left and the flash on the right, drawn over the camera. */
export function ScannerTopBar({ onCancel, showTorch, torch, onToggleTorch }: ScannerTopBarProps) {
  return (
    <View style={styles.topBar} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel" hitSlop={10} onPress={onCancel} style={styles.chromeButton}>
        <Text style={styles.chromeLabel}>Cancel</Text>
      </Pressable>
      {showTorch ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={torch ? 'Turn flash off' : 'Turn flash on'}
          accessibilityState={{ selected: torch }}
          hitSlop={10}
          onPress={onToggleTorch}
          style={styles.chromeButton}>
          <SymbolView
            name={{ ios: torch ? 'bolt.fill' : 'bolt.slash.fill', android: torch ? 'flash_on' : 'flash_off' }}
            tintColor={ON_CAMERA}
            size={18}
          />
        </Pressable>
      ) : (
        <View style={styles.torchSpacer} />
      )}
    </View>
  );
}
