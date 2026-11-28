"""Builds supabase/seed.sql from the prototype's test data (state.json).
Dates are written relative to 2026-11-28, so the data always looks current on the day the seed is run."""
import json, re
D = json.load(open('scripts/prototype-data.json')); S = D['S']; BASE = D['TODAY']
out = []
def q(v):
    if v is None or v == '': return 'null'
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, (int, float)): return repr(v)
    if isinstance(v, (dict, list)): return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    return "'" + str(v).replace("'", "''") + "'"
def d(v): return 'null' if not v else f"sd('{v[:10]}')"
def ts(v):
    if not v: return 'null'
    v = v.replace('Z','')
    if len(v) == 10: v += 'T09:00'
    return f"sts('{v[:16]}')"
def tm(v): return 'null' if not v else f"'{v}'::time"
def ins(table, cols, rows):
    if not rows: return
    for i in range(0, len(rows), 200):
        chunk = rows[i:i+200]
        out.append(f"insert into {table} ({', '.join(cols)}) values\n" + ",\n".join('(' + ', '.join(r) + ')' for r in chunk) + ";")

out.append(f"""-- Test data for El Masry Clinic CRM (generated from the approved prototype)
create or replace function sd(t text) returns date language sql immutable as $$ select t::date + (current_date - date '{BASE}') $$;
create or replace function sts(t text) returns timestamptz language sql stable as $$ select (t::timestamp + (current_date - date '{BASE}') * interval '1 day') at time zone 'Africa/Cairo' $$;
""")
staff_ids = {u['id'] for u in S['users']}
# setup
ins('specialties', ['id','name','slot_minutes'], [[q(x['id']),q(x['name']),q(x['slot'])] for x in S['specialties']])
ins('doctors', ['id','name','specs','start_hour','end_hour','week'], [[q(x['id']),q(x['name']),"array["+','.join(q(s) for s in x['specs'])+"]::text[]",q(x['start']),q(x['end']),q(x.get('week') or {})] for x in S['doctors']])
users = list(S['users'])
users.append({'id':'du2','name':'Dr. Mona Farouk','role':'doctor','email':'dr.mona@clinic.example','phone':'01030000011','active':True,'shift':['10:00','18:00']})
users.append({'id':'du3','name':'Dr. Karim Adel','role':'doctor','email':'dr.karim@clinic.example','phone':'01030000012','active':True,'shift':['12:00','20:00']})
docmap = {'du1':'d1','du2':'d2','du3':'d3'}
ins('staff', ['id','name','role','email','phone','doctor_id','active','shift_from','shift_to'], [[q(u['id']),q(u['name']),q(u['role']),q(u.get('email')),q(u.get('phone')),q(docmap.get(u['id'])),q(u.get('active',True)),tm((u.get('shift') or [None,None])[0]),tm((u.get('shift') or [None,None])[1])] for u in users])
ins('rooms', ['id','name','type','doctor_id'], [[q(x['id']),q(x['name']),q(x['type']),q(x.get('doc'))] for x in S['rooms']])
ins('services', ['id','name','spec','price','type','session_count'], [[q(x['id']),q(x['name']),q(x.get('spec')),q(x['price']),q(x['type']),q(x.get('count',1))] for x in S['prices']])
ins('payment_methods', ['name','enabled'], [[q(x['name']),q(x['on'])] for x in S['methods']])
ins('wa_templates', ['id','name','title','body','status'], [[q(x['id']),q(x['name']),q(x.get('title')),q(x.get('body')),q(x.get('status'))] for x in S['templates']])
ins('lab_tests', ['id','panel','name','unit','lo','hi','lo_f','hi_f','sort'], [[q(x['id']),q(x['panel']),q(x['name']),q(x['unit']),q(x.get('lo')),q(x.get('hi')),q(x.get('loF')),q(x.get('hiF')),q(i)] for i,x in enumerate(S['labTests'])])
ins('meds_catalog', ['id','name','form','dose','freq','dur'], [[q(x['id']),q(x['name']),q(x.get('form')),q(x.get('dose')),q(x.get('freq')),q(x.get('dur'))] for x in S['medsCatalog']])
ins('materials', ['id','name','unit','stock','min_stock'], [[q(x['id']),q(x['name']),q(x.get('unit')),q(x.get('stock')),q(x.get('min'))] for x in S['materials']])
ins('settings', ['key','value'], [[q('lead_ops'),q(S['leadOps'])],[q('roles'),q(S['roles'])],[q('perms'),q(S['perms'])],[q('expense_types'),q(S['expTypes'])]])
ins('doctor_blocks', ['id','doctor_id','date','time_from','time_to','reason'], [[q(x['id']),q(x['doctorId']),d(x['date']),tm(x['from']),tm(x['to']),q(x.get('reason'))] for x in S['blocks']])
# leads (patient link set later)
ins('leads', ['id','name','phone','source','campaign','ad','form','status','agent_id','scheduled_at','created_at'],
    [[q(l['id']),q(l['name']),q(l['phone']),q(l.get('source')),q(l.get('campaign')),q(l.get('ad')),q(l.get('form') or {}),q(l['status']),q(l['agentId'] if l.get('agentId') in staff_ids else None),ts(l.get('scheduled')) if isinstance(l.get('scheduled'),str) else 'null',ts(l['created'])] for l in S['leads']])
ev=[]; calls=[]
for l in S['leads']:
    for h in l.get('history',[]): ev.append([q(l['id']),ts(h['t']),q(h.get('type')),q(h.get('text')),q(h.get('by'))])
    for c in l.get('calls',[]): calls.append([q(l['id']+'-'+c['id']),q(l['id']),ts(c['t']),q(c.get('outcome')),q(c.get('duration')),q(c.get('comment')),q(c.get('by'))])
ins('lead_events', ['lead_id','t','type','text','by_name'], ev)
ins('lead_calls', ['id','lead_id','t','outcome','duration_sec','comment','by_name'], calls)
cb=[]
for l in S['leads']:
    if isinstance(l.get('scheduled'), list):
        for c in l['scheduled']: cb.append([q(c['id']),q(l['id']),q(l['agentId'] if l.get('agentId') in staff_ids else None),ts(c['t']),q(c.get('note')),q(bool(c.get('done')))])
ins('lead_callbacks', ['id','lead_id','agent_id','t','note','done'], cb)
ins('form_submissions', ['id','at','channel','status','data'], [[q(x['id']),ts(x['at']),q(x.get('channel')),q(x.get('status')),q(x['data'])] for x in S['formSubs']])
ins('booking_requests', ['id','name','phone','source','spec','doctor_id','pref_date','pref_time','note','status','created_at'], [[q(x['id']),q(x['name']),q(x['phone']),q(x.get('source')),q(x.get('spec')),q(x.get('docId')),d(x.get('prefDate')),q(x.get('prefTime')),q(x.get('note')),q(x.get('status')),ts(x.get('created'))] for x in S['bookReq']])
# patients + clinical
lead_ids = {l['id'] for l in S['leads']}
P=[]; IB=[]; MS=[]; LR=[]; RX=[]; PQ=[]; PO=[]; NT=[]; AT=[]
for p in S['patients']:
    P.append([q(p['id']),q(p.get('fileNo')),q(p['name']),q(p['phone']),q(p.get('nationalId')),d(p.get('dob')) if p.get('dob') else 'null',q(p.get('gender')),q(p.get('address')),q(p.get('source')),q(p['leadId'] if p.get('leadId') in lead_ids else None),q(p.get('doctorId')),q(p.get('medical') or {}),q(p.get('questionnaire') or {}),q(p.get('intake') or {}),d(p.get('created'))])
    for i,r in enumerate(p.get('inbody',[])):
        data = {k:v for k,v in r.items() if k not in ('date','weight','note')}
        IB.append([q(f"{p['id']}-IB{i}"),q(p['id']),d(r['date']),q(r.get('weight')),q(data),q(r.get('note'))])
    for m in p.get('measures',[]): MS.append([q(m['id']),q(p['id']),d(m['date']),q(m.get('by')),q(m.get('v') or {})])
    for l in p.get('labRes',[]): LR.append([q(l['id']),q(p['id']),d(l['date']),q(l.get('timepoint')),q(l.get('lab')),q(l.get('file')),q(l.get('by')),q(l.get('values') or {}),q(l.get('comment'))])
    for r in p.get('prescriptions',[]): RX.append([q(r['id']),q(p['id']),d(r['date']),q(r.get('by')),q(r.get('status','Active')),q(r.get('lines') or [])])
    for r in p.get('preopList',[]): PQ.append([q(r['id']),q(p['id']),d(r['date']),q(r.get('by')),q(r.get('signedBy')),ts(r.get('signedAt')),q(r.get('data') or {})])
    for r in p.get('postop',[]): PO.append([q(r['id']),q(p['id']),d(r['date']),q(r.get('kind')),q(r.get('by')),q(r.get('data') or {})])
    for i,n in enumerate(p.get('notes',[])): NT.append([q(f"{p['id']}-N{i}"),q(p['id']),ts(n['date']),q(n.get('by')),q('Note'),'null','null',q(n['text'])])
    for n in p.get('resNotes',[]): NT.append([q(n['id']),q(p['id']),ts(n['t']),q(n.get('by')),q('Results'),q(n.get('kind')),q(n.get('key')),q(n['text'])])
    for i,a in enumerate(p.get('attachments',[])): AT.append([q(f"{p['id']}-AT{i}"),q(p['id']),q(a['name']),q(a.get('kind')),'null',q(a.get('size')),d(a.get('date'))])
ins('patients', ['id','file_no','name','phone','national_id','dob','gender','address','source','lead_id','doctor_id','medical','questionnaire','intake','created_at'], P)
pids = {p['id'] for p in S['patients']}
out.append("update leads set patient_id = v.pid from (values " + ", ".join(f"({q(l['id'])},{q(l['patientId'])})" for l in S['leads'] if l.get('patientId') in pids) + ") v(lid,pid) where leads.id = v.lid;")
# dob: keep real (not shifted)
out.append("update patients set dob = (intake->>'dob')::date where intake ? 'dob' and intake->>'dob' <> '';")
ins('inbody', ['id','patient_id','date','weight','data','note'], IB)
ins('measurements', ['id','patient_id','date','by_name','v'], MS)
ins('lab_results', ['id','patient_id','date','timepoint','lab','file_url','by_name','values','comment'], LR)
ins('prescriptions', ['id','patient_id','date','by_name','status','lines'], RX)
ins('preop_assessments', ['id','patient_id','date','by_name','signed_by','signed_at','data'], PQ)
ins('postop_visits', ['id','patient_id','date','kind','by_name','data'], PO)
ins('doctor_notes', ['id','patient_id','t','by_name','context','ref_kind','ref_key','text'], NT)
ins('attachments', ['id','patient_id','name','kind','storage_path','size_label','date'], AT)
# finance
inv=[]; inst=[]; pay=[]
for i in S['invoices']:
    if i['patientId'] not in pids: continue
    inv.append([q(i['id']),q(i['patientId']),q(i['item']),q(i.get('doctorId')),q(i['price']),q(i.get('discount') or 0),q(i.get('discountStatus') or 'None'),d(i['date'])])
    for k,pl in enumerate(i.get('plan') or []): inst.append([q(i['id']),q(k),d(pl['due']),q(pl['amount']),q(pl.get('part') or 0),d(pl.get('paidOn'))])
    for pm in i.get('payments',[]): pay.append([q(i['id']+'-'+pm['id']),q(i['id']),d(pm['date']),q(pm['amount']),q(pm.get('method')),q(pm.get('bank')),q(pm.get('ref')),q(pm.get('by'))])
ins('invoices', ['id','patient_id','item','doctor_id','price','discount','discount_status','date'], inv)
ins('installments', ['invoice_id','k','due','amount','paid_part','paid_on'], inst)
ins('payments', ['id','invoice_id','date','amount','method','bank','ref','by_name'], pay)
invids = {i['id'] for i in S['invoices'] if i['patientId'] in pids}
ins('refunds', ['id','date','patient_id','invoice_id','method','amount','reason','by_name'], [[q(r['id']),d(r['date']),q(r['patientId']),q(r['invoiceId'] if r.get('invoiceId') in invids else None),q(r.get('method')),q(r['amount']),q(r.get('reason')),q(r.get('by'))] for r in S['refunds'] if r['patientId'] in pids])
ins('packages', ['id','patient_id','service_id','type','spec','doctor_id','session_count','price','invoice_id','created','status','approval','checks'], [[q(x['id']),q(x['patientId']),q(x.get('serviceId')),q(x.get('type')),q(x.get('spec')),q(x.get('doctorId')),q(x.get('count')),q(x.get('price')),q(x['invoiceId'] if x.get('invoiceId') in invids else None),d(x.get('created')),q(x.get('status')),q(x.get('approval')),q(x.get('check') or {})] for x in S['psessions'] if x['patientId'] in pids])
psids = {x['id'] for x in S['psessions'] if x['patientId'] in pids}
roomids = {r['id'] for r in S['rooms']}
ap=[]; ape=[]
for a in S['appts']:
    if a['status']=='Rescheduled': pass
    ap.append([q(a['id']),d(a['date']),tm(a['time']),q(a.get('doctorId')),q(a.get('spec')),q(a['patientId'] if a.get('patientId') in pids else None),q(a['leadId'] if a.get('leadId') in lead_ids else None),q(a['name']),q(a.get('phone')),q(a['status']),q(a.get('type') or 'Consultation'),q(a['room'] if a.get('room') in roomids else None),q(a['psId'] if a.get('psId') in psids else None)])
    for h in a.get('history',[]): ape.append([q(a['id']),ts(h['t']),q(h.get('text')),q(h.get('by'))])
ins('appointments', ['id','date','time','doctor_id','spec','patient_id','lead_id','name','phone','status','type','room_id','package_id'], ap)
ins('appointment_events', ['appointment_id','t','text','by_name'], ape)
apids = {a['id'] for a in S['appts']}
ins('material_use', ['id','appointment_id','date','material_id','qty'], [[q(x['id']),q(x['apptId'] if x['apptId'] in apids else None),d(x['date']),q(x['item']),q(x['qty'])] for x in S['matUse']])
ins('waitlist', ['id','patient_id','doctor_id','spec','type','pref','from_date','priority','note','status','name','phone','created_at'], [[q(x['id']),q(x['patientId'] if x.get('patientId') in pids else None),q(x.get('docId')),q(x.get('spec')),q(x.get('type')),q(x.get('pref')),d(x.get('from')),q(x.get('priority')),q(x.get('note')),q(x.get('status')),q(x.get('name')),q(x.get('phone')),ts(x.get('created'))] for x in S['waitlist']])
ins('tasks', ['id','patient_id','type','due','status','owner_id','note','done_at','outcome'], [[q(t['id']),q(t['patientId']),q(t['type']),d(t['due']),q(t['status']),q(t['owner'] if t.get('owner') in staff_ids else None),q(t.get('note')),ts(t.get('doneAt')),q(t.get('outcome'))] for t in S['tasks'] if t['patientId'] in pids])
ins('expenses', ['id','date','type','amount','description','receipt','by_name'], [[q(x['id']),d(x['date']),q(x.get('type')),q(x['amount']),q(x.get('desc')),q(x.get('receipt')),q(x.get('by'))] for x in S['expenses']])
ins('deposits', ['id','date','amount','bank','ref','by_name'], [[q(x['id']),d(x['date']),q(x.get('amount')),q(x.get('bank')),q(x.get('ref')),q(x.get('by'))] for x in S['deposits']])
out.append("drop function sd(text); drop function sts(text);")
open('supabase/seed.sql','w').write("\n".join(out)+"\n")
print('lines', len(out))
