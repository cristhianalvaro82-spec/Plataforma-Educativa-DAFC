-- =====================================================================
-- Notas · Certificación del tutor
-- El tutor del curso (o el administrador / Vicerrectorado) certifica que
-- las notas de un trimestre (o el promedio anual, numero = 4) son las
-- correctas. Queda registrado quién y cuándo; el boletín en Word lo muestra.
-- Se puede ejecutar más de una vez sin dañar nada.
-- =====================================================================
create table if not exists certificaciones (
  curso_id        uuid not null references cursos(id) on delete cascade,
  periodo         smallint not null check (periodo between 1 and 4), -- 1-3 trimestres, 4 = anual
  certificado_por uuid references perfiles(id) on delete set null default auth.uid(),
  certificado_en  timestamptz not null default now(),
  primary key (curso_id, periodo)
);
alter table certificaciones enable row level security;

drop policy if exists cert_ver on certificaciones;
create policy cert_ver on certificaciones for select using (
  exists (select 1 from cursos cu where cu.id = curso_id and es_miembro(cu.institucion_id)));

drop policy if exists cert_editar on certificaciones;
create policy cert_editar on certificaciones for all
  using (exists (select 1 from cursos cu where cu.id = curso_id and (cu.tutor_id = auth.uid()
          or tiene_rol(cu.institucion_id, array['administrador','vicerrectorado']::rol_usuario[]))))
  with check (exists (select 1 from cursos cu where cu.id = curso_id and (cu.tutor_id = auth.uid()
          or tiene_rol(cu.institucion_id, array['administrador','vicerrectorado']::rol_usuario[]))));

-- Si cambia una nota de un periodo ya certificado, la certificación se anula
-- para que el tutor vuelva a revisar y certificar.
create or replace function anular_certificacion()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_curso uuid; v_trim smallint;
begin
  select c.curso_id into v_curso from clases c where c.id = coalesce(new.clase_id, old.clase_id);
  v_trim := coalesce(new.trimestre, old.trimestre);
  delete from certificaciones where curso_id = v_curso and periodo in (v_trim, 4);
  return coalesce(new, old);
end;
$$;
drop trigger if exists notas_anula_cert on notas;
create trigger notas_anula_cert after insert or update or delete on notas
  for each row execute function anular_certificacion();

grant select, insert, update, delete on certificaciones to authenticated;

-- ---------- Código numérico de cada asignatura (para el boletín) ----------
alter table asignaturas add column if not exists codigo int;
with orden as (
  select id, row_number() over (partition by institucion_id order by orden, nombre) as n
  from asignaturas
)
update asignaturas a set codigo = o.n from orden o
where o.id = a.id and a.codigo is null
  and not exists (select 1 from asignaturas b where b.institucion_id = a.institucion_id and b.codigo is not null);

-- Las asignaturas nuevas reciben el siguiente número libre.
create or replace function asignar_codigo_asignatura()
returns trigger language plpgsql as $$
begin
  if new.codigo is null then
    select coalesce(max(codigo), 0) + 1 into new.codigo from asignaturas where institucion_id = new.institucion_id;
  end if;
  return new;
end;
$$;
drop trigger if exists asignaturas_codigo on asignaturas;
create trigger asignaturas_codigo before insert on asignaturas
  for each row execute function asignar_codigo_asignatura();
