import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/src/lib/utils';

interface NavItemProps {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  onClick: () => void;
  className?: string;
}

export const NavItem: React.FC<NavItemProps> = ({ 
  icon: Icon, 
  label, 
  active, 
  onClick,
  className 
}) => {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 group relative",
        active 
          ? "bg-[#1A1A20] text-[#3b82f6] shadow-inner border border-[#26262B]" 
          : "text-[#6B7280] hover:text-[#E0E0E6] hover:bg-[#111116]",
        className
      )}
    >
      <Icon 
        size={18} 
        className={cn(
          "transition-transform duration-200",
          active ? "scale-110" : "group-hover:scale-110"
        )} 
      />
      <span className={cn(
        "text-xs font-bold uppercase tracking-widest transition-all",
        active ? "opacity-100" : "opacity-70 group-hover:opacity-100"
      )}>
        {label}
      </span>
      {active && (
        <div className="absolute right-3 w-1.5 h-1.5 bg-[#3b82f6] rounded-full shadow-sm shadow-blue-500/50" />
      )}
    </button>
  );
};
