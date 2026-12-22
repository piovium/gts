import example from "../../local/test.gts?raw";
import test2 from "../../local/test2.gts?raw";
import enums from "../../local/enums.ts?raw";
import vm from "@example/provider/types/vm?raw";
import runtime from "@example/provider/types/runtime?raw";

export const sourceFiles: Record<string, string> = {
  "/workspace/example.gts": example,
  "/workspace/test2.gts": test2,
  "/workspace/enums.ts": enums,
  "/workspace/consumer.ts":
    'import { Barbara } from "./example.gts";\n\nexport { Barbara };\n',
};

export const gtsOptions = {
  providerImportSource: "/provider",
  runtimeImportSource: "/provider/runtime",
};

export function workspaceFiles(mapper?: {
  name: string;
  extensions: readonly string[];
}) {
  return {
    ...sourceFiles,
    "/provider/vm.d.ts": vm,
    "/provider/runtime.d.ts": runtime,
    "/workspace/tsconfig.json": JSON.stringify({
      compilerOptions: {
        lib: ["esnext"],
        types: [],
        target: "esnext",
        module: "preserve",
        verbatimModuleSyntax: true,
        erasableSyntaxOnly: true,
        moduleDetection: "force",
        noEmit: true,
        strict: true,
        skipLibCheck: true,
      },
      contentMappers: mapper && [
        {
          package: mapper.name,
          extensions: mapper.extensions,
          options: gtsOptions,
        },
      ],
      include: ["**/*.gts", "**/*.ts"],
    }),
  };
}
