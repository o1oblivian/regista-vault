import { Text, type StyleProp, type TextStyle } from 'react-native';

import { useCountUp } from '@/hooks/use-count-up';
import { formatMoney } from '@/lib/money';

const COUNT_MS = 700;

/**
 * The cost-basis figure. It eases up from zero when the view appears, and shows the final amount
 * immediately when Reduce Motion is on. The accessibility label is always the finished figure.
 */
export function CostBasisTotal({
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
  const shown = useCountUp(value, COUNT_MS);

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
}
