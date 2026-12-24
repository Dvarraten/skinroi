// The Analytics profit curve: profit and number of sales per day for the
// chosen period, with a row for every day (also the ones without a sale), so
// the time axis is even.
import { useMemo } from 'react';
import { PERIOD_DAYS } from '../components/chartParts';
import { dailyProfit } from '../utils/portfolioStats';

export const useChartData = (items, chartPeriod) => {
  const profitChartData = useMemo(
    () => dailyProfit(items, PERIOD_DAYS[chartPeriod] ?? null),
    [items, chartPeriod],
  );
  return { profitChartData };
};
