import { 
  Radar, RadarChart, PolarGrid, PolarAngleAxis, 
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip 
} from "recharts";

const radarData = [
  { subject: 'Phone Intel', usage: 120 },
  { subject: 'Email Details', usage: 98 },
  { subject: 'Vehicle Trace', usage: 86 },
  { subject: 'Corporate/GST', usage: 45 },
  { subject: 'Financial/UPI', usage: 65 },
  { subject: 'IP Tracker', usage: 85 },
];

const hitRateData = [
  { name: 'Successful Hits', value: 342, color: '#3ecf70' },
  { name: 'Dead Ends (No Data)', value: 89, color: '#e05252' },
  { name: 'Partial Match', value: 45, color: '#e09052' },
];

export function SessionsChart() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Module Radar Chart */}
      <div className="glass-panel-subtle p-6 rounded-2xl">
        <h3 className="text-sm font-semibold text-foreground mb-4">Intelligence Module Usage</h3>
        <ResponsiveContainer width="100%" height={220}>
          <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
            <PolarGrid stroke="#333" />
            <PolarAngleAxis dataKey="subject" tick={{ fill: "#aaa", fontSize: 10 }} />
            <Tooltip contentStyle={{ background: "#141414", border: "1px solid #1e1e1e", borderRadius: "8px", fontSize: "11px" }} />
            <Radar name="Uses" dataKey="usage" stroke="#6c63ff" fill="#6c63ff" fillOpacity={0.4} />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      {/* Query Hit Rate Donut */}
      <div className="glass-panel-subtle p-6 rounded-2xl">
        <h3 className="text-sm font-semibold text-foreground mb-4">Query Hit Rate Quality</h3>
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie
              data={hitRateData}
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={80}
              paddingAngle={5}
              dataKey="value"
            >
              {hitRateData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ background: "#141414", border: "1px solid #1e1e1e", borderRadius: "8px", fontSize: "11px" }} />
          </PieChart>
        </ResponsiveContainer>
        
        {/* Custom Legend */}
        <div className="flex justify-center gap-4 mt-2">
          {hitRateData.map(entry => (
             <div key={entry.name} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                {entry.name}
             </div>
          ))}
        </div>
      </div>
    </div>
  );
}