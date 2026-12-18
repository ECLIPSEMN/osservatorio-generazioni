import * as echarts from 'echarts/core';
import { LineChart, BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, DataZoomComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, CanvasRenderer]);

const PAL = ['#1F3A5F', '#6B9080', '#D4644F', '#C98A1B', '#5B7DB1', '#8E6C9E', '#3F8F8B', '#9A9A3A'];
const PAL_DARK = ['#8fb0dd', '#8fc4a8', '#ff9d8a', '#f0c25c', '#7fb2ff', '#c9a3dd', '#6fd0c8', '#d4d46a'];
export interface Spec { type?: 'line' | 'bar'; unit: string; series: { name: string; data: [string, number][] }[]; bar?: boolean }

export function render(el: HTMLElement, spec: Spec) {
  const dark = document.documentElement.dataset.theme === 'dark';
  const ink = dark ? '#c9d4e0' : '#4a5565';
  const chart = echarts.init(el, undefined, { renderer: 'canvas' });
  const years = [...new Set(spec.series.flatMap((s) => s.data.map((d) => d[0])))].sort();
  chart.setOption({
    color: dark ? PAL_DARK : PAL, animationDuration: 600,
    textStyle: { fontFamily: 'Inter Variable, system-ui, sans-serif' },
    grid: { left: 48, right: 16, top: 36, bottom: spec.series.length > 6 ? 70 : 44 },
    tooltip: { trigger: 'axis', valueFormatter: (v: number) => (v == null ? '–' : `${v} ${spec.unit}`) },
    legend: { type: 'scroll', top: 0, textStyle: { color: ink } },
    xAxis: { type: 'category', data: years, axisLabel: { color: ink }, axisLine: { lineStyle: { color: ink } } },
    yAxis: { type: 'value', axisLabel: { color: ink, formatter: `{value}` }, splitLine: { lineStyle: { color: dark ? '#2a3a4d' : '#e6ebf0' } }, name: spec.unit, nameTextStyle: { color: ink, align: 'left' } },
    series: spec.series.map((s) => {
      const m = new Map(s.data);
      return { name: s.name, type: spec.type ?? 'line', smooth: false, showSymbol: false, connectNulls: true, emphasis: { focus: 'series' }, data: years.map((y) => (m.has(y) ? m.get(y) : null)) };
    }),
    aria: { enabled: true },
  });
  const ro = new ResizeObserver(() => chart.resize()); ro.observe(el);
  document.addEventListener('themechange', () => { chart.dispose(); ro.disconnect(); render(el, spec); }, { once: true });
  return chart;
}
