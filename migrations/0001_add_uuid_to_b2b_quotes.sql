-- Migration: Add uuid column to b2b_quotes table
-- Required for BigCommerce B2B Edition API compliance (April 2026)
-- BC B2B Edition enforces a mandatory uuid field on Quote APIs from April 15, 2026

ALTER TABLE b2b_quotes ADD COLUMN IF NOT EXISTS uuid text;
