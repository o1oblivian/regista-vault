import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { Control, LABEL_FONT, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

export type ViewMode = 'list' | 'tiles';

interface ListToolbarProps {
  /** The active filter, shown beside the burger so it is never hidden. Without a menu it is a plain caption. */
  filterLabel: string;
  /** Opens the filter menu. Leave out when the screen filters some other way. */
  onOpenMenu?: () => void;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
}

/** One quiet row: the burger and the active filter on the left, the list / tiles switch on the right. */
export function ListToolbar({
  filterLabel,
  onOpenMenu,
  viewMode,
  onChangeViewMode,
}: ListToolbarProps) {
  const colors = useTheme();
  const ripple = useRipple();

  return (
    <View style={styles.row}>
      {onOpenMenu ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Menu, ${filterLabel} selected`}
          android_ripple={ripple}
          onPress={() => {
            haptics.tap();
            onOpenMenu();
          }}
          hitSlop={8}
          style={({ pressed }) => [styles.menu, { opacity: pressed ? 0.5 : 1 }]}>
          <SymbolView name={{ ios: 'line.3.horizontal', android: 'menu' }} tintColor={colors.text} size={24} />
          <Text style={[styles.label, { color: colors.text }]} numberOfLines={1}>
            {filterLabel}
          </Text>
        </Pressable>
      ) : (
        <Text style={[styles.label, { color: colors.textMuted }]} numberOfLines={1}>
          {filterLabel}
        </Text>
      )}

      <View style={styles.modes}>
        <ModeButton
          label="List view"
          isActive={viewMode === 'list'}
          onPress={() => onChangeViewMode('list')}
          symbol={{ ios: 'list.bullet', android: 'view_list' }}
        />
        <ModeButton
          label="Tile view"
          isActive={viewMode === 'tiles'}
          onPress={() => onChangeViewMode('tiles')}
          symbol={{ ios: 'square.grid.2x2', android: 'grid_view' }}
        />

      </View>
    </View>
  );
}

function ModeButton({
  label,
  isActive,
  onPress,
  symbol,
}: {
  label: string;
  isActive: boolean;
  onPress: () => void;
  symbol: ComponentProps<typeof SymbolView>['name'];
}) {
  const colors = useTheme();
  const ripple = useRipple(true);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isActive }}
      android_ripple={ripple}
      hitSlop={8}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={[styles.mode, { borderBottomColor: isActive ? colors.accent : 'transparent' }]}>
      <SymbolView name={symbol} tintColor={isActive ? colors.accent : colors.textMuted} size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Control.pad,
    minHeight: Control.chip,
  },
  menu: { flexDirection: 'row', alignItems: 'center', gap: Control.gap, flexShrink: 1 },
  label: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', flexShrink: 1 },
  modes: { flexDirection: 'row', alignItems: 'stretch', gap: Control.gap },
  mode: { width: Control.chip, height: Control.chip, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
});
