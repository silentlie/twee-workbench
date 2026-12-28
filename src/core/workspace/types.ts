export type WorkspaceVersion = 1;

export type PassageId = string;
export type EdgeId = string;
export type TagName = string;
export type CommunityId = string;
export type LayoutId = string;

export type Workspace = {
  version: WorkspaceVersion;
  source: SourceInfo | null;
  story: StoryInfo;
  assets: StoryAssets;
  passages: Record<PassageId, Passage>;
  edges: Record<EdgeId, PassageEdge>;
  tags: Record<TagName, TagInfo>;
  communities: Record<CommunityId, Community>;
  layouts: Record<LayoutId, LayoutInfo>;
  folderRules: FolderRule[];
  ui: WorkspaceUiState;
  diagnostics: WorkspaceDiagnostic[];
};
