import { ArrowLeft, Code2, FileQuestion } from "lucide-react";
import { Link } from "@/lib/router";

export function NotFoundPage({ pathname }: { pathname: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <div className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--fill-tertiary)] text-[var(--label-secondary)]">
        <FileQuestion className="h-7 w-7" />
      </div>
      <h1 className="text-3xl font-bold tracking-tight text-[var(--label-primary)]">
        未找到该文档页面
      </h1>
      <p className="mt-2.5 max-w-md text-[15px] text-[var(--label-secondary)]">
        路径 <code className="font-mono text-[var(--accent)]">{pathname}</code>{" "}
        不存在或已迁移至新的章节目录。
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/docs/user-guide"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>前往用户指南</span>
        </Link>
        <Link
          to="/playground"
          className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--separator)] bg-[var(--bg-elevated)] px-5 text-[14px] font-medium text-[var(--label-primary)] hover:bg-[var(--fill-tertiary)]"
        >
          <Code2 className="h-4 w-4 text-[var(--accent)]" />
          <span>打开 Playground</span>
        </Link>
      </div>
    </div>
  );
}
