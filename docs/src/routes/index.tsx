import { createFileRoute, Link } from "@tanstack/react-router";
import { HomeLayout } from "fumadocs-ui/layouts/home";
import { baseOptions } from "../lib/layout.shared";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return (
    <HomeLayout {...baseOptions()}>
      <div className="flex flex-col items-start flex-1 px-6 sm:px-16 py-8">
        <h1 className="font-bold text-5xl mb-4">
          Gaming<span className="text-fd-primary">TS</span>
        </h1>
        <p className="text-lg text-fd-muted-foreground mb-6">
          GamingTS adds declarative definitions to TypeScript modules.
        </p>
        <div className="flex flex-wrap gap-4 mb-6">
          <Link
            to="/docs/$"
            params={{
              _splat: "user-guide",
            }}
            className="px-3 py-2 rounded-lg bg-fd-primary text-fd-primary-foreground font-medium text-sm"
          >
            用户指南
          </Link>
          <Link
            to="/docs/$"
            params={{
              _splat: "runtime-guide",
            }}
            className="px-3 py-2 rounded-lg bg-fd-secondary text-fd-secondary-foreground font-medium text-sm"
          >
            运行时指南
          </Link>
          <Link
            to="/docs/$"
            params={{
              _splat: "internal",
            }}
            className="px-3 py-2 rounded-lg bg-fd-secondary text-fd-secondary-foreground font-medium text-sm"
          >
            Internal Notes
          </Link>
        </div>
      </div>
    </HomeLayout>
  );
}
