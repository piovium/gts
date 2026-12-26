---
title: Runtime execution
description: The generated module separates binding initialization from the actions at each definition site.
---

![Two definitions A and B run their binders in order before the module body. Each action then runs at its original position among ordinary statements.](/figures/execution.svg)

## What the module owns

The build transform in `packages/transpiler` emits one attribute tree per definition. Each node stores its name, a function that evaluates positional arguments, any child block and optional binding visibility. Type annotations disappear before printing.

The module initializes bindings for all definitions before ordinary module statements run. It assigns the collected values to local or exported constants. Each definition’s action stays at its original position. An action in A can therefore read a binding from B even when B appears later. A binder in A cannot rely on B having initialized yet.

## What the runtime owns

`packages/runtime` wraps the tree in a View and dispatches attributes through the provider’s ViewModel. The two passes reuse the same View for a given node and role. Each parse constructs a fresh model.

| Phase | Dispatch | Result |
| --- | --- | --- |
| Binder | Registered binders can descend into child Views | Values for marked attributes, in traversal order |
| Action | Registered actions process the attributes | Model changes and provider side effects |

The order of binding slots must agree across the transform and runtime. A nested binder that visits children contributes their values before the enclosing attribute contributes its own.

The execution context is synchronous. A nested parse inherits the phase, temporarily selects the child View and restores the parent View on return. Positional arguments are evaluated on demand, so a binder and an action can each evaluate the same expression.
