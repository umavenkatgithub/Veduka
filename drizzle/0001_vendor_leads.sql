create table if not exists vendor_leads (id integer primary key, info text not null, stage text default 'New', note text default '', updated text);
