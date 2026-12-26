---
title: Transpilation and type projection
description: The same attribute has an executable representation for the runtime and a typed representation for TypeScript.
---

Both paths start in `packages/transpiler`. The Acorn parser extends TypeScript syntax with GTS nodes and records the source range of each node.

| | Build | Type checking and editing |
| --- | --- | --- |
| Entry point | `transpile` | `projectGts` |
| Parser | Strict, rejects invalid input | Recovers incomplete attributes and calls |
| Attribute | Node with deferred arguments and child attributes | Call on a typed receiver |
| Printer | esrap | espolar |
| Result | JavaScript and source map | TypeScript text, mapping segments and decorations |

## From attributes to types

The projection walker tracks the current ViewModel definition and its metadata for each nested block. An attribute call can change the metadata available to the next sibling. When a child block closes, the provider can merge its final metadata into the parent.

The projection uses the runtime’s `TypingUtils` to check unique keys and required attributes. Binding types can depend on the block’s **final** metadata, including attributes that follow the binding. TypeScript checks these relationships without executing the provider.

## From types back to source

![The attribute name and value map character by character. The space between them maps to the opening parenthesis of a virtual call for signature help.](/figures/coordinates.svg)

The printer records each generated range as it writes the virtual file. A **verbatim** segment preserves character offsets. An **atom** maps a replacement as a unit. Each segment also specifies which operations can use it.

For example, the space after an attribute name can trigger signature help at a generated call. A diagnostic on the generated receiver can point to the same attribute without capturing hover or rename requests. The [content mapper](/docs/internal/language-tooling) translates those rules into TypeScript span mappings.

Decorations already use source coordinates. The editor can highlight an attribute or mark the start of an implicit action without consulting the type checker.
