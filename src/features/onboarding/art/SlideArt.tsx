import { StyleSheet, View } from 'react-native';

import { SlideMark } from '../components/SlideMark';
import type { WelcomeStep } from '../welcomeSteps';
import { PLATE_HEIGHT, PLATE_WIDTH } from './collectionArt';
import { CollectionPlate } from './CollectionPlate';
import { InkPlate } from './InkPlate';
import { RECEIPT_PLATE } from './receiptPlate';
import { RECORD_PLATE } from './recordPlate';

/** Narrower than this and the drawing is too small to read: the small mark stands in. */
const MIN_PLATE_WIDTH = 170;
const MAX_PLATE_WIDTH = 360;

interface SlideArtProps {
  id: WelcomeStep['id'];
  /** The slide is showing, so any drawing on it should play. */
  active: boolean;
  /** The ink. */
  color: string;
  /** The small labels on a plate. */
  labelColor: string;
  /** The most room the picture may take. */
  room: { width: number; height: number };
}

/**
 * The picture above an intro slide. It fits the largest plate it can into the room it is given, so a short phone
 * shows a smaller plate and the text is never pushed off the page. Slides without a plate yet keep their small
 * line mark.
 */
export function SlideArt({ id, active, color, labelColor, room }: SlideArtProps) {
  const plateWidth = Math.min(room.width, room.height * (PLATE_WIDTH / PLATE_HEIGHT), MAX_PLATE_WIDTH);

  if (plateWidth >= MIN_PLATE_WIDTH && (id === 'total' || id === 'scan' || id === 'packs')) {
    return (
      <View style={styles.plate}>
        {id === 'total' ? (
          <CollectionPlate width={plateWidth} active={active} color={color} labelColor={labelColor} />
        ) : (
          <InkPlate plate={id === 'scan' ? RECEIPT_PLATE : RECORD_PLATE} width={plateWidth} active={active} color={color} />
        )}
      </View>
    );
  }
  return (
    <View style={styles.mark}>
      <SlideMark id={id} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  plate: { alignSelf: 'center' },
  mark: { alignSelf: 'flex-start' },
});
