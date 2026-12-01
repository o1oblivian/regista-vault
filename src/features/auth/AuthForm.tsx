import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { RedRule } from '@/components/RedRule';
import { LABEL_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { FormField } from '@/features/assets/form/components/FormField';
import {
  ACCOUNTS_AVAILABLE,
  isAppleSignInAvailable,
  sendPasswordReset,
  signIn,
  signInWithApple,
  signInWithGoogle,
  signUp,
  type AuthResult,
} from '@/services/authService';

import { hasErrors, isValidEmail, validateSignIn, validateSignUp, type CredentialErrors } from './validate';

export type AuthMode = 'sign-in' | 'sign-up';

interface AuthFormProps {
  mode: AuthMode;
  onChangeMode: (mode: AuthMode) => void;
  /** Called after a successful sign in or sign up. */
  onSuccess: () => void;
  /** Leaves the form without an account. */
  onSkip: () => void;
  skipLabel?: string;
}

const COPY: Record<AuthMode, { eyebrow: string; title: string; submit: string; switchPrompt: string; switchAction: string }> = {
  'sign-in': {
    eyebrow: 'Welcome back',
    title: 'Sign in',
    submit: 'Sign in',
    switchPrompt: 'New to Regista?',
    switchAction: 'Create an account',
  },
  'sign-up': {
    eyebrow: 'Get started',
    title: 'Create account',
    submit: 'Create account',
    switchPrompt: 'Already have an account?',
    switchAction: 'Sign in',
  },
};

/** One form for both directions: sign in or sign up, with an always-available way to carry on without. */
export function AuthForm({ mode, onChangeMode, onSuccess, onSkip, skipLabel = 'Continue without an account' }: AuthFormProps) {
  const colors = useTheme();
  const copy = COPY[mode];
  const isSignUp = mode === 'sign-up';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<CredentialErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    void isAppleSignInAvailable().then((available) => active && setAppleAvailable(available));
    return () => {
      active = false;
    };
  }, []);

  const switchMode = () => {
    setErrors({});
    setMessage(null);
    onChangeMode(isSignUp ? 'sign-in' : 'sign-up');
  };

  /** Runs one attempt and reports the outcome; a cancelled sheet says nothing. */
  const attempt = async (run: () => Promise<AuthResult>, onOk?: (result: AuthResult) => boolean) => {
    setMessage(null);
    setIsSubmitting(true);
    try {
      const result = await run();
      if (result.ok) {
        if (!onOk?.(result)) onSuccess();
      } else if (!result.cancelled) {
        setMessage(result.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const submit = async () => {
    const found = isSignUp ? validateSignUp({ name, email, password }) : validateSignIn({ email, password });
    setErrors(found);
    setMessage(null);
    if (hasErrors(found)) return;

    await attempt(
      () => (isSignUp ? signUp(name.trim(), email.trim(), password) : signIn(email.trim(), password)),
      (result) => {
        if (result.ok && result.needsConfirmation) {
          setMessage('Check your email and open the link to confirm your account, then sign in.');
          onChangeMode('sign-in');
          return true;
        }
        return false;
      }
    );
  };

  const forgotPassword = async () => {
    if (!isValidEmail(email)) {
      setErrors({ email: 'Enter your email first, then tap Forgot password.' });
      return;
    }
    setErrors({});
    await attempt(
      () => sendPasswordReset(email.trim()),
      () => {
        setMessage('If that email has an account, a reset link is on its way.');
        return true;
      }
    );
  };

  return (
    <View style={styles.form}>
      <View style={styles.heading}>
        <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>{copy.eyebrow}</Text>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {copy.title}
        </Text>
        <RedRule style={styles.rule} />
      </View>

      {isSignUp ? (
        <FormField
          label="Name"
          value={name}
          onChangeText={setName}
          error={errors.name}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
        />
      ) : null}
      <FormField
        label="Email"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
      />
      <FormField
        label="Password"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={isSignUp ? 'new-password' : 'current-password'}
        textContentType={isSignUp ? 'newPassword' : 'password'}
        placeholder={isSignUp ? 'At least 8 characters' : undefined}
      />

      {!isSignUp && ACCOUNTS_AVAILABLE ? (
        <Pressable accessibilityRole="button" onPress={() => void forgotPassword()} hitSlop={8} style={styles.forgot}>
          <Text style={[styles.link, { color: colors.textSecondary }]}>Forgot password?</Text>
        </Pressable>
      ) : null}

      {message ? (
        <Text style={[styles.message, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}

      <PrimaryButton label={copy.submit} onPress={() => void submit()} loading={isSubmitting} />

      {ACCOUNTS_AVAILABLE ? (
        <View style={styles.social}>
          <Text style={[styles.or, { color: colors.textMuted }]}>or</Text>
          {appleAvailable ? (
            <PrimaryButton
              label="Continue with Apple"
              variant="secondary"
              disabled={isSubmitting}
              onPress={() => void attempt(signInWithApple)}
            />
          ) : null}
          <PrimaryButton
            label="Continue with Google"
            variant="secondary"
            disabled={isSubmitting}
            onPress={() => void attempt(signInWithGoogle)}
          />
        </View>
      ) : null}

      <View style={styles.links}>
        <Pressable accessibilityRole="button" onPress={switchMode} hitSlop={8}>
          <Text style={[styles.link, { color: colors.textSecondary }]}>
            {copy.switchPrompt} <Text style={{ color: colors.text }}>{copy.switchAction}</Text>
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onSkip} hitSlop={8}>
          <Text style={[styles.skip, { color: colors.text }]}>{skipLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.four - 4 },
  heading: { gap: 4 },
  eyebrow: { ...Typography.serif, fontSize: 17 },
  title: { ...Typography.display, fontSize: 28, lineHeight: 36 },
  rule: { marginTop: Spacing.two },
  forgot: { alignSelf: 'flex-end' },
  message: { fontSize: 14, lineHeight: 20 },
  social: { gap: Spacing.three },
  or: { ...Typography.serif, fontSize: 16, textAlign: 'center' },
  links: { gap: Spacing.three, alignItems: 'center', paddingTop: Spacing.two },
  link: { fontSize: 14 },
  skip: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', paddingVertical: 8 },
});
