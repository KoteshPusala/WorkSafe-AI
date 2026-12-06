import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { ViolationByCategory } from '../../types';

interface ViolationsByCategoryChartProps {
  data: ViolationByCategory[];
  loading?: boolean;
}

const BAR_COLORS = ['#EF4444', '#F59E0B', '#00E5FF', '#8B5CF6', '#EC4899', '#10B981'];

export const ViolationsByCategoryChart: React.FC<ViolationsByCategoryChartProps> = ({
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
        <p className="text-sm">No violations recorded for this period</p>
      </div>
    );
  }

  return (
    <div className="card flex flex-col">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-text-primary">Violations by PPE Category</h3>
        <p className="text-xs text-text-secondary">Distribution of safety infractions</p>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            layout="vertical"
            data={data}
            margin={{ top: 5, right: 20, left: 20, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#1E3554" horizontal={false} />
            <XAxis
              type="number"
              stroke="#94A3B8"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#1E3554' }}
            />
            <YAxis
              type="category"
              dataKey="category"
              stroke="#94A3B8"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#1E3554' }}
              width={100}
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
              formatter={(value: any) => [`${value} incidents`, 'Violations']}
            />
            <Bar dataKey="count" radius={[0, 4, 4, 0]}>
              {data.map((_, index) => (
                <Cell key={`cell-${index}`} fill={BAR_COLORS[index % BAR_COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
