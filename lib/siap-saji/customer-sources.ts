type QueryClient = {
  query: (text: string, values?: unknown[]) => Promise<unknown>;
};

/**
 * Safely ensures the siap_saji_customer_sources table and customers.source_id column exist.
 * Idempotent: never drops, truncates, deletes, or resets existing data.
 */
export async function ensureCustomerSourcesSchema(client: QueryClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS siap_saji_customer_sources (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL UNIQUE,
      is_active BOOLEAN DEFAULT TRUE,
      urutan INT DEFAULT 99,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    INSERT INTO siap_saji_customer_sources (name, is_active, urutan)
    VALUES
      ('Instagram', TRUE, 1),
      ('TikTok', TRUE, 2),
      ('WhatsApp', TRUE, 3),
      ('Google', TRUE, 4),
      ('Rekomendasi Teman', TRUE, 5),
      ('Lainnya', TRUE, 99)
    ON CONFLICT (name) DO NOTHING;

    ALTER TABLE customers ADD COLUMN IF NOT EXISTS source_id BIGINT;
  `);
}
