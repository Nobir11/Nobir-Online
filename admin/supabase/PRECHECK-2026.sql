-- Read-only readiness check. Run first in the existing Supabase SQL Editor.
-- Missing base tables must be restored from the original platform setup, never bypassed.
select required.table_name,case when t.table_name is null then 'MISSING — restore base platform schema' else 'present' end as readiness
from unnest(array['profiles','blogs','products','courses','course_modules','course_lessons','course_lesson_content','portfolio_items','portfolio_assets','landing_pages','media_assets','leads','nv_site_settings']) required(table_name)
left join information_schema.tables t on t.table_schema='public' and t.table_name=required.table_name;
select table_name,column_name,data_type,is_nullable from information_schema.columns
where table_schema='public' and table_name in('profiles','courses','course_lessons','enrollments','products') order by table_name,ordinal_position;
select tablename,policyname,permissive,roles,cmd from pg_policies where schemaname in('public','storage') order by tablename,policyname;
