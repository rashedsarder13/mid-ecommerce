import { PackageSearch } from "lucide-react";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-4 animate-fade-up">
      <div className="bg-brand/10 rounded-full p-5 mb-4">
        <PackageSearch size={30} className="text-brand" />
      </div>
      <h3 className="font-display font-semibold text-lg mb-1">{title}</h3>
      {description && <p className="text-sm text-black/60 max-w-sm mb-4">{description}</p>}
      {action}
    </div>
  );
}
