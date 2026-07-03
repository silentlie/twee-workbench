# Twine/SugarCube Workbench Plan

## 1. Goal

Build a frontend-only Twine/SugarCube workbench that can run from GitHub Pages.

The app should let a user import a `.twee` source file, inspect and organize passages as a graph, edit tags and export rules, save workspace state, and export a Tweego-ready `src.zip`.

The browser app is the organizer, editor, and analyzer. Tweego remains the compiler.

```text
Browser app:
  import, analyze, edit, export

Local terminal:
  tweego src -o game.html
```

Do not attempt in-browser Tweego compilation for the first version.

## 2. Current Repo Decisions

Use the stack already present in this project:

```text
Vite + React + TypeScript
Redux Toolkit + React Redux
Dexie / IndexedDB
JSZip
Web Workers
Extwee
Graphology
ELK / graphology layouts
Sigma first
MUI for UI components
Zod for import/workspace validation boundaries
Cosmograph spike later only if needed
```

Do not use Zustand in this project. The installed and planned state layer is Redux Toolkit.

No test framework is part of the immediate plan. For now, validate changes with:

```text
npm run typecheck
npm run lint
npm run build
```

Add Vitest or another test runner later when the first parsing/export surfaces are stable enough to justify fixtures and regression tests.

## 3. Architecture Principle

The app must not depend directly on Sigma, Cosmograph, deck.gl, or any single renderer.

The main architecture is:

```text
Source .twee
  -> import adapter
  -> workspace model
  -> graph analysis model
  -> graph view model
  -> renderer adapter
  -> Sigma / later renderer
```

The workspace owns the story.

The renderer only draws the graph and reports user interactions.

```text
Workspace:
  passages
  tags
  links
  communities
  layouts
  folder rules
  export state

Renderer:
  draw nodes
  draw edges
  handle pan/zoom
  report hover/click/drag
```

Never store renderer-specific objects inside workspace data.

Avoid this:

```ts
passage.sigmaNode = ...
```

Prefer this:

```ts
const viewModel = buildGraphViewModel(workspace, uiState);
renderer.setGraph(viewModel);
```

## 4. Project Structure

Use this structure as the target shape:

```text
src/
  core/
    import/
      importTwee.ts
      extweeAdapter.ts
      rawTweeScanner.ts

    sugarcube/
      extractLinks.ts
      macroParser.ts

    workspace/
      workspaceTypes.ts
      workspaceActions.ts
      workspaceMigrations.ts
      workspacePersistence.ts

    graph/
      buildGraph.ts
      buildGraphViewModel.ts
      layouts.ts
      communities.ts
      patterns.ts
      diagnostics.ts

    export/
      folderRules.ts
      splitTwee.ts
      exportZip.ts

  renderers/
    contract/
      GraphRenderer.ts
      GraphViewModel.ts
      GraphRendererEvents.ts

    sigma/
      SigmaRenderer.ts
      sigmaTypes.ts

  store/
    appStore.ts
    workspaceSlice.ts
    graphUiSlice.ts

  ui/
    app/
    graph/
    panels/
    dialogs/
    layout/
    controls/

  workers/
    importWorker.ts
    layoutWorker.ts
    exportWorker.ts
```

Keep `core/` framework-independent. React and Redux code can call core functions, but parser/export logic should not live inside React components.

## 5. Workspace Model

The workspace is the source of truth after import.

The original `.twee` file is import input.

The exported `src.zip` or `src/` folder is output.

```ts
export type Workspace = {
  version: 1;
  source: SourceInfo;
  story: StoryInfo;
  assets: StoryAssets;
  passages: Record<PassageId, Passage>;
  edges: Record<EdgeId, PassageEdge>;
  tags: Record<TagName, TagInfo>;
  communities: Record<CommunityId, Community>;
  layouts: Record<LayoutId, LayoutInfo>;
  folderRules: FolderRule[];
  ui: WorkspaceUiState;
};
```

Use branded or plain string IDs at first. Do not use renderer IDs as domain IDs.

```ts
export type PassageId = string;
export type EdgeId = string;
export type TagName = string;
export type CommunityId = string;

export type LayoutId =
  | 'twine'
  | 'relationship'
  | 'community'
  | 'category'
  | 'reachability'
  | 'problem'
  | 'tree'
  | 'custom';
```

Special story assets should not be normal graph nodes by default.

```ts
export type StoryAssets = {
  javascript?: string;
  stylesheet?: string;
  rawStoryData?: string;
  rawStoryTitle?: string;
};
```

Show system/special passages through a debug toggle rather than mixing them into the normal playable graph.

## 6. Redux State Boundary

Redux Toolkit owns application state, not parsing logic.

Use Redux for:

- current workspace
- selected node and edge IDs
- active filters
- graph display settings
- import/export progress
- autosave status

Keep pure core functions outside Redux:

- `rawTweeScanner(text)`
- `importTwee(text, sourceInfo)`
- `extractLinks(passages)`
- `buildGraph(workspace)`
- `buildGraphViewModel(workspace, graphUiState)`
- `splitTwee(workspace, folderRules)`
- `exportZip(exportPlan)`

Redux slices should call these through thunks or UI event handlers. Do not bury parser details inside reducers.

Suggested store files:

```text
src/store/appStore.ts
src/store/workspaceSlice.ts
src/store/graphUiSlice.ts
```

## 7. Import Strategy

Use two import layers:

```text
Raw scan:
  preserve original passage order
  preserve raw headers
  detect duplicate names
  detect special passages
  detect malformed or weird input

Extwee parse:
  parse regular Twee structure
  normalize passage data where useful
  provide story-level fields when Extwee exposes them
```

Important implementation detail:

Use the installed Extwee API explicitly:

```ts
import { parseTwee } from 'extwee';
```

Treat any `Extwee.parseTwee(text)` examples as pseudocode unless the project intentionally imports the web bundle from `extwee/web`.

The raw scanner is not optional. Extwee may normalize or hide special passages such as `StoryData`, `StoryTitle`, script-tagged passages, and stylesheet-tagged passages through `Story.addPassage(...)`. The workbench needs raw passage evidence for accurate export, diagnostics, and debugging.

Import pipeline:

```text
User selects .twee
  -> read file text
  -> rawTweeScanner(text)
  -> parseTwee(text)
  -> convert to Workspace
  -> extract SugarCube links/includes
  -> build graph metrics
  -> build initial layout data
  -> store workspace in Redux
```

## 8. SugarCube Analysis

Port the existing Python analyzer logic to TypeScript, but first identify the exact source files from the prior tooling and list parity cases.

MVP should extract:

- wiki links: `[[Target]]`, `[[Text->Target]]`, `[[Text|Target]]`
- `<<goto "Passage">>`
- `<<link "Text" "Passage">>`
- `<<button "Text" "Passage">>`
- `<<include "Passage">>`
- HTML `data-passage="Passage"`
- statically detectable JavaScript/SugarCube navigation calls
- dynamic navigation warnings
- missing passage targets
- history/back/return style navigation

Do not attempt a full SugarCube AST in the MVP. Regex/static extraction is acceptable if uncertain cases are recorded clearly.

## 9. Graph Model

Renderers receive a simplified drawing model, not the full workspace.

```ts
export type GraphViewModel = {
  nodes: GraphViewNode[];
  edges: GraphViewEdge[];
  layoutId: LayoutId;
};
```

`buildGraphViewModel(workspace, uiState)` decides what is visible, dimmed, highlighted, labelled, and animated.

The renderer only draws the result.

Default display settings must avoid slow all-label/all-edge rendering:

```text
overview mode:
  nodes visible
  labels off or hubs only
  edges hidden or summarized
  animation off

focus mode:
  selected node highlighted
  direct neighbours highlighted
  selected edges visible
  background dimmed
```

## 10. Renderer Contract

Create the renderer contract before building too much UI.

```ts
export interface GraphRenderer {
  readonly name: GraphRendererName;
  readonly capabilities: GraphRendererCapabilities;

  mount(container: HTMLElement): void;
  destroy(): void;

  setGraph(graph: GraphViewModel): void;
  patchGraph?(patch: GraphViewPatch): void;

  setSelection(selection: SelectionState): void;
  setFilters(filters: GraphFilters): void;
  setDisplayOptions(options: GraphDisplayOptions): void;

  focusNode(nodeId: PassageId, options?: FocusNodeOptions): void;
  focusNodes(nodeIds: PassageId[], options?: FocusNodeOptions): void;
  fitView(options?: FitViewOptions): void;

  getCamera(): GraphCamera;
  setCamera(camera: GraphCamera): void;

  on<K extends keyof GraphRendererEvents>(event: K, callback: GraphRendererEvents[K]): () => void;
}
```

Start with Sigma. Do not add Cosmograph until Sigma has enough real workload to benchmark against.

## 11. Tags

Track three tag concepts:

```text
source tags:
  tags originally found in imported `.twee`

workspace tags:
  current user-edited tags for each passage

tag pool:
  known tags available for assignment
```

Required tag features:

- extract tags into the tag pool
- add tag to pool
- remove unused tag from pool
- rename tag
- merge tags
- assign/remove tag from one passage
- assign/remove tag from selected passages
- assign/remove tag from a community/subsystem
- filter graph by tag
- color graph by tag

## 12. Export

Export should be rule-based because a passage can have many tags.

Rules must be ordered by priority.

```ts
export type FolderRule = {
  id: string;
  name: string;
  priority: number;
  match: FolderRuleMatch;
  path: string;
  filename: string;
};
```

Export should show a preview before generating ZIP.

Preview warnings:

- duplicate filenames
- invalid path characters
- passages matching multiple rules
- passages matching only fallback
- missing target links
- dynamic links

Default export:

```text
src.zip
  src/
    special/
      StoryData.tw
      StoryTitle.tw
      StoryJavaScript.tw
      StoryStylesheet.tw
    widgets/
    passages/
    README_compile.txt
```

`README_compile.txt` should include:

```text
Install Tweego.
Extract this ZIP.
Run:

tweego -o dist/game.html src
```

## 13. Persistence

Support three persistence methods:

```text
autosave:
  IndexedDB through Dexie

manual save:
  workspace.json download

manual load:
  import workspace.json
```

Workspace JSON must include enough data to continue work without the original `.twee` file.

## 14. Build Order

### Phase 0: Repo-local plan and shell

Status: mostly present.

```text
Vite React TypeScript app
GitHub Pages base path
ESLint / Prettier / oxlint
MUI installed
Redux Toolkit installed
React Redux installed
Dexie installed
JSZip installed
Extwee installed
Sigma/Graphology installed
```

No test runner in this phase.

Output:

```text
Empty app shell with left sidebar, graph area, and right inspector.
```

### Phase 1: Core types and Redux skeleton

Create:

```text
src/core/workspace/workspaceTypes.ts
src/store/appStore.ts
src/store/workspaceSlice.ts
src/store/graphUiSlice.ts
src/ui/app/AppShell.tsx
```

Output:

```text
Redux-backed app shell with empty workspace state and visible layout regions.
```

### Phase 2: Import `.twee`

Create:

```text
src/core/import/rawTweeScanner.ts
src/core/import/extweeAdapter.ts
src/core/import/importTwee.ts
```

Features:

- file picker / drag drop
- read `.twee` in browser
- raw scan
- Extwee parse via `parseTwee`
- create `Workspace`
- show passage count, tag count, and special passage summary

Output:

```text
User can import recovered.twee and see a passage list.
Special passages are not normal graph nodes by default.
```

### Phase 3: SugarCube link extraction

Create:

```text
src/core/sugarcube/extractLinks.ts
src/core/sugarcube/macroParser.ts
src/core/graph/buildGraph.ts
```

Before coding, identify the prior Python analyzer source files and define the first parity examples.

Output:

```text
Selected passage can show incoming, outgoing, includes, missing links, and dynamic warnings.
```

### Phase 4: Renderer contract and Sigma adapter

Create:

```text
src/renderers/contract/GraphRenderer.ts
src/renderers/contract/GraphViewModel.ts
src/renderers/contract/GraphRendererEvents.ts
src/core/graph/buildGraphViewModel.ts
src/renderers/sigma/SigmaRenderer.ts
```

Output:

```text
Graph displays.
Click node selects passage.
Search focuses node.
Right panel updates.
```

### Phase 5: Basic browser UI

Features:

- search passages
- filter by tag
- select node
- show passage body preview
- show incoming/outgoing/includes
- show missing links
- show dead ends/orphans

Output:

```text
Usable graph browser.
```

### Phase 6: Tag editor

Features:

- tag pool
- add/remove/rename/merge tags
- assign/remove tag from selected passage
- multi-select passages
- bulk tag selected passages
- assign tag to community/subsystem

Output:

```text
User can organize passages by tags.
```

### Phase 7: Save/load workspace

Features:

- autosave to IndexedDB
- export workspace JSON
- import workspace JSON
- restore tags/layouts/folder rules

Output:

```text
User does not lose work.
```

### Phase 8: Export

Features:

- folder rule editor
- export path preview
- rewrite passage headers with updated tags
- generate `.tw` files
- export `src.zip`

Output:

```text
User can export Tweego-ready source folder.
```

### Phase 9: Layouts

Features:

- auto layouts
- community layout
- custom layout
- drag nodes
- pin/lock nodes
- copy current layout to custom
- reset selected positions

Output:

```text
User can organize graph visually.
```

### Phase 10: Later testing and renderer benchmarks

Deferred until core flows are working.

Possible additions:

- Vitest for parser/export fixtures
- Playwright for import/export UI smoke tests
- Cosmograph renderer benchmark against the same `GraphRenderer` contract

Do not start here.

## 15. MVP Acceptance Checklist

MVP is complete when the user can:

```text
1. Open the app from GitHub Pages.
2. Import recovered.twee.
3. See a graph.
4. Search a passage.
5. Click a passage.
6. See incoming/outgoing/includes.
7. Add/edit tags.
8. Multi-select and bulk tag.
9. Save workspace.json.
10. Reload workspace.json.
11. Export src.zip.
12. Compile exported src with Tweego locally.
```

## 16. Immediate Next Files

Create these first:

```text
src/core/workspace/workspaceTypes.ts
src/store/appStore.ts
src/store/workspaceSlice.ts
src/store/graphUiSlice.ts
src/ui/app/AppShell.tsx
src/core/import/rawTweeScanner.ts
src/core/import/extweeAdapter.ts
src/core/import/importTwee.ts
```

Then add renderer contracts:

```text
src/renderers/contract/GraphRenderer.ts
src/renderers/contract/GraphViewModel.ts
src/renderers/contract/GraphRendererEvents.ts
```

This keeps the first implementation focused on source modeling, Redux state, and import correctness before renderer complexity.
