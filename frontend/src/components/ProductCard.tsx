type ProductCardProps = {
  title: string;
  subtitle?: string;
  description?: string;
  stats?: string;
};

export function ProductCard({ title, subtitle, description, stats }: ProductCardProps) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm p-4 flex flex-col gap-2">
      <div>
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
        {subtitle && <p className="text-sm text-slate-600 dark:text-slate-300">{subtitle}</p>}
      </div>
      {description && <p className="text-sm text-slate-700 dark:text-slate-200">{description}</p>}
      {stats && <p className="text-xs text-slate-500 dark:text-slate-400">Motor • {stats}</p>}
      <button className="self-start mt-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition">
        Ver detalle
      </button>
    </div>
  );
}
