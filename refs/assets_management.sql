-- Idempotent Asset Management & Stock Opname Schema
-- Safe: NO DROP, NO DELETE, NO TRUNCATE, NO RESET

CREATE TABLE IF NOT EXISTS assets (
  id BIGSERIAL PRIMARY KEY,
  asset_code VARCHAR(100) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  category VARCHAR(100) NOT NULL,
  location VARCHAR(150),
  qty INTEGER NOT NULL DEFAULT 0,
  unit VARCHAR(50) NOT NULL DEFAULT 'pcs',
  condition VARCHAR(50) NOT NULL DEFAULT 'Baik',
  inventory_no VARCHAR(150),
  source_sheet VARCHAR(100),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT,
  last_opname_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assets_category ON assets(category);
CREATE INDEX IF NOT EXISTS idx_assets_condition ON assets(condition);
CREATE INDEX IF NOT EXISTS idx_assets_location ON assets(location);

CREATE TABLE IF NOT EXISTS asset_stock_opnames (
  id BIGSERIAL PRIMARY KEY,
  opname_code VARCHAR(100) UNIQUE NOT NULL,
  title VARCHAR(255) NOT NULL,
  opname_date DATE NOT NULL DEFAULT CURRENT_DATE,
  conducted_by VARCHAR(150),
  notes TEXT,
  status VARCHAR(50) NOT NULL DEFAULT 'completed',
  total_items INTEGER NOT NULL DEFAULT 0,
  total_diff INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS asset_stock_opname_items (
  id BIGSERIAL PRIMARY KEY,
  opname_id BIGINT NOT NULL REFERENCES asset_stock_opnames(id) ON DELETE CASCADE,
  asset_id BIGINT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  system_qty INTEGER NOT NULL DEFAULT 0,
  physical_qty INTEGER NOT NULL DEFAULT 0,
  qty_diff INTEGER NOT NULL DEFAULT 0,
  previous_condition VARCHAR(50),
  physical_condition VARCHAR(50) NOT NULL DEFAULT 'Baik',
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_opname_items_opname_id ON asset_stock_opname_items(opname_id);
CREATE INDEX IF NOT EXISTS idx_opname_items_asset_id ON asset_stock_opname_items(asset_id);
