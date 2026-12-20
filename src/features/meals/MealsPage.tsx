import { useMemo, useState } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import {
  CalendarCheck2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  PieChart,
  Plus,
  Receipt,
  Store,
  TrendingUp,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import type { MealSlot } from '@/domain/models';
import { MEAL_SLOTS, monthRange } from '@/domain/stats';
import { MEAL_SLOT_LABEL } from '@/domain/categories';
import { formatCents } from '@/domain/money';
import { EChart } from '@/components/EChart';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useLedgerStore } from '@/store/useLedgerStore';
import { useCategoryBreakdown, useMealStats } from '@/store/selectors';
import { useUIStore } from '@/store/useUIStore';
import { monthLabel } from '@/lib/datetime';
import { cn } from '@/lib/utils';

const SLOT_COLOR: Record<MealSlot, string> = {
  breakfast: '#38bdf8',
  lunch: '#2dd4bf',
  dinner: '#818cf8',
  supper: '#c084fc',
  snack: '#f472b6',
};

const AXIS_TEXT = '#8796ad';
const GRID_LINE = '#1d2b40';
const MAIN_LINE = '#38bdf8';
const TOOLTIP_BG = '#0c1524';
const CARD_BG = '#101b2d';

function toMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(month: string, delta: number): string {
  const [year, mon] = month.split('-').map(Number);
  const next = new Date(year, mon - 1 + delta, 1);
  return toMonthKey(next);
}

function MetricCard({
  label,
  value,
  unit,
  icon: Icon,
  className,
}: {
  label: string;
  value: string;
  unit?: string;
  icon: typeof Receipt;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardContent className="flex h-full flex-col justify-between gap-2 py-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted">{label}</span>
          <Icon className="h-3.5 w-3.5 text-muted/70" strokeWidth={1.8} />
        </div>
        <div className="flex items-baseline gap-1">
          <span className="tabular text-xl font-semibold tracking-tight">{value}</span>
          {unit && <span className="text-[11px] text-muted">{unit}</span>}
        </div>
      </CardContent>
    </Card>
  );
}

export function MealsPage() {
  const [month, setMonth] = useState(() => toMonthKey(new Date()));
  const categories = useLedgerStore((s) => s.categories);
  const openQuickEntry = useUIStore((s) => s.openQuickEntry);

  const currentMonth = toMonthKey(new Date());
  const [year, monthNumber] = month.split('-').map(Number);
  const range = useMemo(() => monthRange(year, monthNumber), [year, monthNumber]);

  const meal = useMealStats(range.from, range.to);
  const breakdown = useCategoryBreakdown(range.from, range.to);
  const isBlank = meal.txCount === 0;
  const dayCount = Number(range.to.slice(8, 10));

  const dailyPoints = useMemo(() => {
    const amountByDate = new Map(meal.daily.map((item) => [item.date, item.amountCents]));
    return Array.from({ length: dayCount }, (_, index) => {
      const day = index + 1;
      const date = `${month}-${String(day).padStart(2, '0')}`;
      return { day, yuan: (amountByDate.get(date) ?? 0) / 100 };
    });
  }, [meal.daily, month, dayCount]);

  const expenseTotalCents = useMemo(
    () => breakdown.reduce((sum, item) => sum + item.amountCents, 0),
    [breakdown],
  );

  const pieData = useMemo(() => {
    const top = breakdown.slice(0, 6).map((item) => ({
      name: item.name,
      value: item.amountCents / 100,
      itemStyle: { color: item.color },
    }));
    const rest = breakdown.slice(6);
    if (rest.length > 0) {
      const otherCents = rest.reduce((sum, item) => sum + item.amountCents, 0);
      top.push({ name: '其他', value: otherCents / 100, itemStyle: { color: '#475569' } });
    }
    return top;
  }, [breakdown]);

  const trendOption = useMemo<EChartsCoreOption>(
    () => ({
      backgroundColor: 'transparent',
      animationDuration: 500,
      grid: { left: 4, right: 12, top: 18, bottom: 2, containLabel: true },
      tooltip: {
        trigger: 'axis',
        backgroundColor: TOOLTIP_BG,
        borderColor: GRID_LINE,
        borderWidth: 1,
        padding: [8, 10],
        textStyle: { color: '#e7eef9', fontSize: 12 },
        axisPointer: { type: 'line', lineStyle: { color: '#2a3b52', type: 'dashed' } },
        formatter: (params: unknown) => {
          const list = Array.isArray(params)
            ? (params as Array<{ axisValue?: string; value?: number }>)
            : [];
          const point = list[0];
          if (!point) return '';
          return `${monthNumber} 月 ${point.axisValue ?? ''} 日<br/>餐费 ¥${Number(point.value ?? 0).toFixed(2)}`;
        },
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: dailyPoints.map((point) => point.day),
        axisLine: { lineStyle: { color: GRID_LINE } },
        axisTick: { show: false },
        axisLabel: {
          color: AXIS_TEXT,
          fontSize: 10,
          interval: dayCount > 20 ? 4 : 0,
          formatter: (value: string) => `${value}`,
        },
      },
      yAxis: {
        type: 'value',
        min: 0,
        splitNumber: 3,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: AXIS_TEXT,
          fontSize: 10,
          formatter: (value: number) => `¥${value}`,
        },
        splitLine: { lineStyle: { color: GRID_LINE, type: 'dashed' } },
      },
      series: [
        {
          type: 'line',
          name: '餐费',
          data: dailyPoints.map((point) => point.yuan),
          smooth: 0.35,
          showSymbol: false,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { width: 2, color: MAIN_LINE },
          itemStyle: { color: MAIN_LINE, borderColor: '#04121f', borderWidth: 2 },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(56,189,248,0.34)' },
                { offset: 1, color: 'rgba(56,189,248,0.02)' },
              ],
            },
          },
          emphasis: { focus: 'series' },
        },
      ],
    }),
    [dailyPoints, dayCount, monthNumber],
  );

  const pieOption = useMemo<EChartsCoreOption>(
    () => ({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        backgroundColor: TOOLTIP_BG,
        borderColor: GRID_LINE,
        borderWidth: 1,
        padding: [8, 10],
        textStyle: { color: '#e7eef9', fontSize: 12 },
        formatter: (params: unknown) => {
          const item = params as { name?: string; value?: number; percent?: number };
          return `${item.name ?? ''}<br/>¥${Number(item.value ?? 0).toFixed(2)} · ${Number(
            item.percent ?? 0,
          ).toFixed(1)}%`;
        },
      },
      graphic: [
        {
          type: 'text',
          left: 'center',
          top: 'middle',
          z: 10,
          silent: true,
          style: {
            text: `总支出\n¥${formatCents(expenseTotalCents)}`,
            textAlign: 'center',
            fill: '#e7eef9',
            fontSize: 11,
            fontWeight: 500,
            lineHeight: 19,
          },
        },
      ],
      series: [
        {
          type: 'pie',
          radius: ['44%', '66%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: true,
          itemStyle: { borderColor: CARD_BG, borderWidth: 2, borderRadius: 4 },
          label: {
            color: AXIS_TEXT,
            fontSize: 10,
            formatter: (params: unknown) => {
              const item = params as { name?: string; percent?: number };
              return `${item.name ?? ''} ${Number(item.percent ?? 0).toFixed(0)}%`;
            },
          },
          labelLine: { length: 5, length2: 7, lineStyle: { color: '#2a3b52' } },
          labelLayout: { hideOverlap: true },
          emphasis: { scale: true, scaleSize: 4 },
          data: pieData,
        },
      ],
    }),
    [pieData, expenseTotalCents],
  );

  return (
    <div className="flex flex-col gap-4">
      <header className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="shrink-0 text-lg font-semibold tracking-tight lg:text-xl">餐费统计</h1>
          <div className="flex items-center gap-2">
            {month !== currentMonth && (
              <button
                type="button"
                onClick={() => setMonth(currentMonth)}
                className="text-xs text-muted transition hover:text-primary"
              >
                回到本月
              </button>
            )}
            <div className="flex items-center gap-0.5 rounded-xl border border-border bg-surface p-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="上个月"
                onClick={() => setMonth((value) => shiftMonth(value, -1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="tabular min-w-[88px] text-center text-sm font-medium">
                {monthLabel(month)}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="下个月"
                disabled={month >= currentMonth}
                onClick={() => setMonth((value) => shiftMonth(value, 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
        <p className="text-xs text-muted">按餐段、日期与商户拆解本月餐饮开销</p>
      </header>

      {isBlank ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-4 px-6 py-14 text-center">
            <div className="relative flex h-20 w-20 items-center justify-center rounded-[26px] border border-border bg-surface">
              <span
                aria-hidden
                className="absolute inset-0 rounded-[26px] bg-[radial-gradient(circle_at_50%_20%,rgba(56,189,248,0.18),transparent_70%)]"
              />
              <span
                aria-hidden
                className="absolute -left-2 top-3 h-1.5 w-1.5 rounded-full bg-primary/50"
              />
              <span
                aria-hidden
                className="absolute -right-1 bottom-5 h-1 w-1 rounded-full bg-primary/30"
              />
              <UtensilsCrossed className="relative h-8 w-8 text-primary/80" strokeWidth={1.5} />
            </div>
            <div>
              <p className="text-sm font-medium">{monthLabel(month)}还没有餐费记录</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                记下第一笔三餐开销，这里会自动生成餐段分布、每日趋势与常去商户
              </p>
            </div>
            <Button onClick={() => openQuickEntry()} className="mt-1">
              <Plus className="h-4 w-4" />
              去记一笔
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Card className="col-span-2 overflow-hidden border-primary/25 bg-[radial-gradient(120%_120%_at_0%_0%,rgba(56,189,248,0.16),transparent_58%)] sm:col-span-1">
              <CardContent className="flex h-full flex-col justify-between gap-3 py-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted">本月餐费总额</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/12 text-primary">
                    <UtensilsCrossed className="h-3.5 w-3.5" strokeWidth={1.8} />
                  </span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-base font-light text-primary">¥</span>
                  <span className="tabular text-2xl font-semibold tracking-tight">
                    {formatCents(meal.totalCents)}
                  </span>
                </div>
              </CardContent>
            </Card>

            <MetricCard label="餐费笔数" value={String(meal.txCount)} unit="笔" icon={Receipt} />
            <MetricCard
              label="日均餐费"
              value={`¥${formatCents(meal.avgPerDayCents)}`}
              icon={CalendarDays}
            />
            <MetricCard
              label="单均餐费"
              value={`¥${formatCents(meal.avgPerMealCents)}`}
              icon={Utensils}
            />
            <MetricCard
              label="活跃天数"
              value={String(meal.activeDays)}
              unit={`/ ${dayCount} 天`}
              icon={CalendarCheck2}
            />
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  <UtensilsCrossed className="h-3.5 w-3.5 text-primary" strokeWidth={1.8} />
                  餐段分布
                </CardTitle>
                <span className="text-[11px] text-muted">按消费金额占比</span>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                {MEAL_SLOTS.map((slot) => {
                  const stat =
                    meal.bySlot.find((item) => item.slot === slot) ?? {
                      slot,
                      amountCents: 0,
                      txCount: 0,
                    };
                  const ratio = meal.totalCents > 0 ? stat.amountCents / meal.totalCents : 0;
                  const category = categories.find((item) => item.mealSlot === slot);
                  return (
                    <div key={slot} className={cn('space-y-1.5', ratio === 0 && 'opacity-45')}>
                      <div className="flex items-center gap-2.5">
                        <CategoryIcon category={category} size="sm" />
                        <span className="text-[13px]">{MEAL_SLOT_LABEL[slot]}</span>
                        <span className="ml-auto text-[11px] text-muted">{stat.txCount} 笔</span>
                        <span className="tabular w-14 text-right text-[13px] font-medium">
                          ¥{formatCents(stat.amountCents)}
                        </span>
                      </div>
                      <div className="ml-[42px] flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${Math.min(ratio * 100, 100)}%`,
                              backgroundColor: SLOT_COLOR[slot],
                            }}
                          />
                        </div>
                        <span className="tabular w-9 text-right text-[10px] text-muted">
                          {(ratio * 100).toFixed(0)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5 text-primary" strokeWidth={1.8} />
                  每日餐费趋势
                </CardTitle>
                <span className="text-[11px] text-muted">单位：元</span>
              </CardHeader>
              <CardContent className="pt-2">
                <EChart option={trendOption} height={240} />
              </CardContent>
            </Card>

            {pieData.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-1.5">
                    <PieChart className="h-3.5 w-3.5 text-primary" strokeWidth={1.8} />
                    支出分类占比
                  </CardTitle>
                  <span className="text-[11px] text-muted">本月全部支出</span>
                </CardHeader>
                <CardContent className="pt-2">
                  <EChart option={pieOption} height={240} />
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  <Store className="h-3.5 w-3.5 text-primary" strokeWidth={1.8} />
                  常去商户 TOP
                </CardTitle>
                <Badge tone="primary">TOP 5</Badge>
              </CardHeader>
              <CardContent className="pt-3">
                {meal.topCounterparties.length === 0 ? (
                  <p className="py-10 text-center text-xs text-muted">
                    暂无商户信息，记账时填写「商户」即可自动汇总
                  </p>
                ) : (
                  <div className="divide-y divide-border/70">
                    {meal.topCounterparties.slice(0, 5).map((item, index) => (
                      <div key={item.name} className="flex items-center gap-3 py-2.5">
                        <span
                          className={cn(
                            'tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold',
                            index < 3
                              ? 'bg-primary/12 text-primary'
                              : 'bg-surface text-muted',
                          )}
                        >
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[13px]">{item.name}</span>
                        <span className="shrink-0 text-[11px] text-muted">{item.txCount} 笔</span>
                        <span className="tabular w-[74px] shrink-0 text-right text-[13px] font-medium">
                          ¥{formatCents(item.amountCents)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
