'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, Rectangle, ResponsiveContainer, Tooltip,
  XAxis, YAxis, type BarShapeProps,
} from 'recharts';
import { Card } from '@/components/ui';
import { chartTheme } from './theme';

export type Datum = { label: string; count: number; countLabel?: string; href?: string; color?: string };
const tick = { fill: chartTheme.tick, fontSize: chartTheme.tickSize };
const axisLine = { stroke: chartTheme.grid };

export function ChartCard({ title, note, chart, children, empty, stacked }: {
  title: string; note?: string; chart: ReactNode; children: ReactNode; empty: boolean; stacked?: boolean;
}) {
  return <Card>
    <h2>{title}</h2>
    {note && <p className="muted">{note}</p>}
    <div className={!empty && !stacked ? 'admin-chart-pair' : undefined}>
      {empty ? <p className="muted">No data yet</p> : chart}
      <div className="admin-chart-values">{children}</div>
    </div>
  </Card>;
}

export function CountBars({ data, title }: { data: Datum[]; title: string }) {
  const router = useRouter();
  const hasLabels = data.some(({ countLabel }) => countLabel);
  function draw(props: BarShapeProps) {
    const row = data[props.originalDataIndex];
    return <Rectangle x={props.x} y={props.y} width={props.width} height={props.height}
      data-chart-label={row?.label} fill={props.isActive ? chartTheme.hover : row?.color ?? chartTheme.series}
      radius={chartTheme.barRadius} cursor={row?.href ? 'pointer' : undefined} />;
  }
  return <div className="admin-chart" style={{ height: Math.max(180, data.length * 27 + 36) }}>
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} layout="vertical" title={title} accessibilityLayer margin={{ top: 4, right: hasLabels ? 80 : 32, bottom: 0, left: 4 }}>
        <CartesianGrid horizontal={false} stroke={chartTheme.grid} />
        <XAxis type="number" allowDecimals={false} tick={tick} tickLine={axisLine} axisLine={axisLine} />
        <YAxis type="category" dataKey="label" tick={tick} tickLine={false} axisLine={axisLine} width={128} interval={0}
          tickFormatter={(value: string) => value.length > 21 ? value.slice(0, 20) + '…' : value} />
        <Tooltip cursor={false} />
        <Bar dataKey="count" name="Applicants" fill={chartTheme.series} shape={draw} activeBar={draw} minPointSize={2}
          isAnimationActive={false} animationDuration={chartTheme.animationMs}
          onClick={(item) => {
            const href = data[item.originalDataIndex]?.href;
            if (href) router.push(href);
          }}>
          {/* Recharts wraps at ordinary spaces when little room is left beside a bar. */}
          <LabelList dataKey={(row: Datum) => row.countLabel?.replaceAll(' ', '\u00a0') ?? row.count} position="right" fill={chartTheme.tick} fontSize={chartTheme.tickSize} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>;
}

export function RegistrationLine({ data }: { data: Datum[] }) {
  return <div className="admin-chart registration-chart">
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <LineChart data={data} title="Registrations over time" accessibilityLayer margin={{ top: 8, right: 18, bottom: 4, left: 0 }}>
        <CartesianGrid stroke={chartTheme.grid} />
        <XAxis dataKey="label" tick={tick} tickLine={axisLine} axisLine={axisLine} minTickGap={26}
          tickFormatter={(value: string) => value.slice(5)} />
        <YAxis allowDecimals={false} tick={tick} tickLine={axisLine} axisLine={axisLine} width={42} />
        <Tooltip />
        <Line dataKey="count" name="Registrations" stroke={chartTheme.series} strokeWidth={2}
          dot={data.length <= 60 ? { r: 2, fill: chartTheme.series } : false}
          activeDot={{ r: 4, fill: chartTheme.series }}
          isAnimationActive={false} animationDuration={chartTheme.animationMs} />
      </LineChart>
    </ResponsiveContainer>
  </div>;
}
