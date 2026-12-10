interface Props {
  children: React.ReactNode;
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger';
  className?: string;
}

const toneMap: Record<NonNullable<Props['tone']>, string> = {
  default: 'bg-bg text-text-secondary',
  accent: 'bg-accent/10 text-accent',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/10 text-warning',
  danger: 'bg-danger/10 text-danger',
};

export default function Tag({ children, tone = 'default', className = '' }: Props) {
  return (
    <span
      className={`inline-flex items-center h-6 px-2.5 rounded-full text-xs font-medium ${toneMap[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
