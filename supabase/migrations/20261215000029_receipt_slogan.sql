-- A pharmacy's slogan / motto, printed under its name on every receipt (web and Android).
-- Edited in Settings like the receipt header and footer (organisation_settings is already
-- writable by settings.manage under existing RLS). get_pos_snapshot returns the whole settings row,
-- so offline terminals receive it with the next snapshot.
alter table public.organisation_settings
  add column if not exists receipt_slogan text
  constraint organisation_settings_receipt_slogan_len check (receipt_slogan is null or char_length(receipt_slogan) <= 120);
