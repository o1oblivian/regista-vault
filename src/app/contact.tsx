import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ThemedView } from '@/components/ThemedView';
import { Spacing, useTheme } from '@/core/theme';
import { FormField } from '@/features/assets/form/components/FormField';
import { useAuth } from '@/features/auth/AuthContext';
import { validateSupportForm, type SupportFormErrors } from '@/features/settings/supportContact';
import { errorMessage } from '@/lib/errorMessage';
import { sendSupportMessage } from '@/services/contactSupport';

/** Write to support from inside the app. The message goes to the server, so no email address is shown or shipped. */
export default function ContactSupportScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState(user?.email ?? '');
  const [errors, setErrors] = useState<SupportFormErrors>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const found = validateSupportForm(message, email);
    setErrors(found);
    setFailure('');
    if (found.message || found.email) return;
    setBusy(true);
    try {
      const reference = await sendSupportMessage({ message, replyEmail: email, userId: user?.id });
      Alert.alert(
        'Message sent',
        `Thank you. We will reply to ${email.trim()}.${reference ? `\n\nYour reference is ${reference}.` : ''}`
      );
      router.back();
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ThemedView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: Spacing.five + insets.bottom }]}
          keyboardShouldPersistTaps="handled">
          <Text style={[styles.lede, { color: colors.textSecondary }]}>
            Tell us what happened or what you need. We attach your app version and phone model so you do not have to.
          </Text>
          <FormField
            label="Message"
            value={message}
            onChangeText={setMessage}
            error={errors.message}
            multiline
            maxLength={4000}
            placeholder="What can we help with?"
          />
          <FormField
            label="Reply to"
            value={email}
            onChangeText={setEmail}
            error={errors.email}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            placeholder="you@example.com"
          />
          {failure ? <Text style={[styles.note, { color: colors.danger }]}>{failure}</Text> : null}
          <PrimaryButton label="Send message" onPress={() => void send()} loading={busy} />
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.five },
  lede: { fontSize: 15, lineHeight: 21 },
  note: { fontSize: 14, lineHeight: 20 },
});
