import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import type { ViewMode } from '@/components/ListToolbar';
import { LABEL_FONT, SERIF_FONT, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

const BAR_HEIGHT = 56;
const CELL = 56;
const ICON = 28;


interface CollectionToolbarProps {
  /** "41 items", shown in the middle of the bar. */
  countLabel: string;
  query: string;
  onChangeQuery: (text: string) => void;
  /** A category is selected: the burger wears a small mark. */
  isFiltering: boolean;
  onOpenMenu: () => void;
  /** Opens the barcode / QR scanner from the search bar. */
  onScan: () => void;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
}

/**
 * One ruled bar for the list: burger and search on the left, list and tiles on the right, split by thin
 * dividers. Tapping search turns the bar into a search field; closing it clears the search.
 */
export function CollectionToolbar({
  countLabel,
  query,
  onChangeQuery,
  isFiltering,
  onOpenMenu,
  onScan,
  viewMode,
  onChangeViewMode,
}: CollectionToolbarProps) {
  const colors = useTheme();
  const [isSearching, setIsSearching] = useState(query.length > 0);
  const frame = { borderColor: colors.border };

  const closeSearch = () => {
    onChangeQuery('');
    setIsSearching(false);
  };

  if (isSearching) {
    return (
      <View style={[styles.bar, frame]}>
        <View style={[styles.cell, styles.divider, frame]}>
          <SymbolView name={{ ios: 'magnifyingglass', android: 'search' }} tintColor={colors.text} size={22} />
        </View>
        <TextInput
          accessibilityLabel="Search assets"
          autoFocus
          value={query}
          onChangeText={onChangeQuery}
          placeholder="What are you looking for?"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          selectionColor={colors.accent}
          style={[styles.input, { color: colors.text }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scan a serial, barcode or QR code"
          onPress={() => {
            haptics.tap();
            onScan();
          }}
          style={[styles.cell, styles.dividerLeft, frame]}>
          <SymbolView name={{ ios: 'barcode.viewfinder', android: 'barcode_scanner' }} tintColor={colors.text} size={22} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close search"
          onPress={closeSearch}
          style={[styles.cell, styles.dividerLeft, frame]}>
          <SymbolView name={{ ios: 'xmark', android: 'close' }} tintColor={colors.text} size={20} />
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.bar, frame]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isFiltering ? 'Categories, a filter is on' : 'Categories'}
        onPress={() => {
          haptics.tap();
          onOpenMenu();
        }}
        style={[styles.cell, styles.divider, frame]}>
        <SymbolView name={{ ios: 'line.3.horizontal', android: 'menu' }} tintColor={colors.text} size={24} />
        {isFiltering ? <View style={[styles.dot, { backgroundColor: colors.accent }]} /> : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Search"
        onPress={() => {
          haptics.tap();
          setIsSearching(true);
        }}
        style={[styles.cell, styles.divider, frame]}>
        <SymbolView name={{ ios: 'magnifyingglass', android: 'search' }} tintColor={colors.text} size={24} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Scan a serial, barcode or QR code"
        onPress={() => {
          haptics.tap();
          onScan();
        }}
        style={[styles.cell, styles.divider, frame]}>
        <SymbolView name={{ ios: 'barcode.viewfinder', android: 'barcode_scanner' }} tintColor={colors.text} size={24} />
      </Pressable>

      <Text style={[styles.count, { color: colors.textMuted }]} numberOfLines={1}>
        {countLabel}
      </Text>

      <ModeButton
        label="List view"
        isActive={viewMode === 'list'}
        onPress={() => onChangeViewMode('list')}
        shape="single"
      />
      <ModeButton
        label="Tile view"
        isActive={viewMode === 'tiles'}
        onPress={() => onChangeViewMode('tiles')}
        shape="grid"
      />
    </View>
  );
}

function ModeButton({
  label,
  isActive,
  onPress,
  shape,
  withDivider = false,
}: {
  label: string;
  isActive: boolean;
  onPress: () => void;
  shape: 'single' | 'grid';
  withDivider?: boolean;
}) {
  const colors = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isActive }}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={[styles.cell, withDivider && styles.dividerLeft, { borderColor: colors.border }]}>
      <ViewIcon shape={shape} color={isActive ? colors.accent : colors.textMuted} />
    </Pressable>
  );
}

/** The two view icons drawn as plain squares: one solid block for the list, four small blocks for tiles. */
function ViewIcon({ shape, color }: { shape: 'single' | 'grid'; color: string }) {
  return (
    <Svg width={ICON} height={ICON} viewBox="0 0 30 30">
      {shape === 'single' ? (
        <Rect x={0} y={0} width={30} height={30} fill={color} />
      ) : (
        <>
          <Rect x={0} y={0} width={13} height={13} fill={color} />
          <Rect x={17} y={0} width={13} height={13} fill={color} />
          <Rect x={0} y={17} width={13} height={13} fill={color} />
          <Rect x={17} y={17} width={13} height={13} fill={color} />
        </>
      )}
    </Svg>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: BAR_HEIGHT,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cell: { width: CELL, alignItems: 'center', justifyContent: 'center' },
  divider: { borderRightWidth: StyleSheet.hairlineWidth },
  dividerLeft: { borderLeftWidth: StyleSheet.hairlineWidth },
  dot: { position: 'absolute', top: 12, right: 12, width: 7, height: 7 },
  count: {
    flex: 1,
    paddingHorizontal: 16,
    alignSelf: 'center',
    fontFamily: LABEL_FONT,
    fontSize: 11,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
  },
  input: { flex: 1, paddingHorizontal: 16, fontFamily: SERIF_FONT, fontSize: 18, paddingVertical: 0 },
});
