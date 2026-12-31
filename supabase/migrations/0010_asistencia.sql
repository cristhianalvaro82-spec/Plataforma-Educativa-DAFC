-- =====================================================================
-- Asistencia y atrasos
-- Cada docente registra la asistencia en su hora de clase marcando solo
-- a los ausentes y a los atrasados (el resto queda como presente).
-- De ese único registro salen el reporte mensual del tutor y el panel
-- diario de Inspección. Las justificaciones se registran por fechas.
-- Se puede ejecutar más de una vez sin dañar nada.
-- =====================================================================

-- Fecha de hoy en Ecuador continental.
create or replace function hoy_ec()
returns date language sql stable as $$ select (now() at time zone 'America/Guayaquil')::date; $$;

-- ---------- Registro: una clase, un día, una hora ----------
create table if not exists asistencia_registros (
  id             uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references instituciones(id) on delete cascade,
  curso_id       uuid not null references cursos(id) on delete cascade,
  clase_id       uuid not null references clases(id) on delete cascade,
  fecha          date not null,
  hora           smallint not null check (hora between 1 and 12),
  tomada_por     uuid references perfiles(id) on delete set null default auth.uid(),
  tomada_en      timestamptz not null default now(),
  unique (clase_id, fecha, hora)
);
create index if not exists asis_reg_curso_fecha on asistencia_registros (curso_id, fecha);
create index if not exists asis_reg_inst_fecha on asistencia_registros (institucion_id, fecha);

-- Curso e institución se copian de la clase (no se confía en lo que envía el navegador).
create or replace function completar_registro_asistencia()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select c.institucion_id, c.curso_id into new.institucion_id, new.curso_id from clases c where c.id = new.clase_id;
  return new;
end;
$$;
drop trigger if exists asis_reg_completar on asistencia_registros;
create trigger asis_reg_completar before insert or update on asistencia_registros
  for each row execute function completar_registro_asistencia();

-- ¿Puede registrar la asistencia de esta clase en esta fecha?
-- El docente de la clase: hoy y hasta 31 días atrás (para pasar el mes desde su leccionario). Administrador, Inspección y Vicerrectorado: siempre.
create or replace function puede_tomar_asistencia(p_clase uuid, p_fecha date)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from clases c where c.id = p_clase and (
           tiene_rol(c.institucion_id, array['administrador','inspeccion','vicerrectorado']::rol_usuario[])
           or (c.docente_id = auth.uid() and p_fecha between hoy_ec() - 31 and hoy_ec())));
$$;

-- ¿Puede ver la asistencia de este curso? (sus docentes, el tutor y las autoridades)
create or replace function puede_ver_asistencia(p_curso uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from cursos cu where cu.id = p_curso and (
           cu.tutor_id = auth.uid() or es_gestion(cu.institucion_id)
           or exists (select 1 from clases c where c.curso_id = cu.id and c.docente_id = auth.uid())));
$$;

alter table asistencia_registros enable row level security;
drop policy if exists asis_reg_ver on asistencia_registros;
create policy asis_reg_ver on asistencia_registros for select using (puede_ver_asistencia(curso_id));
drop policy if exists asis_reg_editar on asistencia_registros;
create policy asis_reg_editar on asistencia_registros for all
  using (puede_tomar_asistencia(clase_id, fecha)) with check (puede_tomar_asistencia(clase_id, fecha));

-- ---------- Novedades: solo ausentes y atrasados ----------
create table if not exists asistencia_novedades (
  registro_id   uuid not null references asistencia_registros(id) on delete cascade,
  estudiante_id uuid not null references estudiantes(id) on delete cascade,
  estado        text not null check (estado in ('ausente','atraso')),
  observacion   text not null default '',
  primary key (registro_id, estudiante_id)
);
alter table asistencia_novedades enable row level security;
drop policy if exists asis_nov_ver on asistencia_novedades;
create policy asis_nov_ver on asistencia_novedades for select using (
  exists (select 1 from asistencia_registros r where r.id = registro_id and puede_ver_asistencia(r.curso_id)));
drop policy if exists asis_nov_editar on asistencia_novedades;
create policy asis_nov_editar on asistencia_novedades for all
  using (exists (select 1 from asistencia_registros r where r.id = registro_id and puede_tomar_asistencia(r.clase_id, r.fecha)))
  with check (exists (select 1 from asistencia_registros r where r.id = registro_id and puede_tomar_asistencia(r.clase_id, r.fecha)));

-- ---------- Justificaciones (por rango de fechas) ----------
create table if not exists justificaciones (
  id             uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references instituciones(id) on delete cascade,
  estudiante_id  uuid not null references estudiantes(id) on delete cascade,
  desde          date not null,
  hasta          date not null,
  motivo         text not null default '',
  registrada_por uuid references perfiles(id) on delete set null default auth.uid(),
  registrada_en  timestamptz not null default now(),
  check (hasta >= desde)
);
create index if not exists justif_est on justificaciones (estudiante_id, desde);

-- Días laborables (lunes a viernes) entre dos fechas, ambas incluidas.
create or replace function dias_laborables(p_desde date, p_hasta date)
returns int language sql immutable as $$
  select count(*)::int from generate_series(p_desde, p_hasta, interval '1 day') d where extract(isodow from d) < 6;
$$;

-- ¿Ese día el estudiante faltó (en cualquier clase) o tiene la falta justificada?
create or replace function dia_de_falta(p_est uuid, p_fecha date)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from asistencia_novedades n join asistencia_registros r on r.id = n.registro_id
                 where n.estudiante_id = p_est and r.fecha = p_fecha and n.estado = 'ausente')
      or exists (select 1 from justificaciones j where j.estudiante_id = p_est and p_fecha between j.desde and j.hasta);
$$;

-- Días laborables seguidos de falta que tendría el estudiante al justificar desde/hasta
-- (cuenta las faltas de todas las asignaturas, antes y después del rango).
create or replace function racha_faltas(p_est uuid, p_desde date, p_hasta date)
returns int language plpgsql stable security definer set search_path = public as $$
declare n int := dias_laborables(p_desde, p_hasta); d date;
begin
  d := p_desde - 1;
  loop
    while extract(isodow from d) > 5 loop d := d - 1; end loop;
    exit when not dia_de_falta(p_est, d);
    n := n + 1; d := d - 1;
  end loop;
  d := p_hasta + 1;
  loop
    while extract(isodow from d) > 5 loop d := d + 1; end loop;
    exit when d > hoy_ec() or not dia_de_falta(p_est, d);
    n := n + 1; d := d + 1;
  end loop;
  return n;
end;
$$;

-- ¿Puede justificar estas faltas? Decisión de la institución:
--   hasta 2 días seguidos: los docentes del curso del estudiante (incluido el tutor);
--   más de 2 días: Inspección, la Rectora (autoridad), el administrador o el Vicerrectorado.
create or replace function puede_justificar(p_inst uuid, p_est uuid, p_desde date, p_hasta date)
returns boolean language sql stable security definer set search_path = public as $$
  select tiene_rol(p_inst, array['administrador','inspeccion','vicerrectorado','autoridad']::rol_usuario[])
      or (exists (select 1 from matriculas m join cursos cu on cu.id = m.curso_id
                  where m.estudiante_id = p_est and cu.institucion_id = p_inst
                    and (cu.tutor_id = auth.uid()
                         or exists (select 1 from clases c where c.curso_id = cu.id and c.docente_id = auth.uid())))
          and racha_faltas(p_est, p_desde, p_hasta) <= 2);
$$;

alter table justificaciones enable row level security;
drop function if exists puede_justificar(uuid, uuid) cascade;
drop policy if exists justif_ver on justificaciones;
create policy justif_ver on justificaciones for select using (es_miembro(institucion_id));
drop policy if exists justif_editar on justificaciones;
create policy justif_editar on justificaciones for all
  using (puede_justificar(institucion_id, estudiante_id, desde, hasta)) with check (puede_justificar(institucion_id, estudiante_id, desde, hasta));

grant select, insert, update, delete on asistencia_registros, asistencia_novedades, justificaciones to authenticated;
grant execute on function hoy_ec() to authenticated;
grant execute on function puede_tomar_asistencia(uuid, date) to authenticated;
grant execute on function puede_ver_asistencia(uuid) to authenticated;
grant execute on function puede_justificar(uuid, uuid, date, date) to authenticated;
grant execute on function dias_laborables(date, date) to authenticated;
grant execute on function dia_de_falta(uuid, date) to authenticated;
grant execute on function racha_faltas(uuid, date, date) to authenticated;
