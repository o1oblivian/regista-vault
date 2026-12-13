import { View } from 'react-native';

import { ScanSweep } from '@/components/ScanSweep';
import { ViewfinderCorners } from '@/components/ViewfinderCorners';

import { ON_CAMERA, RED, styles } from './scannerStyles';

/** A thin glowing line, as a share of the frame height. */
const SCAN_BEAM = 0.07;

/** Small white crosses on the middle of each side of the scan window. */
function EdgeMarks() {
  return (
    <>
      {(['markTop', 'markRight', 'markBottom', 'markLeft'] as const).map((edge) => (
        <View key={edge} pointerEvents="none" style={[styles.mark, styles[edge]]}>
          <View style={styles.markAcross} />
          <View style={styles.markDown} />
        </View>
      ))}
    </>
  );
}

/** The square the camera is aimed through, with the dimmed camera on either side of it. */
export function ScanWindow({ frame, sweeping }: { frame: number; sweeping: boolean }) {
  return (
    <View pointerEvents="none" style={[styles.frameRow, { height: frame }]}>
      <View style={styles.maskSide} />
      <View style={[styles.window, { width: frame, height: frame }]}>
        <View style={styles.windowClip}>
          <ScanSweep active={sweeping} color={RED} bandFraction={SCAN_BEAM} />
        </View>
        <ViewfinderCorners color={RED} arm={22} thickness={2} />
        <ViewfinderCorners color={ON_CAMERA} inset={7} arm={13} thickness={1} />
        <EdgeMarks />
      </View>
      <View style={styles.maskSide} />
    </View>
  );
}
