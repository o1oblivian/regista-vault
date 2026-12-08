import { memo, useEffect } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';

import { useCountUp } from '@/hooks/use-count-up';
import { formatMoney } from '@/lib/money';

const COUNT_MS = 700;

/** The last total this figure settled on, so a new list (tiles, a filter) does not count up from zero again. */
let settledBasis: number | null = null;

/**
 * The cost-basis figure. It eases up from zero the first time it appears, then stays on the settled
 * amount when the list is rebuilt. Reduce Motion shows the final amount immediately. The accessibility
 * label is always the finished figure.
 */
export const CostBasisTotal = memo(function CostBasisTotal({
  value,
  currency,
  valueStyle,
  codeStyle,
}: {
  value: number;
  currency: string;
  valueStyle: StyleProp<TextStyle>;
  codeStyle: StyleProp<TextStyle>;
}) {
  const shown = useCountUp(value, COUNT_MS, settledBasis ?? 0);

  useEffect(() => {
    settledBasis = value;
  }, [value]);

  return (
    <Text
      accessibilityLabel={formatMoney(value, currency)}
      style={valueStyle}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.6}>
      {formatMoney(Math.round(shown), currency)}
      <Text style={codeStyle}>{` ${currency}`}</Text>
    </Text>
  );
});
