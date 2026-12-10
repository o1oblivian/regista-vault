import { LegalDocument } from '@/features/legal/LegalDocument';
import { PRIVACY_FOOTER, PRIVACY_LEDE, PRIVACY_SECTIONS } from '@/features/legal/privacyCopy';

/** The privacy policy, drawn from text inside the app so it opens offline. The public page uses the same sentences. */
export default function PrivacyScreen() {
  return <LegalDocument lede={PRIVACY_LEDE} sections={PRIVACY_SECTIONS} footer={PRIVACY_FOOTER} />;
}
