import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const data = [
  { date: "18 Mar", searches: 120, credits: 340 },
  { date: "19 Mar", searches: 180, credits: 520 },
  { date: "20 Mar", searches: 150, credits: 440 },
  { date: "21 Mar", searches: 220, credits: 680 },
  { date: "22 Mar", searches: 280, credits: 820 },
  { date: "23 Mar", searches: 195, credits: 590 },
  { date: "24 Mar", searches: 310, credits: 940 },
  { date: "25 Mar", searches: 260, credits: 780 },
];

export function SessionsChart() {
  return (
    <div className="bg-secondary rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[11px] font-semibold text-foreground">Search Activity</h3>
        <div className="flex items-center gap-3 text-[9px] text-muted-foreground">
          <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-primary" /> Searches</span>
          <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: "#00bcd4" }} /> Credits</span>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={180}>
        <AreaChart data={data}>
          <defs>
            <linearGradient id="gradP" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6c63ff" stopOpacity={0.3} />
              <stop offset="100%" stopColor="#6c63ff" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="gradT" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00bcd4" stopOpacity={0.2} />
              <stop offset="100%" stopColor="#00bcd4" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: "#555" }} />
          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: "#555" }} width={30} />
          <Tooltip contentStyle={{ background: "#141414", border: "1px solid #1e1e1e", borderRadius: "8px", fontSize: "10px" }} />
          <Area type="monotone" dataKey="searches" stroke="#6c63ff" fill="url(#gradP)" strokeWidth={1.5} />
          <Area type="monotone" dataKey="credits" stroke="#00bcd4" fill="url(#gradT)" strokeWidth={1.5} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}