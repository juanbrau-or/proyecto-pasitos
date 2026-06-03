"use client";

import type { Formatter, NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatChartLabel } from "@/lib/format";

export interface ChartRow {
  name: string;
  value: number;
}

export interface TimeRow {
  name: string;
  emitidos?: number;
  firmados?: number;
  value?: number;
}

export interface CourseResultRow {
  name: string;
  acreditados: number;
  "no acreditados": number;
  pendientes: number;
}

const colors = ["#2463ff", "#a765d6", "#e7377a", "#087f5b", "#b7791f", "#51495f", "#14b8a6", "#f97316"];
const labelFormatter = (value: unknown) => formatChartLabel(String(value ?? ""));
const tooltipFormatter: Formatter<ValueType, NameType> = (value, name) => {
  const displayValue = Array.isArray(value) ? value.join(" - ") : (value ?? "");
  return [displayValue, formatChartLabel(String(name ?? ""))];
};

function EmptyChart() {
  return <div className="empty-chart">Sin datos para el periodo seleccionado.</div>;
}

export function DonutChart({ data }: { data: ChartRow[] }) {
  if (data.length === 0) return <EmptyChart />;
  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={92} paddingAngle={3}>
          {data.map((entry, index) => (
            <Cell key={entry.name} fill={colors[index % colors.length]} />
          ))}
        </Pie>
        <Tooltip formatter={tooltipFormatter} />
        <Legend formatter={labelFormatter} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function SimpleBarChart({ data }: { data: ChartRow[] }) {
  if (data.length === 0) return <EmptyChart />;
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 8, right: 10, left: -18, bottom: 28 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e8def5" />
        <XAxis dataKey="name" angle={-18} textAnchor="end" interval={0} height={62} tick={{ fontSize: 11 }} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
        <Tooltip formatter={tooltipFormatter} labelFormatter={labelFormatter} />
        <Bar dataKey="value" fill="#2463ff" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CertificateTimeChart({ data }: { data: TimeRow[] }) {
  if (data.length === 0) return <EmptyChart />;
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={data} margin={{ top: 8, right: 16, left: -18, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e8def5" />
        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
        <Tooltip formatter={tooltipFormatter} labelFormatter={labelFormatter} />
        <Legend formatter={labelFormatter} />
        <Line type="monotone" dataKey="emitidos" name="Emitidos" stroke="#2463ff" strokeWidth={2} dot={{ r: 3 }} />
        <Line type="monotone" dataKey="firmados" name="Firmados" stroke="#e7377a" strokeWidth={2} dot={{ r: 3 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function CourseResultChart({ data }: { data: CourseResultRow[] }) {
  if (data.length === 0) return <EmptyChart />;
  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={data} margin={{ top: 8, right: 10, left: -18, bottom: 34 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e8def5" />
        <XAxis dataKey="name" angle={-18} textAnchor="end" interval={0} height={72} tick={{ fontSize: 11 }} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
        <Tooltip formatter={tooltipFormatter} labelFormatter={labelFormatter} />
        <Legend formatter={labelFormatter} />
        <Bar dataKey="acreditados" name="Acreditados" stackId="resultado" fill="#087f5b" radius={[4, 4, 0, 0]} />
        <Bar dataKey="no acreditados" name="No acreditados" stackId="resultado" fill="#c2255c" radius={[4, 4, 0, 0]} />
        <Bar dataKey="pendientes" name="Pendientes" stackId="resultado" fill="#b7791f" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function AuditTimeChart({ data }: { data: TimeRow[] }) {
  if (data.length === 0) return <EmptyChart />;
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 10, left: -18, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e8def5" />
        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
        <Tooltip formatter={tooltipFormatter} labelFormatter={labelFormatter} />
        <Bar dataKey="value" name="Eventos" fill="#a765d6" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
