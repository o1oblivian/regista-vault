import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { RedRule } from '@/components/RedRule';
import { LABEL_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { useWelcomeSeen } from '@/db/hooks';
import { setAccountType, setWelcomeSeen } from '@/db/repositories/preferences';
import { DEFAULT_ACCOUNT_TYPE, type AccountType } from '@/features/account/accountType';
import { AccountTypeSelector } from '@/features/account/AccountTypeSelector';
import { isSupabaseConfigured } from '@/config/env';
import { useAuth } from '@/features/auth/AuthContext';
import { AuthForm, type AuthMode } from '@/features/auth/AuthForm';
import { haptics } from '@/lib/haptics';
import { VaultCrest } from '@/features/vault/components/VaultCrest';

import { WELCOME_STEPS, type WelcomeStep } from './welcomeSteps';

type Stage = 'intro' | 'mode' | 'entry' | AuthMode;

/**
 * The first thing the app shows. On the very first launch, swipeable pages say what the app does, then
 * one screen offers the ways in: create an account, sign in, or carry on without one.
 *
 * After that, whenever nobody is signed in (a fresh start, or after signing out) the app opens on that same
 * screen, so signing in or creating an account is always the first page. "Continue without an account" gets
 * past it for the rest of the session. It renders nothing until the saved flag and the saved session have both
 * been read, so returning users never see it flash.
 */
export function WelcomeOverlay() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { width } = useWindowDimensions();
  const { data: hasSeen } = useWelcomeSeen();
  const listRef = useRef<FlatList<WelcomeStep>>(null);
  const [stage, setStage] = useState<Stage>('intro');
  const [page, setPage] = useState(0);
  const [accountType, setAccountTypeChoice] = useState<AccountType>(DEFAULT_ACCOUNT_TYPE);
  const { status } = useAuth();
  const [skipped, setSkipped] = useState(false);
  const [previousStatus, setPreviousStatus] = useState(status);

  // Signing in clears an earlier "not now", so signing out later brings the sign-in screen back.
  if (status !== previousStatus) {
    setPreviousStatus(status);
    if (status === 'signedIn') setSkipped(false);
  }

  const needsAccount = hasSeen === true && isSupabaseConfigured && status === 'signedOut' && !skipped;
  const visible = hasSeen === false || needsAccount;
  // Returning users skip the introduction and the mode question and land on the sign-in options.
  const shownStage: Stage = hasSeen === true && (stage === 'intro' || stage === 'mode') ? 'entry' : stage;

  const isLastPage = page === WELCOME_STEPS.length - 1;

  const finish = async () => {
    try {
      await setWelcomeSeen(db);
    } catch {
      // Not being able to save only means the welcome shows once more; never block the app on it.
    }
    setSkipped(true);
    setStage('intro');
    setPage(0);
  };

  const chooseMode = async () => {
    haptics.tap();
    try {
      await setAccountType(db, accountType);
    } catch {
      // Not saved only means it can be set again in Settings; never block sign-up on it.
    }
    setStage('entry');
  };

  const next = () => {
    haptics.tap();
    if (isLastPage) {
      setStage('mode');
      return;
    }
    listRef.current?.scrollToIndex({ index: page + 1, animated: true });
  };

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setPage(Math.round(event.nativeEvent.contentOffset.x / width));
  };

  return (
    <Modal visible={visible} animationType="fade" presentationStyle="fullScreen" statusBarTranslucent>
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <SafeAreaView style={styles.screen}>
          {shownStage === 'intro' ? (
            <>
              <View style={styles.top}>
                <Text style={[styles.brand, { color: colors.textSecondary }]}>REGISTA</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Skip the introduction"
                  hitSlop={12}
                  onPress={() => setStage('mode')}>
                  <Text style={[styles.topAction, { color: colors.text }]}>Skip</Text>
                </Pressable>
              </View>

              <FlatList
                ref={listRef}
                data={WELCOME_STEPS as WelcomeStep[]}
                keyExtractor={(step) => step.id}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={onScrollEnd}
                getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
                renderItem={({ item, index }) => (
                  <View style={[styles.page, { width }]}>
                    <SlideMark id={item.id} color={colors.text} />
                    <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>
                      {`${index + 1} of ${WELCOME_STEPS.length}`}
                    </Text>
                    <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
                    <RedRule />
                    <Text style={[styles.body, { color: colors.textSecondary }]}>{item.body}</Text>
                  </View>
                )}
              />

              <View style={styles.bottom}>
                <View style={styles.dots} accessible accessibilityLabel={`Page ${page + 1} of ${WELCOME_STEPS.length}`}>
                  {WELCOME_STEPS.map((step, index) => (
                    <View
                      key={step.id}
                      style={[styles.dot, { backgroundColor: index === page ? colors.text : colors.border }]}
                    />
                  ))}
                </View>
                <PrimaryButton label="Continue" onPress={next} />
              </View>
            </>
          ) : shownStage === 'mode' ? (
            <View style={styles.entry}>
              <View style={styles.modeHero}>
                <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>Account mode</Text>
                <Text style={[styles.title, { color: colors.text }]}>What will you keep on record?</Text>
                <RedRule />
                <AccountTypeSelector value={accountType} onChange={setAccountTypeChoice} />
                <Text style={[styles.modeNote, { color: colors.textMuted }]}>
                  Personal offers household places. Business offers workplace places. Both offers each list. This does not decide what you can claim as GST or sales tax. You can change this any time in Settings.
                </Text>
              </View>
              <PrimaryButton label="Continue" onPress={() => void chooseMode()} />
            </View>
          ) : shownStage === 'entry' ? (
            <View style={styles.entry}>
              <View style={styles.entryHero}>
                <VaultCrest width={150} />
                <Text style={[styles.tagline, { color: colors.textSecondary }]}>Your gear, on record.</Text>
              </View>
              <View style={styles.entryActions}>
                <PrimaryButton label="Create account" onPress={() => setStage('sign-up')} />
                <PrimaryButton
                  label="Sign in"
                  variant="secondary"
                  onPress={() => setStage('sign-in')}
                  style={{ borderColor: colors.border }}
                />
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void finish()}>
                  <Text style={[styles.skip, { color: colors.text }]}>Continue without an account</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
              <View style={styles.top}>
                <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setStage('entry')}>
                  <Text style={[styles.topAction, { color: colors.text }]}>Back</Text>
                </Pressable>
              </View>
              <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
                <AuthForm
                  mode={shownStage}
                  onChangeMode={setStage}
                  onSuccess={() => void finish()}
                  onSkip={() => void finish()}
                />
              </ScrollView>
            </KeyboardAvoidingView>
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

/** A line drawing for one slide. Drawn here so it shows on Android, where the system symbol font does not. */
function SlideMark({ id, color }: { id: WelcomeStep['id']; color: string }) {
  const common = { fill: 'none' as const, stroke: color, strokeWidth: 1.4 };
  return (
    <Svg width={56} height={56} viewBox="0 0 56 56">
      {id === 'collection' ? (
        <>
          <Rect x={10} y={12} width={36} height={6} {...common} />
          <Rect x={10} y={25} width={28} height={6} {...common} />
          <Rect x={10} y={38} width={22} height={6} {...common} />
        </>
      ) : null}
      {id === 'proof' ? (
        <>
          <Path d="M16 8 H34 L44 18 V48 H16 Z" {...common} />
          <Path d="M34 8 V18 H44" {...common} />
          <Path d="M22 34 L27 39 L36 28" {...common} />
        </>
      ) : null}
      {id === 'service' ? (
        <>
          <Rect x={10} y={14} width={36} height={32} {...common} />
          <Path d="M10 24 H46" {...common} />
          <Path d="M20 10 V18 M36 10 V18" {...common} />
          <Circle cx={22} cy={34} r={1.6} fill={color} stroke="none" />
          <Circle cx={34} cy={34} r={1.6} fill={color} stroke="none" />
        </>
      ) : null}
      {id === 'vault' ? <Path d="M28 6 L46 12 V30 C46 42 38 50 28 54 C18 50 10 42 10 30 V12 Z" {...common} /> : null}
      {id === 'filing' ? (
        <>
          <Path d="M12 14 V46 M28 14 V46 M44 14 V46" {...common} />
          <Path d="M12 22 H22 M28 30 H38 M44 38 H50" {...common} />
        </>
      ) : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    minHeight: 44,
  },
  brand: { ...Typography.micro, letterSpacing: 2.4 },
  topAction: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  page: { flex: 1, justifyContent: 'center', paddingHorizontal: Spacing.five, gap: Spacing.three },
  eyebrow: { ...Typography.serif, fontSize: 17 },
  title: { ...Typography.display, fontSize: 32, lineHeight: 40 },
  body: { fontSize: 16, lineHeight: 25 },
  bottom: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.three, gap: Spacing.four },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 22, height: 2 },
  entry: { flex: 1, justifyContent: 'space-between', paddingHorizontal: Spacing.four, paddingBottom: Spacing.three },
  modeHero: { flex: 1, justifyContent: 'center', gap: Spacing.three },
  modeNote: { fontSize: 13, lineHeight: 19 },
  entryHero: { flex: 1, justifyContent: 'center', gap: Spacing.three },
  tagline: { ...Typography.serif, fontSize: 20 },
  entryActions: { gap: Spacing.three, alignItems: 'stretch' },
  skip: {
    fontFamily: LABEL_FONT,
    fontSize: 11,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    textAlign: 'center',
    paddingVertical: 10,
  },
  formContent: { padding: Spacing.four, paddingBottom: Spacing.six },
});
