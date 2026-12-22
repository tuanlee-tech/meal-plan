-- Phase 2 (#4): Support archiving Food Items referenced by existing Meal Entries
ALTER TABLE workspace_food_items ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0;
