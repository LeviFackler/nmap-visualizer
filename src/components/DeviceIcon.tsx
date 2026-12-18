import { Cpu, HelpCircle, Monitor, Router, Server } from 'lucide-react';
import type { DeviceType } from '../utils/nmapParser';

interface DeviceIconProps {
  deviceType: DeviceType;
  className?: string;
}

export function DeviceIcon({ deviceType, className = 'w-5 h-5' }: DeviceIconProps) {
  switch (deviceType) {
    case 'linux':
      return <Server className={className} />;
    case 'windows':
      return <Monitor className={className} />;
    case 'router':
      return <Router className={className} />;
    case 'iot':
      return <Cpu className={className} />;
    default:
      return <HelpCircle className={className} />;
  }
}

export function getDeviceMeta(deviceType: DeviceType): {
  label: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  minimapColor: string;
} {
  switch (deviceType) {
    case 'router':
      return {
        label: 'Router / Gateway',
        accentBg: 'bg-cyan-500/15',
        accentText: 'text-cyan-300',
        accentBorder: 'border-cyan-500/40',
        minimapColor: '#22d3ee',
      };
    case 'linux':
      return {
        label: 'Linux / Unix',
        accentBg: 'bg-emerald-500/15',
        accentText: 'text-emerald-300',
        accentBorder: 'border-emerald-500/40',
        minimapColor: '#34d399',
      };
    case 'windows':
      return {
        label: 'Windows',
        accentBg: 'bg-sky-500/15',
        accentText: 'text-sky-300',
        accentBorder: 'border-sky-500/40',
        minimapColor: '#38bdf8',
      };
    case 'iot':
      return {
        label: 'IoT / Appliance',
        accentBg: 'bg-amber-500/15',
        accentText: 'text-amber-300',
        accentBorder: 'border-amber-500/40',
        minimapColor: '#fbbf24',
      };
    default:
      return {
        label: 'Unknown OS',
        accentBg: 'bg-slate-500/15',
        accentText: 'text-slate-300',
        accentBorder: 'border-slate-500/40',
        minimapColor: '#94a3b8',
      };
  }
}
