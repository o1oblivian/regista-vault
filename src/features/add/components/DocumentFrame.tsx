import { Pressable } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { ScanSweep } from '@/components/ScanSweep';
import { useCaptureSweep } from '@/components/useCaptureSweep';
import { useTheme } from '@/core/theme';

import { styles } from './guidedStyles';

export function DocumentFrame({ label, uri, onCapture }: { label: string; uri: string; onCapture: () => void }) {
  const colors = useTheme();
  const sweep = useCaptureSweep(uri);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={uri ? `Replace ${label}` : `Add ${label}`}
      onPress={onCapture}
      style={[styles.frame, { borderColor: colors.borderSubtle }]}>
      <AssetPhoto uri={uri || undefined} style={styles.frameImage} accessibilityLabel={`${label} preview`} />
      <ScanSweep active={sweep} passes={1} trigger={uri} />
    </Pressable>
  );
}
