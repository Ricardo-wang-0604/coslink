interface Props {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export default function Empty({ title, description, action }: Props) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <p className="text-text-primary font-medium">{title}</p>
      {description && (
        <p className="mt-2 text-sm text-text-secondary">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
