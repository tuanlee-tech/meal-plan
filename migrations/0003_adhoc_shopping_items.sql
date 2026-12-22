-- Phase 2 (#7): Ad-hoc Shopping Items in Personal Workspaces
CREATE TABLE IF NOT EXISTS workspace_adhoc_items (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  cat TEXT NOT NULL,
  qty_label TEXT NOT NULL,
  estimated_price INTEGER NOT NULL DEFAULT 0,
  actual_price INTEGER,
  store_id TEXT NOT NULL,
  scope_type TEXT NOT NULL CHECK (scope_type IN ('trip', 'day')),
  trip_id TEXT,
  day_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  is_checked INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, id),
  FOREIGN KEY (workspace_id, store_id) REFERENCES workspace_stores(workspace_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_workspace_adhoc_items_store ON workspace_adhoc_items(workspace_id, store_id);
CREATE INDEX IF NOT EXISTS idx_workspace_adhoc_items_trip ON workspace_adhoc_items(workspace_id, trip_id);
