import { LegalDocument } from '@/features/legal/LegalDocument';
import { TERMS_SECTIONS } from '@/features/legal/termsCopy';

/** The terms of use, including that a resale figure is an estimate and not a guaranteed price. */
export default function TermsScreen() {
  return <LegalDocument lede="Estimated resale values are not a guaranteed sale price." sections={TERMS_SECTIONS} />;
}
