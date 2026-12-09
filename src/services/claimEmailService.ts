import { Share } from 'react-native';

import { buildClaimEmail, claimFiles, type ClaimFile } from '@/features/assets/logic/claimEmail';
import { optionalModule } from '@/lib/optionalModule';
import type { Asset, VaultDocument } from '@/types/asset';

import { shareFile, stageForSharing } from './shareFile';

const getMail = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('expo-mail-composer') as typeof import('expo-mail-composer')
);

export type ClaimDraftResult = 'mail' | 'shared' | 'cancelled';

/** The account name shown on the profile. A blank or missing name is left off the letter. */
function signOff(profileName: string | undefined): string | undefined {
  const name = profileName?.trim() ?? '';
  return name === '' ? undefined : name;
}

function fileName(assetName: string, file: ClaimFile, index: number): string {
  const extension = /\.([a-z0-9]{2,5})$/i.exec(file.uri)?.[1] ?? 'jpg';
  const label = file.kind === 'warranty' ? 'warranty' : 'receipt';
  return `${assetName}-${label}-${index + 1}.${extension}`;
}

function mimeFor(uri: string): string {
  if (/\.pdf$/i.test(uri)) return 'application/pdf';
  if (/\.png$/i.test(uri)) return 'image/png';
  if (/\.webp$/i.test(uri)) return 'image/webp';
  return 'image/jpeg';
}

/**
 * Opens the phone's mail app with the claim written out and the receipt attached, when one is on the item.
 * Each file is copied to the cache first, where the mail app is allowed to read it; one that cannot be copied
 * is left out rather than stopping the email. With no mail app set up it hands the same text to the share sheet.
 * Nothing is sent until the owner presses send.
 */
export async function draftWarrantyClaimEmail(
  asset: Asset,
  documents: readonly VaultDocument[],
  profileName?: string
): Promise<ClaimDraftResult> {
  const staged: ClaimFile[] = [];
  for (const [index, file] of claimFiles(asset, documents).entries()) {
    try {
      staged.push({ kind: file.kind, uri: await stageForSharing(file.uri, fileName(asset.name, file, index)) });
    } catch (error) {
      console.warn('Could not attach a file to the claim email', error);
    }
  }

  const email = buildClaimEmail(asset, signOff(profileName), {
    receiptAttached: staged.some((file) => file.kind === 'receipt'),
    warrantyAttached: staged.some((file) => file.kind === 'warranty'),
  });
  const mail = getMail();
  if (mail && (await mail.isAvailableAsync())) {
    const result = await mail.composeAsync({ ...email, attachments: staged.map((file) => file.uri) });
    return result.status === 'cancelled' ? 'cancelled' : 'mail';
  }

  const first = staged[0];
  if (first) {
    try {
      await shareFile({
        uri: first.uri,
        fileName: fileName(asset.name, first, 0),
        mimeType: mimeFor(first.uri),
        dialogTitle: email.subject,
      });
      return 'shared';
    } catch (error) {
      console.warn('Could not share the claim file', error);
    }
  }

  await Share.share({ title: email.subject, message: email.body });
  return 'shared';
}
