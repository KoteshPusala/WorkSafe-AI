import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { TrendPoint } from '../../types';

interface ComplianceTrendChartProps {
  data: TrendPoint[];
  loading?: boolean;
}

export const ComplianceTrendChart: React.FC<ComplianceTrendChartProps> = ({
  data,
  loading = false,
}) => {
  if (loading) {
    return (
      <div className="card h-72 flex items-center justify-center">
        <div className="skeleton w-full h-full rounded"></div>
      </div>
    );
  }

  if (!Array.isArray(data) || data.length === 0) {
    return (
      <div className="card h-72 flex flex-col items-center justify-center text-text-secondary">
        <p className="text-sm">No trend data available for selected period</p>
      </div>
    );
  }

  const formattedData = data.map((d) => ({
    ...d,
    dateFormatted: d.date && d.date.length > 5 ? d.date.slice(5) : (d.date || ''),
  }));

  return (
    <div className="card flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">Compliance Rate Over Time</h3>
          <p className="text-xs text-text-secondary">Trend of safety compliance percentage and violations</p>
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={formattedData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1E3554" vertical={false} />
            <XAxis
              dataKey="dateFormatted"
              stroke="#94A3B8"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#1E3554' }}
            />
            <YAxis
              yAxisId="left"
              stroke="#94A3B8"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#1E3554' }}
              domain={[0, 100]}
              tickFormatter={(v) => `${v}%`}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              stroke="#94A3B8"
              fontSize={11}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0C182B',
                borderColor: '#1E3554',
                borderRadius: '8px',
                color: '#FFFFFF',
                fontSize: '12px',
                boxShadow: '0 8px 24px -4px rgba(0,0,0,0.5)',
              }}
              formatter={(value: any, name: any) => {
                if (name === 'Compliance Rate') return [`${value}%`, name];
                return [value, name];
              }}
            />
            <Legend
              wrapperStyle={{ paddingTop: '10px', fontSize: '12px' }}
              iconType="circle"
            />
            <Line
              yAxisId="left"
              type="monotone"
              dataKey="compliance_rate"
              name="Compliance Rate"
              stroke="#00E5FF"
              strokeWidth={2.5}
              dot={{ r: 3, fill: '#00E5FF' }}
              activeDot={{ r: 5 }}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="violations"
              name="Violations"
              stroke="#EF4444"
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={{ r: 3, fill: '#EF4444' }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
