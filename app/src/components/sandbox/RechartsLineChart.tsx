import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { SensorObservation } from '../../simulation/models';

interface Props {
  data: SensorObservation[][];
  dataKey: string;
}

export function RechartsLineChart({ data, dataKey }: Props) {
  // Flatten data for chart: array of objects { day: X, value: Y }
  const chartData = data.map((dailyObs, i) => {
    const obs = dailyObs.find(o => o.type === dataKey);
    return {
      day: i,
      value: obs && obs.value !== null ? obs.value : null,
    };
  });

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={chartData} margin={{ top: 5, right: 20, bottom: 5, left: -20 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" />
        <XAxis 
           dataKey="day" 
           tick={{ fontSize: 12, fill: '#a1a1aa' }} 
           axisLine={false} 
           tickLine={false} 
           minTickGap={20}
        />
        <YAxis 
           tick={{ fontSize: 12, fill: '#a1a1aa' }} 
           axisLine={false} 
           tickLine={false} 
           domain={['auto', 'auto']}
        />
        <Tooltip 
           contentStyle={{ borderRadius: '8px', border: '1px solid #e4e4e7', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
           labelStyle={{ fontWeight: 600, color: '#18181b', marginBottom: '4px' }}
           itemStyle={{ color: '#18181b' }}
           formatter={(value: number) => [value ? value.toFixed(2) : 'N/A', dataKey]}
           labelFormatter={(label) => `Day ${label}`}
        />
        <Line 
           type="monotone" 
           dataKey="value" 
           stroke="#09090b" 
           strokeWidth={2} 
           dot={false}
           activeDot={{ r: 4, fill: '#09090b', stroke: '#fff', strokeWidth: 2 }} 
           connectNulls={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
