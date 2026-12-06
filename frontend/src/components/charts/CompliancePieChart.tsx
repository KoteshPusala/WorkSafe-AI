import React from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from 'recharts';
import { DashboardSummary } from '../../types';

interface CompliancePieChartProps {
  summary?: DashboardSummary;
  loading?: boolean;
}

const COLORS = {
  compliant: '#10B981',
  violation: '#EF4444',
  review: '#F59E0B',
};

export const CompliancePieChart: React.FC<CompliancePieChartProps> = ({
  summary,
  loading = false,
}) => {
  if (loading) {
    return (
      <div className="card h-72 flex items-center justify-center">
        <div className="skeleton w-full h-full rounded"></div>
      </div>
    );
  }

  const compliant = summary?.compliant_assessments ?? 0;
  const violations = summary?.violation_count ?? 0;
  const review = summary?.review_required_count ?? 0;
  const total = compliant + violations + review;

  const chartData = [
    { name: 'Compliant', value: compliant, color: COLORS.compliant },
    { name: 'Violations', value: violations, color: COLORS.violation },
    { name: 'Review Required', value: review, color: COLORS.review },
  ].filter((item) => item.value > 0);

  if (total === 0 || chartData.length === 0) {
    return (
      <div className="card h-72 flex flex-col items-center justify-center text-text-secondary">
        <p className="text-sm">No assessment breakdown available</p>
      </div>
    );
  }

  return (
    <div className="card flex flex-col">
      <div className="mb-2">
        <h3 className="text-sm font-semibold text-text-primary">Compliance Breakdown</h3>
        <p className="text-xs text-text-secondary">Ratio of compliant, violations, and review cases</p>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              innerRadius={55}
              outerRadius={80}
              paddingAngle={4}
              dataKey="value"
            >
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} stroke="#0C182B" strokeWidth={2} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: '#0C182B',
                borderColor: '#1E3554',
                borderRadius: '8px',
                color: '#FFFFFF',
                fontSize: '12px',
                boxShadow: '0 8px 24px -4px rgba(0,0,0,0.5)',
              }}
              formatter={(value: any, name: any) => [
                `${value} (${total > 0 ? Math.round((Number(value) / total) * 100) : 0}%)`,
                name,
              ]}
            />
            <Legend
              verticalAlign="bottom"
              height={36}
              iconType="circle"
              wrapperStyle={{ fontSize: '12px' }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
