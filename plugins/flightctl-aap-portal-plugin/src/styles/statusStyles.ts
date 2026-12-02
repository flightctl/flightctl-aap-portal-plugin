import type { CSSProperties } from 'react';

export type StatusLevel = 'danger' | 'warning' | 'success' | 'info';

/**
 * Semantic foreground and background colors for status indicators.
 * Apply a tone to any component with a `style` prop, e.g.
 * `<Badge style={statusStyles.danger}>Needs attention</Badge>`.
 */
export const statusBgStyles: Record<StatusLevel, CSSProperties> = {
  danger: {
    backgroundColor: 'var(--bui-negative-bg-subdued)',
  },
  info: {
    backgroundColor: 'var(--bui-announcement-bg-subdued)',
  },
  warning: {
    backgroundColor: 'var(--bui-warning-bg-subdued)',
  },
  success: {
    backgroundColor: 'var(--bui-positive-bg-subdued)',
  },
};

export const statusColorStyles: Record<StatusLevel, CSSProperties> = {
  danger: {
    color: 'var(--bui-negative-fg-subdued)',
  },
  info: {
    color: 'var(--bui-announcement-fg-subdued)',
  },
  warning: {
    color: 'var(--bui-warning-fg-subdued)',
  },
  success: {
    color: 'var(--bui-positive-fg-subdued)',
  },
};
