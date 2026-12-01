import { router } from 'expo-router';

import type { VaultDocument } from '@/types/asset';

/** Opens the Studio Lightbox for a document. Nothing is shared until the user chooses to. */
export function openDocument(document: VaultDocument): void {
  router.push({ pathname: '/document/[id]', params: { id: document.id } });
}
