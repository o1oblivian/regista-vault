import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { accentSwitchTrack, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

export interface SettingRowProps {
  /** Glyph in the tinted chip at the left. */
  icon?: SymbolViewProps['name'];
  title: string;
  /** One quiet line under the title: what it does, or what state it is in. */
  subtitle?: string;
  /** Draws the subtitle in the danger colour, for a failure the owner should notice. */
  subtitleTone?: 'default' | 'danger';
  /** A short state at the right, such as a count or the chosen theme. */
  value?: string;
  /** Makes the row a switch. Leave undefined for a plain or tappable row. */
  switchValue?: boolean;
  onSwitch?: (next: boolean) => void;
  switchDisabled?: boolean;
  /** Makes the row tappable with a chevron (or a rotated one when `expanded` is set). */
  onPress?: () => void;
  /** Shows a spinner in place of the chevron and ignores taps. */
  loading?: boolean;
  destructive?: boolean;
  /** When defined the chevron turns to show the row opening, and `children` render under it. */
  expanded?: boolean;
  children?: ReactNode;
}

const CHIP = 36;
/** How far an open row's body sits past the card padding, lining up with the title. Wide controls cancel this. */
export const SETTING_ROW_INDENT = CHIP + 14;
const SWITCH_OFF_TRACK = '#2C2C2E';
const SWITCH_OFF_THUMB = '#8E8E93';
const SWITCH_ON_THUMB = '#FFFFFF';

/**
 * One line of a settings page: a tinted icon chip, a title with a short explanation beneath, and either a
 * switch, a value or a chevron at the right. Open rows reveal their controls right below, so nothing needs
 * a second screen.
 */
export function SettingRow({
  icon,
  title,
  subtitle,
  subtitleTone = 'default',
  value,
  switchValue,
  onSwitch,
  switchDisabled = false,
  onPress,
  loading = false,
  destructive = false,
  expanded,
  children,
}: SettingRowProps) {
  const colors = useTheme();
  const isSwitch = switchValue !== undefined;
  const tint = destructive ? colors.danger : colors.accent;

  const content = (
    <>
      {icon ? (
        <View style={[styles.chip, { backgroundColor: destructive ? colors.tones.danger.background : colors.backgroundSelected }]}>
          <SymbolView name={icon} tintColor={tint} size={18} />
        </View>
      ) : null}
      <View style={styles.text}>
        <Text style={[styles.title, { color: destructive ? colors.danger : colors.text }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[styles.subtitle, { color: subtitleTone === 'danger' ? colors.danger : colors.textSecondary }]}
            numberOfLines={3}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text style={[styles.value, { color: colors.textMuted }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {isSwitch ? (
        <Switch
          accessibilityLabel={title}
          value={switchValue}
          onValueChange={onSwitch}
          disabled={switchDisabled}
          trackColor={{ false: SWITCH_OFF_TRACK, true: accentSwitchTrack(colors.accent) }}
          thumbColor={switchValue ? SWITCH_ON_THUMB : SWITCH_OFF_THUMB}
          ios_backgroundColor={SWITCH_OFF_TRACK}
        />
      ) : loading ? (
        <ActivityIndicator color={colors.accent} />
      ) : onPress ? (
        <View style={expanded ? styles.open : undefined}>
          <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} tintColor={colors.textMuted} size={16} />
        </View>
      ) : null}
    </>
  );

  return (
    <View style={[styles.wrap, { borderTopColor: colors.borderSubtle }]}>
      {onPress && !isSwitch ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={value ? `${title}, ${value}` : title}
          accessibilityState={{ busy: loading, expanded }}
          disabled={loading}
          onPress={() => {
            haptics.tap();
            onPress();
          }}
          android_ripple={{ color: colors.backgroundSelected }}
          style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
          {content}
        </Pressable>
      ) : (
        <View style={styles.row}>{content}</View>
      )}
      {expanded ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

interface SettingGroupProps {
  /** Small tracked heading above the group. */
  title?: string;
  /** Position on the page, shown as a two-digit numeral in the accent before the heading. */
  index?: number;
  /** A line of explanation below the group. */
  footer?: string;
  children: ReactNode;
}

/** A rounded surface that holds related rows under one small heading, with hairlines between them. */
export function SettingGroup({ title, index, footer, children }: SettingGroupProps) {
  const colors = useTheme();

  return (
    <View style={styles.group}>
      {title ? (
        <View style={[styles.groupHead, { borderTopColor: colors.text }]}>
          {index !== undefined ? (
            <Text style={[styles.groupIndex, { color: colors.accent }]}>{String(index).padStart(2, '0')}</Text>
          ) : null}
          <Text style={[styles.groupTitle, { color: colors.textSecondary }]} accessibilityRole="header">
            {title}
          </Text>
        </View>
      ) : null}
      <View style={[styles.surface, { backgroundColor: colors.backgroundElement }]}>
        {/* The first row's top hairline is pulled out of sight by the clipped surface. */}
        <View style={styles.rows}>{children}</View>
      </View>
      {footer ? <Text style={[styles.footer, { color: colors.textMuted }]}>{footer}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  groupHead: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingHorizontal: 6, borderTopWidth: 2, paddingTop: 8 },
  groupIndex: { fontSize: 12, fontWeight: '700', letterSpacing: 1, fontVariant: ['tabular-nums'] },
  groupTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
  surface: { borderRadius: 8, overflow: 'hidden' },
  rows: { marginTop: -StyleSheet.hairlineWidth },
  footer: { fontSize: 12, lineHeight: 17, paddingHorizontal: 6 },
  wrap: { borderTopWidth: StyleSheet.hairlineWidth, marginLeft: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 12, paddingHorizontal: 16 },
  chip: { width: CHIP, height: CHIP, borderRadius: CHIP / 2, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: '500' },
  subtitle: { fontSize: 13, lineHeight: 18 },
  value: { flexShrink: 1, fontSize: 14, maxWidth: '40%' },
  open: { transform: [{ rotate: '90deg' }] },
  body: { paddingHorizontal: 16, paddingBottom: 16, paddingLeft: 16 + SETTING_ROW_INDENT, gap: 10 },
});
