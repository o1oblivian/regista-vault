import { StyleSheet, View } from 'react-native';

const ARM = 28;
const THICK = 3;

interface ViewfinderCornersProps {
  color: string;
  /** Pulls the brackets in from the frame edge. */
  inset?: number;
  /** Length of each arm. */
  arm?: number;
  /** Stroke width. */
  thickness?: number;
}

/**
 * Four L-shaped brackets on the corners of a frame. The parent is the frame and must be `position: 'relative'`
 * (the default for a sized view). The brackets ignore touches.
 */
export function ViewfinderCorners({ color, inset = 0, arm = ARM, thickness = THICK }: ViewfinderCornersProps) {
  const edge = { borderColor: color, width: arm, height: arm };
  return (
    <>
      <View pointerEvents="none" style={[styles.arm, edge, { top: inset, left: inset, borderTopWidth: thickness, borderLeftWidth: thickness }]} />
      <View pointerEvents="none" style={[styles.arm, edge, { top: inset, right: inset, borderTopWidth: thickness, borderRightWidth: thickness }]} />
      <View pointerEvents="none" style={[styles.arm, edge, { bottom: inset, left: inset, borderBottomWidth: thickness, borderLeftWidth: thickness }]} />
      <View pointerEvents="none" style={[styles.arm, edge, { bottom: inset, right: inset, borderBottomWidth: thickness, borderRightWidth: thickness }]} />
    </>
  );
}

const styles = StyleSheet.create({
  arm: { position: 'absolute', width: ARM, height: ARM },
});
