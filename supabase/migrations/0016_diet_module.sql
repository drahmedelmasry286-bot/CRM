-- 0016: Diet module — ready templates the doctor can edit, a diet plan per patient
--       (copied from a template and changed for that patient), and diet check-ins.

create table if not exists diet_templates (
  id text primary key default 'DT_'||substr(gen_random_uuid()::text,1,8),
  name text not null,
  kind text not null default 'Weight loss',   -- Post-op, Pre-op, Weight loss, Low carb, Keto, Diabetic, High protein, Maintenance, Other
  phase text,                                  -- e.g. Stage 1 · Clear liquids
  description text,
  duration_days int,
  calories int, protein_g int, carbs_g int, fat_g int, water_l numeric(4,1),
  meals jsonb not null default '[]'::jsonb,     -- [{slot, time, items:[{food, qty, note}]}]
  rules text[] not null default '{}',           -- do's
  avoid text[] not null default '{}',           -- don'ts
  supplements text[] not null default '{}',
  active boolean not null default true,
  sort int default 100,
  created_by text, updated_by text,
  created_at timestamptz default now(), updated_at timestamptz default now()
);

create table if not exists patient_diets (
  id text primary key default 'PD_'||substr(gen_random_uuid()::text,1,8),
  patient_id text not null references patients(id) on delete cascade,
  template_id text references diet_templates(id) on delete set null,
  name text not null,
  kind text, phase text,
  start_date date not null default current_date,
  end_date date,
  status text not null default 'Active' check (status in ('Active','Done','Stopped')),
  plan jsonb not null default '{}'::jsonb,      -- the patient's own copy: calories, macros, water, meals, rules, avoid, supplements, description
  notes text,
  stop_reason text,
  by_name text,
  created_at timestamptz default now(), updated_at timestamptz default now()
);
create index if not exists patient_diets_patient on patient_diets(patient_id, start_date desc);

create table if not exists diet_checkins (
  id text primary key default 'DC_'||substr(gen_random_uuid()::text,1,8),
  patient_diet_id text not null references patient_diets(id) on delete cascade,
  patient_id text references patients(id) on delete cascade,
  date date not null default current_date,
  weight numeric(6,1),
  adherence int check (adherence between 1 and 5),
  note text,
  by_name text,
  created_at timestamptz default now()
);
create index if not exists diet_checkins_plan on diet_checkins(patient_diet_id, date);

do $$ declare t text; begin
  foreach t in array array['diet_templates','patient_diets','diet_checkins'] loop
    execute format('alter table %I enable row level security', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('drop policy if exists "clinic read" on %I', t);
    execute format($p$create policy "clinic read" on %I for select to authenticated using (app_role() in ('admin','subadmin','doctor','drassist','nurse','nurseassist','reception','lab'))$p$, t);
    execute format('drop policy if exists "clinic write" on %I', t);
    execute format($p$create policy "clinic write" on %I for all to authenticated using (app_role() in ('admin','subadmin','doctor','drassist','nurse')) with check (app_role() in ('admin','subadmin','doctor','drassist','nurse'))$p$, t);
  end loop;
end $$;

-- ---------- ready templates (the doctor edits them from the Diet plans page) ----------
insert into diet_templates (id, name, kind, phase, description, duration_days, calories, protein_g, carbs_g, fat_g, water_l, meals, rules, avoid, supplements, sort) values
('DT_S1', 'After surgery · Stage 1 · Clear liquids', 'Post-op', 'Stage 1 · Clear liquids', 'First days after sleeve or bypass. Small sips only to stay hydrated and let the stomach heal.', 3, 300, 20, 40, 0, 1.5,
 '[{"slot":"All day","time":"Every 15 min","items":[{"food":"Water","qty":"30 ml sips","note":"Use a medicine cup"},{"food":"Clear chicken or meat broth (fat removed)","qty":"60 ml","note":""},{"food":"Sugar-free jelly","qty":"1/2 cup","note":""},{"food":"Diluted apple juice (no sugar)","qty":"60 ml","note":"1 part juice : 3 parts water"},{"food":"Chamomile or anise tea, no sugar","qty":"1 cup","note":"Warm, not hot"}]}]',
 '{"Sip slowly: 30 ml every 15 minutes","Aim for at least 1.5 L a day","Stop drinking when you feel full"}',
 '{"Straws","Fizzy drinks","Sugar and honey","Caffeine","Solid food of any kind"}', '{}', 10),
('DT_S2', 'After surgery · Stage 2 · Full liquids', 'Post-op', 'Stage 2 · Full liquids', 'Weeks 1–2 after surgery. Protein first, smooth liquids only.', 11, 600, 60, 60, 15, 2.0,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Protein shake with skimmed milk","qty":"200 ml","note":"Sip over 30 min"}]},{"slot":"Snack","time":"10:30","items":[{"food":"Light yoghurt, plain","qty":"1 small cup","note":""}]},{"slot":"Lunch","time":"13:00","items":[{"food":"Blended lentil soup (strained)","qty":"150 ml","note":""}]},{"slot":"Snack","time":"16:00","items":[{"food":"Skimmed milk","qty":"200 ml","note":""}]},{"slot":"Dinner","time":"19:00","items":[{"food":"Protein shake","qty":"200 ml","note":""}]},{"slot":"Before bed","time":"21:30","items":[{"food":"Light rayeb or laban","qty":"150 ml","note":""}]}]',
 '{"60 g protein every day","Drinks between meals, not with them","Take 30 minutes for each meal"}',
 '{"Sugar, juices and sweets","Fizzy drinks","Lumps or bits in soup","Full-fat dairy"}', '{"Chewable multivitamin","Calcium citrate 500 mg ×2","Vitamin B12"}', 20),
('DT_S3', 'After surgery · Stage 3 · Pureed', 'Post-op', 'Stage 3 · Pureed', 'Weeks 3–4. Soft, mashed food with the texture of baby food.', 14, 800, 70, 70, 25, 2.0,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Scrambled egg, soft","qty":"1 egg","note":""},{"food":"Light labneh","qty":"1 tbsp","note":""}]},{"slot":"Snack","time":"10:30","items":[{"food":"Protein shake","qty":"200 ml","note":""}]},{"slot":"Lunch","time":"13:00","items":[{"food":"Minced chicken, blended with broth","qty":"3 tbsp","note":""},{"food":"Mashed zucchini or carrot","qty":"2 tbsp","note":""}]},{"slot":"Snack","time":"16:00","items":[{"food":"Light cottage cheese","qty":"3 tbsp","note":""}]},{"slot":"Dinner","time":"19:00","items":[{"food":"Mashed foul, no oil","qty":"3 tbsp","note":""},{"food":"Light yoghurt","qty":"1/2 cup","note":""}]}]',
 '{"Eat protein first","Chew or mash everything well","Stop at the first sign of fullness","No drinks 30 minutes before and after meals"}',
 '{"Bread, rice and pasta","Raw vegetables","Fried food","Sugar"}', '{"Chewable multivitamin","Calcium citrate","Vitamin B12","Iron (if prescribed)"}', 30),
('DT_S4', 'After surgery · Stage 4 · Soft food', 'Post-op', 'Stage 4 · Soft', 'Weeks 5–6. Soft, moist foods that are easy to chew.', 14, 1000, 80, 90, 30, 2.0,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Boiled egg","qty":"1","note":""},{"food":"White cheese, light","qty":"30 g","note":""},{"food":"Cucumber, peeled","qty":"few slices","note":""}]},{"slot":"Snack","time":"10:30","items":[{"food":"Light yoghurt","qty":"1 cup","note":""}]},{"slot":"Lunch","time":"13:00","items":[{"food":"Grilled fish or soft chicken","qty":"60 g","note":""},{"food":"Cooked vegetables","qty":"3 tbsp","note":""}]},{"slot":"Snack","time":"16:00","items":[{"food":"Soft fruit (banana / papaya)","qty":"1/2","note":""}]},{"slot":"Dinner","time":"19:00","items":[{"food":"Tuna in water","qty":"1/2 can","note":""},{"food":"Light labneh","qty":"1 tbsp","note":""}]}]',
 '{"20–30 chews per bite","Protein first, then vegetables","3 meals and 2 snacks"}',
 '{"Tough meat and steak","Bread and rice","Nuts and seeds","Fizzy drinks"}', '{"Multivitamin","Calcium citrate","Vitamin B12","Vitamin D"}', 40),
('DT_S5', 'After surgery · Stage 5 · Healthy for life', 'Post-op', 'Stage 5 · Regular', 'From week 7. A balanced, high-protein diet to keep for life.', null, 1200, 90, 110, 40, 2.5,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Foul medames, little oil","qty":"4 tbsp","note":""},{"food":"Boiled egg","qty":"1","note":""},{"food":"Baladi bread","qty":"1/4 loaf","note":""}]},{"slot":"Snack","time":"11:00","items":[{"food":"Fruit","qty":"1 small","note":""}]},{"slot":"Lunch","time":"14:00","items":[{"food":"Grilled chicken or fish","qty":"100 g","note":""},{"food":"Salad","qty":"1 small plate","note":""},{"food":"Rice or pasta","qty":"2 tbsp","note":"optional"}]},{"slot":"Snack","time":"17:00","items":[{"food":"Light yoghurt","qty":"1 cup","note":""}]},{"slot":"Dinner","time":"20:00","items":[{"food":"White cheese","qty":"50 g","note":""},{"food":"Vegetables","qty":"as liked","note":""}]}]',
 '{"Protein at every meal","Walk 30 minutes a day","Weigh once a week, same day and time"}',
 '{"Sugary drinks and sweets","Fried food","Eating and drinking at the same time","Grazing all day"}', '{"Multivitamin for life","Calcium + Vitamin D","Vitamin B12 every 3 months"}', 50),
('DT_PRE', 'Before surgery · Liver-shrinking diet', 'Pre-op', '2 weeks before surgery', 'Low-calorie, low-carb diet to shrink the liver and make surgery safer.', 14, 900, 80, 60, 30, 2.5,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Protein shake","qty":"250 ml","note":""}]},{"slot":"Lunch","time":"13:00","items":[{"food":"Grilled chicken breast","qty":"120 g","note":""},{"food":"Green salad, no oil","qty":"1 plate","note":""}]},{"slot":"Snack","time":"16:00","items":[{"food":"Light yoghurt","qty":"1 cup","note":""}]},{"slot":"Dinner","time":"19:30","items":[{"food":"Protein shake","qty":"250 ml","note":""},{"food":"Cooked vegetables","qty":"1 cup","note":""}]}]',
 '{"Follow it strictly for 14 days","2.5 L water a day","Tell the doctor about any dizziness"}',
 '{"Bread, rice, pasta and potatoes","Sugar and fruit juice","Fried food","Fizzy drinks"}', '{"Multivitamin"}', 60),
('DT_1200', 'Weight loss · 1200 kcal', 'Weight loss', null, 'Balanced calorie-controlled plan for steady weight loss without surgery.', 30, 1200, 80, 130, 40, 2.5,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Oats with skimmed milk","qty":"4 tbsp + 200 ml","note":""},{"food":"Boiled egg","qty":"1","note":""}]},{"slot":"Snack","time":"11:00","items":[{"food":"Apple","qty":"1","note":""}]},{"slot":"Lunch","time":"14:00","items":[{"food":"Grilled chicken","qty":"120 g","note":""},{"food":"Brown rice","qty":"4 tbsp","note":""},{"food":"Salad","qty":"1 plate","note":""}]},{"slot":"Snack","time":"17:00","items":[{"food":"Light yoghurt","qty":"1 cup","note":""}]},{"slot":"Dinner","time":"20:00","items":[{"food":"Tuna in water","qty":"1/2 can","note":""},{"food":"Baladi bread","qty":"1/4 loaf","note":""},{"food":"Vegetables","qty":"as liked","note":""}]}]',
 '{"Eat every 3–4 hours","Half the plate vegetables","10,000 steps a day"}',
 '{"Sugary drinks","Fried food","Late-night snacks"}', '{}', 70),
('DT_LC', 'Low carb', 'Low carb', null, 'Fewer carbohydrates, more protein and vegetables. Good for insulin resistance.', 30, 1300, 100, 60, 70, 2.5,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Omelette, 2 eggs with vegetables","qty":"1","note":""},{"food":"White cheese","qty":"30 g","note":""}]},{"slot":"Lunch","time":"14:00","items":[{"food":"Grilled meat or chicken","qty":"150 g","note":""},{"food":"Large salad with olive oil","qty":"1 plate","note":""}]},{"slot":"Snack","time":"17:00","items":[{"food":"Nuts","qty":"10 pieces","note":""}]},{"slot":"Dinner","time":"20:00","items":[{"food":"Greek yoghurt","qty":"1 cup","note":""},{"food":"Cucumber","qty":"1","note":""}]}]',
 '{"Carbs under 60 g a day","Plenty of water","Vegetables at every meal"}',
 '{"Bread, rice and pasta","Sugar and sweets","Juices"}', '{}', 80),
('DT_KETO', 'Keto', 'Keto', null, 'Very low carb, high fat. Only under the doctor''s follow-up.', 21, 1400, 90, 25, 100, 3.0,
 '[{"slot":"Breakfast","time":"09:00","items":[{"food":"Eggs fried in butter","qty":"2","note":""},{"food":"Avocado","qty":"1/2","note":""}]},{"slot":"Lunch","time":"14:00","items":[{"food":"Salmon or chicken thighs","qty":"150 g","note":""},{"food":"Green salad with olive oil","qty":"1 plate","note":""}]},{"slot":"Dinner","time":"20:00","items":[{"food":"Minced meat with zucchini","qty":"1 plate","note":""},{"food":"Full-fat cheese","qty":"30 g","note":""}]}]',
 '{"Carbs under 25 g a day","3 L water and some salt","Check-in with the doctor every week"}',
 '{"All sugar and fruit (except berries)","Bread, rice, potatoes","Beans and lentils"}', '{"Magnesium","Electrolytes"}', 90),
('DT_DM', 'Diabetic friendly', 'Diabetic', null, 'Steady carbohydrates spread over the day to keep blood sugar stable.', 30, 1500, 90, 160, 45, 2.5,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Foul with olive oil","qty":"4 tbsp","note":""},{"food":"Brown bread","qty":"1/2 loaf","note":""}]},{"slot":"Snack","time":"11:00","items":[{"food":"Guava or orange","qty":"1","note":""}]},{"slot":"Lunch","time":"14:00","items":[{"food":"Grilled fish","qty":"150 g","note":""},{"food":"Brown rice","qty":"4 tbsp","note":""},{"food":"Cooked vegetables","qty":"1 cup","note":""}]},{"slot":"Snack","time":"17:00","items":[{"food":"Light yoghurt","qty":"1 cup","note":""}]},{"slot":"Dinner","time":"20:00","items":[{"food":"White cheese","qty":"50 g","note":""},{"food":"Brown bread","qty":"1/4 loaf","note":""},{"food":"Salad","qty":"1 plate","note":""}]}]',
 '{"Same meal times every day","Check sugar before meals","Never skip breakfast"}',
 '{"Sugar, honey and molasses","White bread","Juices and fizzy drinks"}', '{}', 100),
('DT_HP', 'High protein', 'High protein', null, 'For muscle keeping during weight loss and after surgery.', 30, 1400, 120, 110, 45, 2.5,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Egg whites omelette","qty":"4 whites","note":""},{"food":"Cottage cheese","qty":"100 g","note":""}]},{"slot":"Snack","time":"11:00","items":[{"food":"Protein shake","qty":"1 scoop","note":""}]},{"slot":"Lunch","time":"14:00","items":[{"food":"Chicken breast","qty":"150 g","note":""},{"food":"Quinoa or rice","qty":"4 tbsp","note":""},{"food":"Vegetables","qty":"1 cup","note":""}]},{"slot":"Snack","time":"17:00","items":[{"food":"Greek yoghurt","qty":"1 cup","note":""}]},{"slot":"Dinner","time":"20:00","items":[{"food":"Tuna or grilled fish","qty":"120 g","note":""},{"food":"Salad","qty":"1 plate","note":""}]}]',
 '{"Protein at every meal","Strength exercise 3 times a week"}',
 '{"Fried food","Sugary snacks"}', '{}', 110)
on conflict (id) do nothing;
