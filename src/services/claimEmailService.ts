import { Share } from 'react-native';

import { buildClaimEmail, receiptAttachmentUris } from '@/features/assets/logic/claimEmail';
import { optionalModule } from '@/lib/optionalModule';
import { getSupabase } from '@/services/supabase/client';
import type { Asset, VaultDocument } from '@/types/asset';

import { stageForSharing } from './shareFile';

const getMail = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('expo-mail-composer') as typeof import('expo-mail-composer')
);

export type ClaimDraftResult = 'mail' | 'shared' | 'cancelled';

/** The signed-in person's name for the sign-off, or undefined when signed out or the name is not set. */
async function ownerName(): Promise<string | undefined> {
  try {
    const user = (await getSupabase()?.auth.getSession())?.data.session?.user;
    const name = user?.user_metadata?.name ?? user?.user_metadata?.full_name;
    return typeof name === 'string' && name.trim() !== '' ? name : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Opens the phone's mail app with the claim written out and the receipt attached, when one is on the item.
 * Each file is copied to the cache first, where the mail app is allowed to read it; one that cannot be copied
 * is left out rather than stopping the email. With no mail app set up it hands the same text to the share sheet.
 * Nothing is sent until the owner presses send.
 */
export async function draftWarrantyClaimEmail(
  asset: Asset,
  documents: readonly VaultDocument[]
): Promise<ClaimDraftResult> {
  const email = buildClaimEmail(asset, await ownerName());
  const mail = getMail();
  if (!mail || !(await mail.isAvailableAsync())) {
    await Share.share({ title: email.subject, message: email.body });
    return 'shared';
  }

  const attachments: string[] = [];
  for (const [index, uri] of receiptAttachmentUris(asset, documents).entries()) {
    try {
      const extension = /\.([a-z0-9]{2,5})$/i.exec(uri)?.[1] ?? 'jpg';
      attachments.push(await stageForSharing(uri, `${asset.name}-claim-${index + 1}.${extension}`));
    } catch (error) {
      console.warn('Could not attach a file to the claim email', error);
    }
  }

  const result = await mail.composeAsync({ ...email, attachments });
  return result.status === 'cancelled' ? 'cancelled' : 'mail';
}
