import { ArrowDownTrayIcon, BookOpenIcon } from "@heroicons/react/24/outline";
import { useGuide } from "./useGuide";

export function GuideLinks() {
  const guide = useGuide();
  if (!guide) return null;
  return (
    <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1 text-sm dark:border-dark-500 dark:bg-dark-700">
      <a
        href={guide.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={guide.openLabel}
        className="flex min-w-0 grow items-center gap-2 rounded-lg px-2 py-2 font-medium text-primary-700 hover:bg-primary-500/10 dark:text-primary-300"
      >
        <BookOpenIcon className="size-5 shrink-0" />
        <span>{guide.role} guide</span>
        <span className="text-xs text-gray-500 dark:text-dark-300">PDF</span>
      </a>
      <a
        href={guide.href}
        download={guide.file}
        aria-label={guide.downloadLabel}
        title="Download PDF"
        className="shrink-0 rounded-lg p-2 text-gray-600 hover:bg-primary-500/10 dark:text-dark-200"
      >
        <ArrowDownTrayIcon className="size-5" />
      </a>
    </div>
  );
}
