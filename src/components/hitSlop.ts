import type { Insets } from 'react-native';

/**
 * Touch slop for an inline text link or small label button. A 12-13px line of text is about 16px tall, so
 * 14px above and below lifts the touch area to the 44px that iOS and Android both ask for.
 */
export const LINK_HIT_SLOP: Insets = { top: 14, bottom: 14, left: 10, right: 10 };
