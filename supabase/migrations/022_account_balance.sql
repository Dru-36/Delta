-- An account's balance is worked out from its opening balance and its transactions, as it was in
-- Arc, so it is never stored: a stored copy synced between devices could only go stale. Drops the
-- column 021 created. Safe to apply any time: nothing writes it yet.
alter table account drop column if exists balance;
