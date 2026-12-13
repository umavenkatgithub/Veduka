create table if not exists revision(id integer primary key,rev integer not null check(rev>0));
--> statement-breakpoint
create table if not exists cities(id integer primary key,state text,name text,status text,areas text,settings text,unique(state,name));
--> statement-breakpoint
create table if not exists categories(id integer primary key,name text unique,unit text);
--> statement-breakpoint
create table if not exists users(u text primary key,p text,role text,city integer,active integer default 1);
--> statement-breakpoint
create table if not exists assignments(u text,city integer,primary key(u,city));
--> statement-breakpoint
create table if not exists sessions(id text primary key,u text,expires integer);
--> statement-breakpoint
create table if not exists listings(id integer primary key,city integer,kind integer,u text,data text,verified text default '',phone text,gst text,photo text,consent text,resource text,revision integer default 1, area text as (json_extract(data,'$.area')) stored,lat real as (json_extract(data,'$.lat')) stored,lon real as (json_extract(data,'$.lon')) stored,radius real as (json_extract(data,'$.radius')) stored,rate integer as (json_extract(data,'$.rate')) stored);
--> statement-breakpoint
create index if not exists market on listings(city,kind,rate) where verified!='';
--> statement-breakpoint
create index if not exists locality on listings(city,kind,area);
--> statement-breakpoint
create index if not exists owners on listings(u);
--> statement-breakpoint
create index if not exists resources on listings(resource);
--> statement-breakpoint
create table if not exists visits(city integer,source text);
--> statement-breakpoint
create index if not exists attribution on visits(city,source);
--> statement-breakpoint
create table if not exists events(ref text primary key,key text,city integer,source text,phone text,plan text,consent text);
--> statement-breakpoint
create index if not exists partners on events(city,source);
--> statement-breakpoint
create table if not exists waits(id integer primary key,city integer,name text,contact text,key text unique,consent text);
--> statement-breakpoint
create table if not exists items(id integer primary key,ref text,lid integer references listings(id),resource text,venue text,date text,slot text,a integer,b integer,c integer,orders integer,status text,snapshot text,commission integer default 0,visited integer default 0);
--> statement-breakpoint
create index if not exists calendar on items(resource,date,slot,status);
--> statement-breakpoint
create index if not exists ownitems on items(lid);
--> statement-breakpoint
create index if not exists tracker on items(ref);
--> statement-breakpoint
create table if not exists history(id integer,actor text,status text,at text default (datetime('now','+330 minutes')));
--> statement-breakpoint
create trigger if not exists initial before insert on items when new.status!='Requested' or min(new.a,new.b,new.c,new.orders)<0 or new.resource!=(select resource from listings where id=new.lid) or new.slot not in ('Morning','Evening','Full day') begin select raise(abort,'Invalid reservation');end;
--> statement-breakpoint
create trigger if not exists immutable before update of lid,resource,venue,date,slot,a,b,c,orders,snapshot on items begin select raise(abort,'Immutable reservation');end;
--> statement-breakpoint
create trigger if not exists reserve before update of status on items when new.status in ('Confirmed','Blocked') begin select raise(abort,'Fully booked for this slot.') where exists( select 1 from listings l cross join (select 'Morning' s union all select 'Evening') times left join items i on i.resource=l.resource and i.id!=new.id and i.date=new.date and i.status in ('Confirmed','Blocked') and i.slot in ('Full day',s) where l.id=new.lid and new.slot in ('Full day',s) group by s having new.a+coalesce(sum(i.a),0)>case when l.kind=0 then 1 else json_extract(l.data,'$.limit') end or new.b+coalesce(sum(i.b),0)>coalesce(json_extract(l.data,'$.seats'),0) or new.c+coalesce(sum(i.c),0)>coalesce(json_extract(l.data,'$.desks'),0) or (l.kind=1 and (new.orders+coalesce(sum(i.orders),0)>min(3,json_extract(l.data,'$.orders')) or max(i.venue=new.venue)=1))); select raise(abort,'Guest capacity exceeded') where new.status='Confirmed' and exists(select 1 from listings l join events e on e.ref=new.ref where l.id=new.lid and l.kind=0 and json_extract(e.plan,'$.guests')>json_extract(l.data,'$.limit')); end;
--> statement-breakpoint
create table if not exists removals(u text primary key,city integer,requested text);