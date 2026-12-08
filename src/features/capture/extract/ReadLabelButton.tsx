import { PrimaryButton } from '@/components/primary-button';
import { acquireImage } from '@/features/media/acquireImage';

interface ReadLabelButtonProps {
  /** Called with the photo of the label. The photo is only read; it is not kept. */
  onPhoto: (uri: string) => void;
  disabled?: boolean;
}

/** "Read it from a photo": photograph a serial or rating label and let the phone read the serial and model off it. */
export function ReadLabelButton({ onPhoto, disabled }: ReadLabelButtonProps) {
  return (
    <PrimaryButton
      label="Read serial from a photo"
      variant="secondary"
      disabled={disabled}
      onPress={async () => {
        const image = await acquireImage('Photograph the serial label', { quality: 0.9 });
        if (image) onPhoto(image.uri);
      }}
    />
  );
}
