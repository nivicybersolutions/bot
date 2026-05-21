import { motion } from "framer-motion";
import { ChevronRight, ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FlowStep } from "./architecture-data";

const variantStyles: Record<NonNullable<FlowStep["variant"]>, string> = {
  default: "bg-white/5 border-white/15 text-white/90",
  success: "bg-emerald-500/15 border-emerald-400/40 text-emerald-300",
  warn: "bg-amber-500/15 border-amber-400/40 text-amber-300",
  danger: "bg-red-500/15 border-red-400/40 text-red-300",
  accent: "bg-violet-500/15 border-violet-400/40 text-violet-300",
  admin: "bg-purple-500/15 border-purple-400/40 text-purple-300",
};

export function SectionHeader({
  id,
  badge,
  title,
  description,
}: {
  id?: string;
  badge: string;
  title: string;
  description: string;
}) {
  return (
    <div id={id} className="scroll-mt-28 mb-10">
      <span className="arch-neon-badge mb-3 inline-block">{badge}</span>
      <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-white mb-3">
        {title}
      </h2>
      <p className="text-sm text-white/50 max-w-3xl leading-relaxed">{description}</p>
    </div>
  );
}

export function GlassCard({
  children,
  className,
  glow = false,
}: {
  children: React.ReactNode;
  className?: string;
  glow?: boolean;
}) {
  return (
    <div
      className={cn(
        "arch-glass rounded-2xl border border-white/10 p-5 md:p-6 relative overflow-hidden",
        glow && "arch-glow-border",
        className
      )}
    >
      {children}
    </div>
  );
}

export function FlowChain({
  steps,
  direction = "horizontal",
  compact,
}: {
  steps: FlowStep[];
  direction?: "horizontal" | "vertical";
  compact?: boolean;
}) {
  if (direction === "vertical") {
    return (
      <div className="flex flex-col gap-0">
        {steps.map((step, i) => (
          <div key={i} className="flex flex-col items-stretch">
            <motion.div
              initial={{ opacity: 0, x: -12 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.06 }}
              className={cn(
                "rounded-xl border px-4 py-3 text-sm font-semibold",
                variantStyles[step.variant ?? "default"],
                compact && "py-2 text-xs"
              )}
            >
              {step.label}
              {step.sub && (
                <span className="block text-[10px] font-normal opacity-60 mt-0.5 uppercase tracking-wider">
                  {step.sub}
                </span>
              )}
            </motion.div>
            {i < steps.length - 1 && (
              <div className="flex justify-center py-1 text-cyan-400/50">
                <ArrowDown className="w-4 h-4 arch-flow-pulse" />
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto pb-2 -mx-1 px-1">
      <div className="flex items-center gap-0 min-w-max">
        {steps.map((step, i) => (
          <div key={i} className="flex items-center">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.05 }}
              className={cn(
                "rounded-xl border px-3 py-2.5 text-xs font-semibold whitespace-nowrap min-w-[100px] text-center",
                variantStyles[step.variant ?? "default"],
                compact && "min-w-[80px] py-2"
              )}
            >
              {step.label}
              {step.sub && (
                <span className="block text-[9px] font-normal opacity-60 mt-0.5">{step.sub}</span>
              )}
            </motion.div>
            {i < steps.length - 1 && (
              <ChevronRight className="w-5 h-5 text-cyan-400/40 shrink-0 mx-0.5 arch-flow-pulse" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function LayerStackVisual({
  layers,
}: {
  layers: typeof import("./architecture-data").LAYER_STACK;
}) {
  return (
    <div className="relative max-w-4xl mx-auto">
      {layers.map((layer, i) => (
        <motion.div
          key={layer.id}
          initial={{ opacity: 0, scale: 0.98 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.08 }}
          className="relative mb-3"
        >
          <div
            className={cn(
              "arch-layer-block rounded-2xl border p-4 md:p-5 transition-all duration-300 hover:scale-[1.01]",
              `arch-layer-${layer.color}`
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <h3 className="text-sm font-black uppercase tracking-[0.2em] text-white">
                {String(i + 1).padStart(2, "0")} — {layer.title}
              </h3>
              <span className="text-[9px] font-mono text-cyan-400/60 uppercase tracking-widest">
                Layer {i + 1}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {layer.items.map((item) => (
                <span
                  key={item}
                  className="text-[10px] uppercase font-bold tracking-wider px-2.5 py-1 rounded-lg bg-black/30 border border-white/10 text-white/70"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
          {i < layers.length - 1 && (
            <div className="flex justify-center py-1">
              <div className="w-px h-6 bg-gradient-to-b from-cyan-500/60 to-purple-500/60 arch-flow-line" />
            </div>
          )}
        </motion.div>
      ))}
    </div>
  );
}

export function AnimatedMetric({
  label,
  value,
  unit,
  trend,
}: {
  label: string;
  value: string;
  unit?: string;
  trend?: "up" | "down" | "stable";
}) {
  const trendColor =
    trend === "up" ? "text-emerald-400" : trend === "down" ? "text-red-400" : "text-cyan-400";
  return (
    <motion.div
      whileHover={{ scale: 1.02 }}
      className="arch-glass rounded-xl p-4 border border-white/10"
    >
      <p className="text-[9px] uppercase font-black tracking-[0.25em] text-white/40 mb-2">{label}</p>
      <p className={cn("text-2xl font-black tabular-nums", trendColor)}>
        {value}
        {unit && <span className="text-sm font-normal text-white/40 ml-1">{unit}</span>}
      </p>
    </motion.div>
  );
}

export function ConnectionSVG() {
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none opacity-30"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="archGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="50%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#3b82f6" />
        </linearGradient>
      </defs>
      <motion.path
        d="M 10% 20% Q 50% 10%, 90% 25%"
        fill="none"
        stroke="url(#archGrad)"
        strokeWidth="1"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 2, repeat: Infinity, repeatType: "reverse" }}
      />
    </svg>
  );
}
