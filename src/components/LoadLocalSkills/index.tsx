import { useState } from "react";
import { FolderOpen, Loader2, RotateCcw } from "lucide-react";
import { useTranslation } from "@/i18n";
import { useSkillStore } from "@/store/skillStore";
import { importLocalSkills, resetLocalSkills, hasLocalSkills } from "@/lib/webApi";

type ImportReport = NonNullable<Awaited<ReturnType<typeof importLocalSkills>>>;

/**
 * Opt-in, client-side local folder preview. Uses the File System Access API
 * (Chrome/Edge) or an <input webkitdirectory> fallback; files are parsed
 * entirely in the browser and are never uploaded.
 */
export default function LoadLocalSkills() {
  const { t } = useTranslation();
  const { fetchStats, fetchFilters, querySkills, skillQuery } = useSkillStore();
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaded = hasLocalSkills();

  const reload = async () => {
    await fetchStats();
    await fetchFilters();
    await querySkills({ ...skillQuery, offset: 0, limit: 10000 });
  };

  const handleLoad = async () => {
    setLoading(true);
    setReport(null);
    setError(null);
    try {
      const result = await importLocalSkills();
      if (!result) return;
      if (result.added > 0 || result.updated > 0) await reload();
      setReport(result);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    setLoading(true);
    resetLocalSkills();
    setReport(null);
    setError(null);
    try {
      await reload();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={handleLoad}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-[--color-border] bg-[--color-card] px-4 py-2 text-sm font-medium text-[--color-foreground] transition-colors hover:bg-[--color-accent] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderOpen className="h-4 w-4" />}
          {loading ? t("localSkills.loading") : t("localSkills.load")}
        </button>
        {loaded && (
          <button
            onClick={handleReset}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[--color-border] px-3 py-2 text-sm text-[--color-muted-foreground] transition-colors hover:bg-[--color-accent] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t("localSkills.reset")}
          </button>
        )}
      </div>
      <p className="text-xs text-[--color-muted-foreground]">{t("localSkills.hint")}</p>
      {error && <p role="alert" className="text-xs text-[--color-primary]">{t("localSkills.error").replace("{error}", () => error)}</p>}
      {report && (
        <>
          <p role="status" className="text-xs text-[--color-primary]">
            {report.added + report.unchanged + report.updated + report.failures.length === 0
              ? t("localSkills.empty")
              : t("localSkills.summary")
                .replace("{added}", String(report.added))
                .replace("{unchanged}", String(report.unchanged))
                .replace("{updated}", String(report.updated))}
          </p>
          {report.failures.length > 0 && (
            <details open className="text-xs text-[--color-muted-foreground]">
              <summary className="cursor-pointer">{t("localSkills.skipped").replace("{count}", String(report.failures.length))}</summary>
              <ul className="mt-1 max-h-48 space-y-2 overflow-auto [overflow-wrap:anywhere]" tabIndex={0}>
                {report.failures.map(({ path, reason }) => (
                  <li key={path}>{path} · {t(`localSkills.failure.${reason}`)}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}
