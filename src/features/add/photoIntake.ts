import { router } from 'expo-router';

import { draftFromTypedName } from './draft';

/**
 * Carries on from a photo that has been chosen, cropped and tidied. With a name typed, the product goes through the
 * guided steps (receipt, warranty, reminders) with this photo as its picture, and its category and warranty worked out
 * from the words. With no name, the item form opens with the photo in place and the details still to fill in.
 */
export function openWithPhoto(photoUri: string, typedName: string, how: 'push' | 'replace' = 'push'): void {
  const name = typedName.trim();
  const target =
    name === ''
      ? { pathname: '/asset/new' as const, params: { photo: photoUri } }
      : (() => {
          const { draft, warrantyNote } = draftFromTypedName(name);
          return { pathname: '/add-product' as const, params: { ...draft, photo: photoUri, warrantyNote } };
        })();
  if (how === 'replace') router.replace(target);
  else router.push(target);
}
