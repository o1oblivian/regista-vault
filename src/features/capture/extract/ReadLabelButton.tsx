import { PrimaryButton } from '@/components/primary-button';
import { captureWithFeedback } from '@/features/media/acquireImage';

interface ReadLabelButtonProps {
  /** Called with the photo of the label. The photo is only read; it is not kept. */
  onPhoto: (uri: string) => void;
  disabled?: boolean;
}

/** Opens the photo library so a serial or rating label can be read. The camera is the scan button, not this one. */
export function ReadLabelButton({ onPhoto, disabled }: ReadLabelButtonProps) {
  return (
    <PrimaryButton
      label="Read serial from a photo"
      variant="secondary"
      disabled={disabled}
      onPress={async () => {
        const image = await captureWithFeedback('library', { quality: 0.9 });
        if (image) onPhoto(image.uri);
      }}
    />
  );
}
