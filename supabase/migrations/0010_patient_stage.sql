-- 0010: the patient's stage is chosen by reception when the file is created (and can be changed later)
alter table patients add column if not exists stage text;
