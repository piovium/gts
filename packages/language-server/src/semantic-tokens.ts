import {
  SemanticTokensRegistrationType,
  type Connection,
  type ExperimentalFeatures,
  type InitializeParams,
  type InitializeResult,
  type SemanticTokensOptions,
} from "@volar/language-server";
import type { TypeScriptQueries } from "./plugin.ts";

export const createSemanticTokenService = () => {
  let tokens: SemanticTokensOptions | undefined;
  return {
    defer(
      params: InitializeParams,
      result: InitializeResult<ExperimentalFeatures>,
    ): InitializeResult<ExperimentalFeatures> {
      if (
        !params.capabilities.textDocument?.semanticTokens?.dynamicRegistration
      ) {
        return result;
      }
      // Volar's handlers still read the legend from the original capabilities.
      const { semanticTokensProvider, ...capabilities } = result.capabilities;
      tokens = semanticTokensProvider;
      return { ...result, capabilities };
    },
    async register(
      connection: Connection,
      queries: TypeScriptQueries,
    ): Promise<void> {
      if (!tokens) {
        return;
      }
      await queries.connect();
      // Make GamingTS the last equally ranked semantic token provider.
      await connection.client.register(SemanticTokensRegistrationType.type, {
        ...tokens,
        documentSelector: null,
      });
    },
  };
};
