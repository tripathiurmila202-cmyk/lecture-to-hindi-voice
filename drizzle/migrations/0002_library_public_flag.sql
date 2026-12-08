ALTER TABLE public.library_items ADD COLUMN is_public boolean NOT NULL DEFAULT false;
CREATE INDEX library_items_public_idx ON public.library_items (updated_at DESC) WHERE is_public;