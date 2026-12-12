import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

import type { ViewMode } from '@/components/ListToolbar';
import { useRipple } from '@/components/useRipple';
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
  const ripple = useRipple();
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
          android_ripple={ripple}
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
          android_ripple={ripple}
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
        android_ripple={ripple}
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
        android_ripple={ripple}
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
        android_ripple={ripple}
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
        shape="list"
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
  shape: 'list' | 'grid';
  withDivider?: boolean;
}) {
  const colors = useTheme();
  const ripple = useRipple();
  const tint = isActive ? colors.accent : colors.textMuted;

  return (
    <Pressable
      android_ripple={ripple}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isActive }}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={[
        styles.cell,
        styles.mode,
        withDivider && styles.dividerLeft,
        { borderColor: colors.border, borderBottomColor: isActive ? colors.accent : 'transparent' },
      ]}>
      {shape === 'list' ? <ListIcon color={tint} /> : <ViewIcon color={tint} />}
    </Pressable>
  );
}

/** Three rules with a mark, the same line list the Vault toolbar uses. */
function ListIcon({ color }: { color: string }) {
  return (
    <Svg width={ICON} height={ICON} viewBox="0 0 24 24">
      <Circle cx={3.5} cy={6} r={1.35} fill={color} />
      <Circle cx={3.5} cy={12} r={1.35} fill={color} />
      <Circle cx={3.5} cy={18} r={1.35} fill={color} />
      <Line x1={7.5} y1={6} x2={21} y2={6} stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      <Line x1={7.5} y1={12} x2={21} y2={12} stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      <Line x1={7.5} y1={18} x2={21} y2={18} stroke={color} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

/** Four small blocks, the same tile mark the bar has always used. */
function ViewIcon({ color }: { color: string }) {
  return (
    <Svg width={ICON} height={ICON} viewBox="0 0 30 30">
      <Rect x={0} y={0} width={13} height={13} fill={color} />
      <Rect x={17} y={0} width={13} height={13} fill={color} />
      <Rect x={0} y={17} width={13} height={13} fill={color} />
      <Rect x={17} y={17} width={13} height={13} fill={color} />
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
  mode: { borderBottomWidth: 2, borderBottomColor: 'transparent' },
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
