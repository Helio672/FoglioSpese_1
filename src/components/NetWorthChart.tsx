import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LineChart } from 'react-native-gifted-charts';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { formatChartDate, toChartData, xAxisLabels } from '@/src/domain/chart';
import { formatEuroFromCents } from '@/src/domain/money';
import type { Period, SeriesPoint } from '@/src/domain/networth';

const HEIGHT = 180;
const Y_AXIS_WIDTH = 64;
const SIDE_SPACE = 24;
const TOOLTIP_WIDTH = 130;
// Margini: padding schermata (16 + 16), bordo e padding della card (1 + 12 per lato).
const HORIZONTAL_CHROME = 32 + 26;

function axisEuro(label: string): string {
  return new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 }).format(Number(label.replace(',', '.')));
}

type Props = { series: SeriesPoint[]; period: Period };

/** Grafico ad area dell'andamento del Net worth, con cursore al tocco (data e valore). */
export function NetWorthChart({ series, period }: Props) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const { width } = useWindowDimensions();
  const data = toChartData(series);

  if (!data) {
    return (
      <View style={[styles.card, styles.empty, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.emptyText, { color: colors.muted }]}>
          Nessun dato da mostrare per questo periodo. Registra un saldo o un movimento per vedere il grafico.
        </Text>
      </View>
    );
  }

  const chartWidth = width - HORIZONTAL_CHROME - Y_AXIS_WIDTH;
  const spacing = (chartWidth - 2 * SIDE_SPACE) / (data.values.length - 1);
  const labels = xAxisLabels(data.dates, period);
  const lineData = data.values.map((value, i) => ({ value, label: labels[i] }));
  const offset = data.offset;

  return (
    <View
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
      accessibilityLabel="Grafico dell'andamento del Net worth. Tocca e trascina per vedere data e valore.">
      <LineChart
        areaChart
        data={lineData}
        width={chartWidth}
        height={HEIGHT}
        adjustToWidth
        initialSpacing={SIDE_SPACE}
        endSpacing={SIDE_SPACE}
        spacing={spacing}
        maxValue={data.max}
        noOfSections={data.sections}
        yAxisOffset={offset}
        yAxisLabelWidth={Y_AXIS_WIDTH}
        formatYLabel={axisEuro}
        xAxisLabelTextStyle={{ color: colors.muted, fontSize: 11, width: 56, textAlign: 'center' }}
        yAxisTextStyle={{ color: colors.muted, fontSize: 11 }}
        yAxisColor="transparent"
        xAxisColor={colors.border}
        rulesColor={colors.border}
        hideDataPoints
        color={colors.accent}
        thickness={2}
        startFillColor={colors.accent}
        endFillColor={colors.card}
        startOpacity={0.35}
        endOpacity={0.02}
        disableScroll
        pointerConfig={{
          pointerStripHeight: HEIGHT,
          pointerStripColor: colors.muted,
          pointerStripWidth: 1,
          pointerColor: colors.accent,
          radius: 5,
          pointerLabelWidth: TOOLTIP_WIDTH,
          pointerLabelHeight: 54,
          autoAdjustPointerLabelPosition: true,
          activatePointersOnLongPress: false,
          pointerLabelComponent: (items: { value: number }[], _secondary: unknown, pointerIndex: number) => {
            const index = Math.min(data.dates.length - 1, Math.max(0, pointerIndex));
            const cents = Math.round((data.values[index] + offset) * 100);
            return (
              <View style={[styles.tooltip, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Text style={[styles.tooltipDate, { color: colors.muted }]}>{formatChartDate(data.dates[index])}</Text>
                <Text style={[styles.tooltipValue, { color: colors.text }]}>{formatEuroFromCents(cents)}</Text>
              </View>
            );
          },
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, paddingVertical: 12, paddingLeft: 12, paddingRight: 12, marginVertical: 4, overflow: 'hidden' },
  empty: { minHeight: 96, justifyContent: 'center' },
  emptyText: { textAlign: 'center', fontSize: 15 },
  tooltip: { width: TOOLTIP_WIDTH, borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 6 },
  tooltipDate: { fontSize: 12 },
  tooltipValue: { fontSize: 15, fontWeight: '700' },
});
