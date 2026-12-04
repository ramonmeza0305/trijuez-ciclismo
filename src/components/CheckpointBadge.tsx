/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Checkpoint } from '../types/triathlon.ts';
import { getCheckpointCode, getCheckpointColor } from '../utils/arbitration.ts';

interface CheckpointBadgeProps {
  checkpoint?: Checkpoint | null;
  code?: string;
  color?: string;
  index?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showName?: boolean;
  showKm?: boolean;
  className?: string;
  onClick?: () => void;
  title?: string;
}

export const CheckpointBadge: React.FC<CheckpointBadgeProps> = ({
  checkpoint,
  code,
  color,
  index = 0,
  size = 'sm',
  showName = false,
  showKm = false,
  className = '',
  onClick,
  title,
}) => {
  const displayCode = code || getCheckpointCode(checkpoint, index);
  const displayColor = color || getCheckpointColor(checkpoint, index);

  const sizeClasses = {
    xs: 'w-4 h-4 text-[9px]',
    sm: 'w-5 h-5 text-[11px]',
    md: 'w-6 h-6 text-xs',
    lg: 'w-8 h-8 text-sm',
    xl: 'w-10 h-10 text-base',
  }[size];

  const tooltip =
    title ||
    (checkpoint
      ? `Punto ${displayCode}: ${checkpoint.name} (Km ${checkpoint.km.toFixed(1)})`
      : `Punto de Control ${displayCode}`);

  return (
    <span
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 select-none ${
        onClick ? 'cursor-pointer hover:opacity-90' : ''
      } ${className}`}
      title={tooltip}
    >
      <span
        className={`inline-flex items-center justify-center rounded-full font-black text-white shadow-sm ring-1 ring-white/20 shrink-0 ${sizeClasses}`}
        style={{
          backgroundColor: displayColor,
          textShadow: '0 1px 2px rgba(0,0,0,0.5)',
        }}
      >
        {displayCode}
      </span>

      {showName && checkpoint && (
        <span className="font-semibold text-white truncate text-xs">
          {checkpoint.name}
        </span>
      )}

      {showKm && checkpoint && (
        <span className="text-[10px] text-slate-400 font-mono tabular-nums">
          Km {checkpoint.km.toFixed(1)}
        </span>
      )}
    </span>
  );
};
