import type { CodeInformation, CodeMapping } from "@volar/language-core";

declare module "@volar/language-core" {
  export interface CodeInformation {
    gtsAttribute?: boolean;
    literalFromId?: boolean;
    directActionStub?: boolean;
  }
}

export interface VolarMappingResult {
  code: string;
  mappings: CodeMapping[];
}

// espolar can emit a fallback mapping for a synthesized Program if no
// child writes source text (empty input or comments only).
export const PROGRAM_MAPPING_DATA: CodeInformation = Object.freeze({});
export const COMPLETION_ANCHOR_DATA: CodeInformation = Object.freeze({
  completion: true,
});

export const DEFAULT_VOLAR_MAPPING_DATA: CodeInformation = {
  completion: true,
  format: true,
  navigation: true,
  semantic: true,
  structure: true,
  verification: true,
};
export const ATTRIBUTE_NAME_MAPPING_DATA: CodeInformation = {
  ...DEFAULT_VOLAR_MAPPING_DATA,
  gtsAttribute: true,
};
export const LITERAL_FROM_ID_MAPPING_DATA: CodeInformation = {
  ...DEFAULT_VOLAR_MAPPING_DATA,
  literalFromId: true,
};
export const DIRECT_ACTION_STUB_MAPPING_DATA: CodeInformation = {
  semantic: true,
  directActionStub: true,
};
export const VERIFICATION_ONLY_MAPPING_DATA: CodeInformation = {
  verification: true,
};

Object.freeze(DEFAULT_VOLAR_MAPPING_DATA);
Object.freeze(VERIFICATION_ONLY_MAPPING_DATA);
