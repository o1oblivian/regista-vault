import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { RedRule } from '@/components/RedRule';
import { ThemedView } from '@/components/ThemedView';
import { Spacing, Typography, useTheme } from '@/core/theme';
import { FormField } from '@/features/assets/form/components/FormField';
import { MIN_PASSWORD_LENGTH } from '@/features/auth/validate';
import { updatePassword } from '@/services/auth/authService';

/** The last step of a password reset: opened from the emailed link once it has signed the person in. */
export default function NewPasswordScreen() {
  const colors = useTheme();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setError(undefined);
    setIsSaving(true);
    try {
      const result = await updatePassword(password);
      if (result.ok) router.replace('/');
      else setError(result.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ThemedView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.heading}>
            <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>Password reset</Text>
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
              Choose a new password
            </Text>
            <RedRule style={styles.rule} />
          </View>
          <FormField
            label="New password"
            value={password}
            onChangeText={setPassword}
            error={error}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
          />
          <PrimaryButton label="Save password" onPress={() => void save()} loading={isSaving} />
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.four, paddingBottom: Spacing.six, gap: Spacing.four },
  heading: { gap: 4 },
  eyebrow: { ...Typography.serif, fontSize: 17 },
  title: { ...Typography.display, fontSize: 28, lineHeight: 36 },
  rule: { marginTop: Spacing.two },
});
