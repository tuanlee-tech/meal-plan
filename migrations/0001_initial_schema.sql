-- Phase 2 Initial Schema: Auth, Sessions, Personal Workspaces & Forked System Template Entities
-- Foreign keys must be enabled per connection in SQLite (D1 enables them by default).

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  template_version TEXT NOT NULL,
  state_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_stores (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  label TEXT NOT NULL,
  short TEXT NOT NULL,
  tone TEXT NOT NULL,
  is_loose_weight INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS workspace_shopping_trips (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  label TEXT NOT NULL,
  full_label TEXT NOT NULL,
  days_json TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS workspace_timer_presets (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  seconds INTEGER NOT NULL,
  short TEXT NOT NULL,
  label TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS workspace_food_items (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  source_template_id TEXT,
  name TEXT NOT NULL,
  cat TEXT NOT NULL,
  macro_role TEXT NOT NULL,
  base_qty REAL NOT NULL,
  base_unit TEXT NOT NULL,
  kcal REAL NOT NULL,
  p REAL NOT NULL,
  c REAL NOT NULL,
  f REAL NOT NULL,
  shop_id TEXT,
  store_id TEXT NOT NULL,
  pack_size REAL NOT NULL,
  pack_unit TEXT NOT NULL,
  pack_label TEXT NOT NULL,
  pack_price INTEGER NOT NULL,
  buy_ratio REAL,
  has_shell_ratio INTEGER NOT NULL DEFAULT 0,
  is_pantry INTEGER NOT NULL DEFAULT 0,
  estimated INTEGER NOT NULL DEFAULT 0,
  img TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS workspace_menu_plans (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  source_template_id TEXT,
  name TEXT NOT NULL,
  full_name TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  tone TEXT NOT NULL DEFAULT 'emerald',
  hero_img TEXT NOT NULL DEFAULT '',
  highlights_json TEXT NOT NULL DEFAULT '[]',
  days_meta_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS workspace_meals (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  menu_plan_id TEXT NOT NULL,
  day_id TEXT NOT NULL,
  meal_type TEXT NOT NULL,
  title TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT '',
  img_key TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id),
  FOREIGN KEY (workspace_id, menu_plan_id) REFERENCES workspace_menu_plans(workspace_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_workspace_meals_plan ON workspace_meals(workspace_id, menu_plan_id);

CREATE TABLE IF NOT EXISTS workspace_meal_entries (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  meal_id TEXT NOT NULL,
  food_id TEXT NOT NULL,
  qty REAL NOT NULL,
  display_name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id),
  FOREIGN KEY (workspace_id, meal_id) REFERENCES workspace_meals(workspace_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, food_id) REFERENCES workspace_food_items(workspace_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_workspace_meal_entries_meal ON workspace_meal_entries(workspace_id, meal_id);
CREATE INDEX IF NOT EXISTS idx_workspace_meal_entries_food ON workspace_meal_entries(workspace_id, food_id);

CREATE TABLE IF NOT EXISTS workspace_prep_steps (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  menu_plan_id TEXT NOT NULL,
  time_window TEXT NOT NULL,
  title TEXT NOT NULL,
  bullets_json TEXT NOT NULL DEFAULT '[]',
  tip TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id),
  FOREIGN KEY (workspace_id, menu_plan_id) REFERENCES workspace_menu_plans(workspace_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_workspace_prep_steps_plan ON workspace_prep_steps(workspace_id, menu_plan_id);
