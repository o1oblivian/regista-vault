import type { PermissionResponse } from 'expo-camera';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';

import { RED, styles } from './scannerStyles';

interface CameraPermissionNoticeProps {
  /** Null until the system has answered. */
  permission: PermissionResponse | null;
  onAllow: () => void;
  onManual: () => void;
}

/** Shown in place of the camera until it is allowed: a spinner while asking, then the way to allow it. */
export function CameraPermissionNotice({ permission, onAllow, onManual }: CameraPermissionNoticeProps) {
  if (!permission) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={RED} />
      </View>
    );
  }
  if (permission.granted) return null;
  return (
    <View style={[styles.centered, styles.permission]}>
      <Text style={styles.permissionText}>Regista needs the camera to read barcodes and QR codes.</Text>
      <PrimaryButton
        label={permission.canAskAgain ? 'Allow camera' : 'Open Settings'}
        onPress={permission.canAskAgain ? onAllow : () => void Linking.openSettings()}
      />
      <Pressable accessibilityRole="button" accessibilityLabel="Enter manually" onPress={onManual} style={styles.manualOutline}>
        <Text style={styles.chromeLabel}>Enter manually</Text>
      </Pressable>
    </View>
  );
}
