-- Covering indexes for foreign keys flagged by `db lint` (unindexed_foreign_keys).
create index import_candidates_source_idx on public.import_candidates (import_source_id);
create index import_candidates_suggested_idx on public.import_candidates (suggested_contribution_id);
create index yearbook_features_contribution_idx on public.yearbook_features (contribution_id);
create index yearbooks_favorite_idx on public.yearbooks (favorite_contribution_id);
