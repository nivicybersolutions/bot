import * as LucideIcons from "lucide-react";
import { LucideProps } from "lucide-react";

interface DynamicIconProps extends LucideProps {
  name: string;
}

export const DynamicIcon = ({ name, ...props }: DynamicIconProps) => {
  // Map string name to Lucide Component
  // Fallback to Cpu if not found
  const IconComponent = (LucideIcons as any)[name] || LucideIcons.Cpu;
  
  return <IconComponent {...props} />;
};
