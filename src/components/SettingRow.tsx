import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { accentSwitchTrack, Control, LABEL_FONT, useTheme } from '@/core/theme';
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
  /** Draws the whole row faded and ignores the switch and the tap. */
  muted?: boolean;
  destructive?: boolean;
  /** When defined the chevron turns to show the row opening, and `children` render under it. */
  expanded?: boolean;
  children?: ReactNode;
}

const CHIP = 18;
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
  muted = false,
  destructive = false,
  expanded,
  children,
}: SettingRowProps) {
  const colors = useTheme();
  const ripple = useRipple();
  const isSwitch = switchValue !== undefined;
  const tint = destructive ? colors.danger : colors.accent;

  const content = (
    <>
      {icon ? <SymbolView name={icon} tintColor={tint} size={CHIP} /> : null}
      <View style={styles.text}>
        <Text style={[styles.title, { color: destructive ? colors.danger : colors.text }]} numberOfLines={3}>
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
        <Text style={[styles.value, { color: colors.textMuted }]} numberOfLines={2}>
          {value}
        </Text>
      ) : null}
      {isSwitch ? (
        <Switch
          accessibilityLabel={title}
          value={switchValue}
          onValueChange={onSwitch}
          disabled={switchDisabled || muted}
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
    <View style={[styles.wrap, { borderTopColor: colors.borderSubtle }, muted ? styles.muted : null]}>
      {onPress && !isSwitch ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={value ? `${title}, ${value}` : title}
          accessibilityState={{ busy: loading, disabled: muted, expanded }}
          disabled={loading || muted}
          onPress={() => {
            haptics.tap();
            onPress();
          }}
          android_ripple={ripple}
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
  /** Accepted from existing sections. The heading no longer prints a numeral. */
  index?: number;
  /** A line of explanation below the group. */
  footer?: string;
  children: ReactNode;
}

/** Hairline rows under one small heading. The numeral is accepted and not shown. */
export function SettingGroup({ title, footer, children }: SettingGroupProps) {
  const colors = useTheme();

  return (
    <View style={styles.group}>
      {title ? (
        <Text style={[styles.groupTitle, { color: colors.textMuted }]} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <View>{children}</View>
      {footer ? <Text style={[styles.footer, { color: colors.textMuted }]}>{footer}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: Control.gap },
  groupTitle: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase' },
  footer: { fontSize: 12, lineHeight: 17 },
  wrap: { borderTopWidth: StyleSheet.hairlineWidth, marginLeft: 0 },
  muted: { opacity: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Control.pad, minHeight: Control.height, paddingVertical: Control.gap },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 16, fontWeight: '500' },
  subtitle: { fontSize: 13, lineHeight: 18 },
  value: { flexShrink: 1, fontSize: 14, maxWidth: '45%', textAlign: 'right' },
  open: { transform: [{ rotate: '90deg' }] },
  body: { paddingHorizontal: Control.pad, paddingBottom: Control.pad, paddingLeft: Control.pad + SETTING_ROW_INDENT, gap: Control.gap },
});
