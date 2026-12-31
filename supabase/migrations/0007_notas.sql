-- =====================================================================
-- Fase 1 · Notas (calificaciones por trimestre)
-- Fórmula institucional: insumos (formativa) 70 % + proyecto 15 % + examen 15 %.
-- Los pesos se guardan por institución y se pueden cambiar.
-- Cada trimestre se puede cerrar: luego solo el administrador o el
-- vicerrectorado corrigen, y todo cambio queda registrado.
-- Se puede ejecutar más de una vez sin dañar nada.
-- =====================================================================

-- ---------- Pesos de la evaluación (en %) ----------
alter table instituciones add column if not exists peso_insumos  numeric(5,2) not null default 70;
alter table instituciones add column if not exists peso_proyecto numeric(5,2) not null default 15;
alter table instituciones add column if not exists peso_examen   numeric(5,2) not null default 15;

-- ---------- Trimestres del año lectivo (abiertos o cerrados) ----------
create table if not exists trimestres (
  anio_lectivo_id uuid not null references anios_lectivos(id) on delete cascade,
  numero          smallint not null check (numero between 1 and 3),
  cerrado         boolean not null default false,
  cerrado_en      timestamptz,
  cerrado_por     uuid references perfiles(id) on delete set null,
  primary key (anio_lectivo_id, numero)
);
alter table trimestres enable row level security;
drop policy if exists trim_ver on trimestres;
create policy trim_ver on trimestres for select using (
  exists (select 1 from anios_lectivos a where a.id = anio_lectivo_id and es_miembro(a.institucion_id)));
drop policy if exists trim_adm on trimestres;
create policy trim_adm on trimestres for all
  using (exists (select 1 from anios_lectivos a where a.id = anio_lectivo_id
                 and tiene_rol(a.institucion_id, array['administrador','vicerrectorado']::rol_usuario[])))
  with check (exists (select 1 from anios_lectivos a where a.id = anio_lectivo_id
                 and tiene_rol(a.institucion_id, array['administrador','vicerrectorado']::rol_usuario[])));

-- ¿Está cerrado el trimestre de esta clase?
create or replace function trimestre_cerrado(p_clase uuid, p_trim smallint)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select t.cerrado from clases c join cursos cu on cu.id = c.curso_id
                   join trimestres t on t.anio_lectivo_id = cu.anio_lectivo_id and t.numero = p_trim
                   where c.id = p_clase), false);
$$;

-- ¿Puede el usuario poner o cambiar notas en esta clase y trimestre?
create or replace function puede_calificar(p_clase uuid, p_trim smallint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from clases c where c.id = p_clase and (
           tiene_rol(c.institucion_id, array['administrador','vicerrectorado']::rol_usuario[])
           or (c.docente_id = auth.uid() and not trimestre_cerrado(p_clase, p_trim))));
$$;

-- ¿Puede ver las notas de esta clase? (su docente, el tutor del curso y las autoridades)
create or replace function puede_ver_notas(p_clase uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from clases c join cursos cu on cu.id = c.curso_id where c.id = p_clase and (
           c.docente_id = auth.uid() or cu.tutor_id = auth.uid() or es_gestion(c.institucion_id)));
$$;

-- ---------- Nombres de los insumos de cada clase ----------
create table if not exists insumos (
  clase_id  uuid not null references clases(id) on delete cascade,
  trimestre smallint not null check (trimestre between 1 and 3),
  indice    smallint not null check (indice between 1 and 30),
  nombre    text not null default '',
  primary key (clase_id, trimestre, indice)
);
alter table insumos enable row level security;
drop policy if exists ins_ver on insumos;
create policy ins_ver on insumos for select using (puede_ver_notas(clase_id));
drop policy if exists ins_edit on insumos;
create policy ins_edit on insumos for all using (puede_calificar(clase_id, trimestre))
  with check (puede_calificar(clase_id, trimestre));

-- ---------- Notas ----------
-- tipo: 'insumo' (con su índice 1, 2, 3...), 'proyecto' o 'examen' (índice 0).
create table if not exists notas (
  clase_id       uuid not null references clases(id) on delete cascade,
  estudiante_id  uuid not null references estudiantes(id) on delete cascade,
  trimestre      smallint not null check (trimestre between 1 and 3),
  tipo           text not null check (tipo in ('insumo','proyecto','examen')),
  indice         smallint not null default 0 check (indice between 0 and 30),
  nota           numeric(4,2) not null check (nota between 0 and 10),
  actualizado_por uuid references perfiles(id) on delete set null default auth.uid(),
  actualizado_en timestamptz not null default now(),
  primary key (clase_id, estudiante_id, trimestre, tipo, indice)
);
alter table notas enable row level security;
drop policy if exists notas_ver on notas;
create policy notas_ver on notas for select using (puede_ver_notas(clase_id));
drop policy if exists notas_edit on notas;
create policy notas_edit on notas for all using (puede_calificar(clase_id, trimestre))
  with check (puede_calificar(clase_id, trimestre));

-- ---------- Registro de cambios (quién cambió qué nota y cuándo) ----------
create table if not exists notas_historial (
  id             bigint generated always as identity primary key,
  clase_id       uuid not null,
  estudiante_id  uuid not null,
  trimestre      smallint not null,
  tipo           text not null,
  indice         smallint not null,
  nota_anterior  numeric(4,2),
  nota_nueva     numeric(4,2),
  cambiado_por   uuid,
  cambiado_en    timestamptz not null default now(),
  con_trimestre_cerrado boolean not null default false
);
alter table notas_historial enable row level security;
drop policy if exists hist_ver on notas_historial;
create policy hist_ver on notas_historial for select using (
  exists (select 1 from clases c where c.id = clase_id and es_gestion(c.institucion_id)));

create or replace function registrar_cambio_nota()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.nota = new.nota then return new; end if;
  insert into notas_historial (clase_id, estudiante_id, trimestre, tipo, indice, nota_anterior, nota_nueva, cambiado_por, con_trimestre_cerrado)
  values (coalesce(new.clase_id, old.clase_id), coalesce(new.estudiante_id, old.estudiante_id),
          coalesce(new.trimestre, old.trimestre), coalesce(new.tipo, old.tipo), coalesce(new.indice, old.indice),
          case when tg_op = 'INSERT' then null else old.nota end,
          case when tg_op = 'DELETE' then null else new.nota end,
          auth.uid(), trimestre_cerrado(coalesce(new.clase_id, old.clase_id), coalesce(new.trimestre, old.trimestre)));
  if tg_op = 'DELETE' then return old; end if;
  new.actualizado_por := auth.uid();
  new.actualizado_en := now();
  return new;
end;
$$;
drop trigger if exists notas_cambios on notas;
create trigger notas_cambios before insert or update or delete on notas
  for each row execute function registrar_cambio_nota();

grant select, insert, update, delete on trimestres, insumos, notas to authenticated;
grant select on notas_historial to authenticated;
grant execute on function trimestre_cerrado(uuid, smallint) to authenticated;
grant execute on function puede_calificar(uuid, smallint) to authenticated;
grant execute on function puede_ver_notas(uuid) to authenticated;
