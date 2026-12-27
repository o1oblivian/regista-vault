import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Control, Radius, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';
import { isLanguageBundled, type LanguageOption, type LanguagePreference } from '@/lib/i18n/languages';

interface LanguageSelectorProps {
  visible: boolean;
  preference: LanguagePreference;
  options: readonly LanguageOption[];
  onChoose: (preference: LanguagePreference) => void;
  onClose: () => void;
}

/** Slide-up language picker. Only bundled dictionaries can be selected; future LTR languages appear ready to add. */
export function LanguageSelector({ visible, preference, options, onChoose, onClose }: LanguageSelectorProps) {
  const { t } = useTranslation();
  const colors = useTheme();

  const pick = (code: LanguagePreference) => {
    if (!isLanguageBundled(code)) return;
    haptics.select();
    onChoose(code);
    onClose();
  };

  return (
    <BottomSheet visible={visible} title={t('settings.languageModalTitle')} onClose={onClose}>
      <Text style={[styles.note, { color: colors.textSecondary }]}>{t('settings.languageNote')}</Text>
      <View accessibilityRole="radiogroup" style={[styles.list, { borderColor: colors.border }]}>
        {options.map((option) => {
          const selected = option.code === preference;
          const bundled = isLanguageBundled(option.code);
          const label = option.code === 'auto' ? t('settings.languageAuto') : option.label;
          return (
            <Pressable
              key={option.code}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ selected, disabled: !bundled }}
              disabled={!bundled}
              onPress={() => pick(option.code)}
              style={[styles.row, { borderTopColor: colors.border, opacity: bundled ? 1 : 0.45 }]}>
              <View style={[styles.ring, { borderColor: selected ? colors.accent : colors.border }]}>
                {selected ? <View style={[styles.dot, { backgroundColor: colors.accent }]} /> : null}
              </View>
              <Text style={[styles.label, { color: selected ? colors.text : colors.textSecondary }]} numberOfLines={1}>
                {label}
              </Text>
              {!bundled ? (
                <Text style={[styles.badge, { color: colors.textMuted }]} numberOfLines={1}>
                  {t('settings.languageComingSoon')}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 12, lineHeight: 17 },
  list: { borderTopWidth: StyleSheet.hairlineWidth },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: Control.height,
    paddingVertical: Control.gap,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  ring: {
    width: 20,
    height: 20,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 10, height: 10, borderRadius: Radius.pill },
  label: { flex: 1, fontSize: 16 },
  badge: { fontSize: 11, flexShrink: 1, maxWidth: '38%' },
});
