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
    <div className="glass-card rounded-xl p-6">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-base font-semibold text-foreground">Search Activity</h3>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-primary" /> Searches
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-accent" /> Credits Used
          </span>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={data}>
          <defs>
            <linearGradient id="gradPrimary" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(258, 56%, 50%)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="hsl(258, 56%, 50%)" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="gradAccent" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(42, 90%, 55%)" stopOpacity={0.2} />
              <stop offset="100%" stopColor="hsl(42, 90%, 55%)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "hsl(220, 12%, 55%)" }} />
          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "hsl(220, 12%, 55%)" }} />
          <Tooltip
            contentStyle={{
              background: "hsl(230, 22%, 10%)",
              border: "1px solid hsl(230, 18%, 18%)",
              borderRadius: "8px",
              fontSize: "12px",
            }}
          />
          <Area type="monotone" dataKey="searches" stroke="hsl(258, 56%, 50%)" fill="url(#gradPrimary)" strokeWidth={2} />
          <Area type="monotone" dataKey="credits" stroke="hsl(42, 90%, 55%)" fill="url(#gradAccent)" strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
