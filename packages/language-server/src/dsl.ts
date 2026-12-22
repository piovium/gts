import {
  createConnection,
  createServer,
  createSimpleProject,
} from "@volar/language-server-v3/node.js";
import { createGtsService } from "./ts7/plugin.ts";

const connection = createConnection();
const server = createServer(connection);
connection.onInitialize((params) => {
  const native = params.initializationOptions?.nativeTypeScript === true;
  const result = server.initialize(params, createSimpleProject([]), [
    createGtsService(!native),
  ]);
  if (native) {
    // Native Preview owns the VS Code semantic token provider and its legend.
    // The extension requests our tokens explicitly to render the extra styles.
    const { semanticTokensProvider, ...capabilities } = result.capabilities;
    return {
      ...result,
      capabilities: {
        ...capabilities,
        experimental: { gtsLegend: semanticTokensProvider?.legend },
      },
    };
  }
  return result;
});
connection.onInitialized(() => server.initialized());
connection.onShutdown(() => server.shutdown());
connection.listen();
