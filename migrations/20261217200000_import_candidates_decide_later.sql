-- Candidates can be postponed ("later") without being rejected.
alter table public.import_candidates drop constraint import_candidates_review_state_check;
alter table public.import_candidates
  add constraint import_candidates_review_state_check
  check (review_state in ('pending', 'later', 'accepted', 'rejected', 'merged'));
