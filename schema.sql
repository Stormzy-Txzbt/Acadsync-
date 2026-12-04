-- AcadSync schema for Supabase. Paste into SQL Editor and run once.
create extension if not exists btree_gist;

create table de(name text primary key);
create table fa(id text primary key default substr(gen_random_uuid()::text,1,8), name text not null, type text not null check(type in('lab','room')), dept text not null, cap int not null check(cap>0), active boolean not null default true);
create table profiles(id uuid primary key references auth.users on delete cascade, name text not null, role text not null default 'student' check(role in('student','lecturer','technician','rep','admin')), dept text, active boolean not null default true, courses text[] not null default '{}', rd text[] not null default '{}');
create table co(code text primary key, name text not null, dept text not null, lect uuid references profiles(id) on delete set null);
create table tt(id text primary key default gen_random_uuid()::text, course text not null references co(code), dept text not null, fac text not null references fa(id), date date not null, s int not null, e int not null, type text not null check(type in('lecture','practical')), status text not null default 'scheduled' check(status in('scheduled','cancelled')),
  check(s>=8 and s<e and e<=18),
  constraint tt_no_overlap exclude using gist (fac with =, date with =, int4range(s,e) with &&) where (status<>'cancelled'));
create table bk(id text primary key default gen_random_uuid()::text, fac text not null references fa(id), date date not null, s int not null, e int not null, course text not null references co(code), dept text, by_ uuid references profiles(id), purpose text not null default '', status text not null default 'pending' check(status in('pending','approved','rejected')), note text not null default '', at bigint not null default (extract(epoch from now())*1000)::bigint, check(s>=8 and s<e and e<=18));
create table nt(id text primary key default gen_random_uuid()::text, to_ text not null, type text not null, text text not null, at bigint not null default (extract(epoch from now())*1000)::bigint);

-- helpers
create function my_role() returns text language sql stable security definer set search_path=public as $$ select role from profiles where id=auth.uid() and active $$;
create function is_admin() returns boolean language sql stable security definer set search_path=public as $$ select coalesce(my_role()='admin',false) $$;
create function hh(h int) returns text language sql immutable as $$ select lpad(h::text,2,'0')||':00' $$;

-- new sign-ups get a profile; admin can never be self-assigned
create function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare r text:=coalesce(new.raw_user_meta_data->>'role','student'); d text:=new.raw_user_meta_data->>'dept';
begin
  if r not in('student','lecturer','technician','rep') then r:='student'; end if;
  if not exists(select 1 from de where name=d) then d:=(select name from de order by name limit 1); end if;
  insert into profiles(id,name,role,dept) values(new.id,left(coalesce(nullif(new.raw_user_meta_data->>'name',''),split_part(new.email,'@',1)),80),r,d);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- booking requests: validated and conflict-checked on the server
create function bk_before() returns trigger language plpgsql security definer set search_path=public as $$
declare c co%rowtype; f fa%rowtype; x tt%rowtype; r text:=my_role(); pd text; nm text;
begin
  select * into c from co where code=new.course; select * into f from fa where id=new.fac;
  if c.code is null or f.id is null then raise exception 'Unknown course or facility.'; end if;
  if not f.active then raise exception 'That facility is unavailable.'; end if;
  if new.date<current_date then raise exception 'Choose today or a later date.'; end if;
  select dept,name into pd,nm from profiles where id=auth.uid();
  if (r='lecturer' and c.lect is distinct from auth.uid() and c.dept<>pd) or (r='rep' and c.dept<>pd) then raise exception 'You cannot book for that course.'; end if;
  select * into x from tt where fac=new.fac and date=new.date and status<>'cancelled' and s<new.e and new.s<e limit 1;
  if found then raise exception 'Clashes with % (% to %).',x.course,hh(x.s),hh(x.e); end if;
  new.by_:=auth.uid(); new.status:='pending'; new.dept:=c.dept; new.note:='';
  insert into nt(to_,type,text) values('role:admin','request',nm||' requested '||f.name||' for '||new.course||' on '||to_char(new.date,'Dy DD Mon')||', '||hh(new.s)||' to '||hh(new.e)||'.');
  return new;
end $$;
create trigger bk_before before insert on bk for each row execute function bk_before();

create function decide_booking(p_id text,p_status text,p_note text default '') returns void language plpgsql security definer set search_path=public as $$
declare b bk%rowtype; f fa%rowtype; x tt%rowtype; k text; d text;
begin
  if not is_admin() then raise exception 'Only coordinators can decide requests.'; end if;
  select * into b from bk where id=p_id and status='pending'; if not found then raise exception 'Request not found or already decided.'; end if;
  select * into f from fa where id=b.fac; k:=case f.type when 'lab' then 'practical' else 'lecture' end; d:=to_char(b.date,'Dy DD Mon');
  if p_status='approved' then
    select * into x from tt where fac=b.fac and date=b.date and status<>'cancelled' and s<b.e and b.s<e limit 1;
    if found then raise exception 'Conflict with %. Reschedule or reject.',x.course; end if;
    insert into tt(id,course,dept,fac,date,s,e,type) values(b.id,b.course,b.dept,b.fac,b.date,b.s,b.e,k);
    insert into nt(to_,type,text) values('user:'||b.by_,'approve','Approved: '||f.name||' for '||b.course||' on '||d||', '||hh(b.s)||' to '||hh(b.e)||'.'),('course:'||b.course,'info','New '||k||': '||b.course||' on '||d||' at '||hh(b.s)||', '||f.name||'.');
  elsif p_status='rejected' then
    insert into nt(to_,type,text) values('user:'||b.by_,'reject','Rejected: '||f.name||' for '||b.course||' on '||d||'. '||coalesce(p_note,''));
  else raise exception 'Invalid status.'; end if;
  update bk set status=p_status,note=left(coalesce(p_note,''),200) where id=p_id;
end $$;

create function reschedule(p_kind text,p_id text,p_fac text,p_date date,p_s int,p_e int) returns void language plpgsql security definer set search_path=public as $$
declare t tt%rowtype; b bk%rowtype; x tt%rowtype; f fa%rowtype; v_course text; v_fac text; lbl text; tgt text; moved boolean;
begin
  if not is_admin() then raise exception 'Only coordinators can reschedule.'; end if;
  if p_s<8 or p_s>=p_e or p_e>18 then raise exception 'End time must be after start time (08:00 to 18:00).'; end if;
  select * into f from fa where id=p_fac; if not found then raise exception 'Unknown facility.'; end if;
  if p_kind='tt' then select * into t from tt where id=p_id; if not found then raise exception 'Not found.'; end if; v_course:=t.course; v_fac:=t.fac; lbl:=t.type; tgt:='course:'||t.course;
  elsif p_kind='bk' then select * into b from bk where id=p_id; if not found then raise exception 'Not found.'; end if; v_course:=b.course; v_fac:=b.fac; lbl:='request'; tgt:='user:'||b.by_;
  else raise exception 'Invalid request.'; end if;
  select * into x from tt where fac=p_fac and date=p_date and status<>'cancelled' and s<p_e and p_s<e and (p_kind<>'tt' or id<>p_id) limit 1;
  if found then raise exception 'Clashes with % in that venue (% to %).',x.course,hh(x.s),hh(x.e); end if;
  if p_kind='tt' then update tt set fac=p_fac,date=p_date,s=p_s,e=p_e where id=p_id; else update bk set fac=p_fac,date=p_date,s=p_s,e=p_e where id=p_id; end if;
  moved:=p_fac<>v_fac;
  insert into nt(to_,type,text) values(tgt,case when moved then 'venue' else 'resched' end,(case when moved then 'Venue change: ' else 'Rescheduled: ' end)||v_course||' '||lbl||' '||case when moved then 'moved to '||f.name||', ' else 'rescheduled to ' end||to_char(p_date,'Dy DD Mon')||', '||hh(p_s)||' to '||hh(p_e)||'.');
end $$;

create function toggle_session(p_id text) returns void language plpgsql security definer set search_path=public as $$
declare t tt%rowtype; x tt%rowtype; d text;
begin
  if not is_admin() then raise exception 'Only coordinators can change sessions.'; end if;
  select * into t from tt where id=p_id; if not found then raise exception 'Not found.'; end if; d:=to_char(t.date,'Dy DD Mon');
  if t.status='cancelled' then
    select * into x from tt where id<>p_id and fac=t.fac and date=t.date and status<>'cancelled' and s<t.e and t.s<e limit 1;
    if found then raise exception 'Slot now taken by %.',x.course; end if;
    update tt set status='scheduled' where id=p_id; insert into nt(to_,type,text) values('course:'||t.course,'info',t.course||' '||t.type||' on '||d||' is back on.');
  else
    update tt set status='cancelled' where id=p_id; insert into nt(to_,type,text) values('course:'||t.course,'cancel',initcap(t.type)||' cancelled: '||t.course||', '||d||' at '||hh(t.s)||'.');
  end if;
end $$;

create function update_profile(p_name text,p_courses text[]) returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or coalesce(trim(p_name),'')='' then raise exception 'Name is required.'; end if;
  update profiles set name=left(trim(p_name),80), courses=case when role='student' then coalesce((select array_agg(code) from co where code=any(p_courses)),'{}') else courses end where id=auth.uid();
end $$;
create function mark_read() returns void language sql security definer set search_path=public as $$ update profiles set rd=(select coalesce(array_agg(id),'{}') from nt) where id=auth.uid() $$;
create function admin_set_user(p_id uuid,p_role text default null,p_toggle boolean default false) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Only coordinators can manage users.'; end if;
  if p_id=auth.uid() then raise exception 'You cannot change your own access.'; end if;
  if p_role is not null then
    if p_role not in('student','lecturer','technician','rep','admin') then raise exception 'Invalid role.'; end if;
    update profiles set role=p_role where id=p_id;
  end if;
  if p_toggle then update profiles set active=not active where id=p_id; end if;
end $$;

-- visibility of pending slots without exposing who requested them
create view pending_slots as select fac,date,s,e from bk where status='pending';
revoke all on pending_slots from anon; grant select on pending_slots to authenticated;

-- row level security
alter table de enable row level security; alter table fa enable row level security; alter table co enable row level security; alter table tt enable row level security;
alter table profiles enable row level security; alter table bk enable row level security; alter table nt enable row level security;
create policy de_read on de for select to anon,authenticated using(true);
create policy fa_read on fa for select to anon,authenticated using(true);
create policy tt_read on tt for select to anon,authenticated using(true);
create policy co_read on co for select to authenticated using(true);
create policy pr_read on profiles for select to authenticated using(true);
create policy de_admin on de for all to authenticated using(is_admin()) with check(is_admin());
create policy fa_admin on fa for all to authenticated using(is_admin()) with check(is_admin());
create policy co_admin on co for all to authenticated using(is_admin()) with check(is_admin());
create policy bk_read on bk for select to authenticated using(by_=auth.uid() or is_admin());
create policy bk_insert on bk for insert to authenticated with check(my_role() in('lecturer','rep','admin'));
create policy nt_read on nt for select to authenticated using(
  to_='all' or to_='user:'||auth.uid() or to_='role:'||coalesce(my_role(),'') or
  (to_ like 'course:%' and (exists(select 1 from profiles p where p.id=auth.uid() and substr(to_,8)=any(p.courses)) or exists(select 1 from co where code=substr(to_,8) and lect=auth.uid()))));

-- sample data
insert into de values('Anatomy'),('Physiology'),('Medical Biochemistry'),('Medical Laboratory Science');
insert into fa(id,name,type,dept,cap) values('f1','Histology Lab','lab','Anatomy',40),('f2','Gross Anatomy Lab','lab','Anatomy',50),('f3','Physiology Lab','lab','Physiology',35),('f4','Biochemistry Lab A','lab','Medical Biochemistry',30),('f5','Biochemistry Lab B','lab','Medical Biochemistry',30),('r1','Lecture Theatre 1','room','Shared',200),('r2','Classroom 2B','room','Shared',60),('r3','Seminar Room 3','room','Shared',40);
insert into co(code,name,dept) values('MBC 201','Chemistry of Amino Acids','Medical Biochemistry'),('MBC 203','Medical Biochemistry Practical','Medical Biochemistry'),('MBC 204','Enzymology','Medical Biochemistry'),('ANA 202','Histology','Anatomy'),('PHS 201','Introductory Physiology and Blood','Physiology');
insert into tt(course,dept,fac,date,s,e,type) select c.code,c.dept,v.fac,current_date+v.o,v.s,v.e,case when v.fac like 'f%' then 'practical' else 'lecture' end
from (values(0,'MBC 201','r1',9,11),(0,'MBC 203','f4',13,16),(1,'ANA 202','f1',10,13),(1,'PHS 201','r2',8,10),(2,'MBC 204','r2',11,13),(2,'MBC 203','f5',9,12),(3,'PHS 201','f3',14,17),(3,'ANA 202','r1',9,11),(3,'ANA 202','f2',12,15),(4,'MBC 204','r3',10,12),(5,'MBC 201','r2',9,11),(6,'MBC 203','f4',10,13)) as v(o,course,fac,s,e) join co c on c.code=v.course;
insert into nt(to_,type,text) values('all','info','Welcome to AcadSync. Check the timetable for this week.');
