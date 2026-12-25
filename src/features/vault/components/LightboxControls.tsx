import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/core/theme';

interface LightboxControlsProps {
  onShare: () => void;
  onPrint: () => void;
  /** Left out when the paper may only be viewed. Delete and its menu are then not shown. */
  onDelete?: () => void;
}

interface ControlProps {
  label: string;
  symbol: SymbolViewProps['name'];
  onPress: () => void;
  accessibilityState?: { expanded: boolean };
}

function Control({ label, symbol, onPress, accessibilityState }: ControlProps) {
  const colors = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={accessibilityState}
      onPress={onPress}
      style={({ pressed }) => [styles.control, { opacity: pressed ? 0.6 : 1 }]}>
      <SymbolView name={symbol} tintColor={colors.onMedia} size={22} />
      <Text style={[styles.controlLabel, { color: colors.onMedia }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Darkroom toolbar: Share Document, Print / Save PDF and a More menu that holds Delete. */
export function LightboxControls({ onShare, onPrint, onDelete }: LightboxControlsProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);

  const closeThen = (action: () => void) => () => {
    setMenuOpen(false);
    action();
  };

  return (
    <>
      {menuOpen ? (
        <Pressable
          accessibilityLabel="Close menu"
          onPress={() => setMenuOpen(false)}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {menuOpen && onDelete ? (
          <View style={[styles.menu, { backgroundColor: colors.backgroundSheet, borderColor: colors.border }]}>
            <Pressable
              accessibilityRole="menuitem"
              accessibilityLabel="Delete"
              onPress={closeThen(onDelete)}
              style={({ pressed }) => [styles.menuItem, { opacity: pressed ? 0.6 : 1 }]}>
              <SymbolView name={{ ios: 'trash', android: 'delete' }} tintColor={colors.danger} size={18} />
              <Text style={[styles.menuLabel, { color: colors.danger }]}>Delete</Text>
            </Pressable>
          </View>
        ) : null}
        <View style={[styles.bar, { backgroundColor: colors.darkroomRaised, borderColor: colors.border }]}>
          <Control
            label="Share Document"
            symbol={{ ios: 'square.and.arrow.up', android: 'share' }}
            onPress={closeThen(onShare)}
          />
          <Control
            label="Print / Save PDF"
            symbol={{ ios: 'printer', android: 'print' }}
            onPress={closeThen(onPrint)}
          />
          {onDelete ? <Control
            label="More"
            symbol={{ ios: 'ellipsis', android: 'more_horiz' }}
            onPress={() => setMenuOpen((open) => !open)}
            accessibilityState={{ expanded: menuOpen }}
          /> : null}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  dock: { paddingHorizontal: 16, paddingTop: 8, gap: 8, alignItems: 'flex-end' },
  bar: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
  },
  control: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  controlLabel: { fontSize: 11, fontWeight: '600' },
  menu: {
    minWidth: 160,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
  },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  menuLabel: { fontSize: 15, fontWeight: '600' },
});
