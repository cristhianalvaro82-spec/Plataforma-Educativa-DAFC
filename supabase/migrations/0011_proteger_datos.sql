-- =====================================================================
-- Protección de notas y asistencia
-- Impide borrar (por error o en cascada) una asignatura de un curso, un
-- curso, una asignatura del catálogo, un año lectivo o un estudiante que
-- ya tienen notas o asistencia registradas. El docente se puede cambiar
-- en la Distribución sin perder nada.
-- Se puede ejecutar más de una vez sin dañar nada.
-- =====================================================================

create or replace function clase_tiene_datos(p_clase uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from notas where clase_id = p_clase)
      or exists (select 1 from asistencia_registros where clase_id = p_clase);
$$;

-- Una asignatura de un curso (clase)
create or replace function proteger_clase()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_asig text; v_curso text;
begin
  if clase_tiene_datos(old.id) then
    select a.nombre, cu.grado || ' "' || cu.paralelo || '"' into v_asig, v_curso
    from asignaturas a, cursos cu where a.id = old.asignatura_id and cu.id = old.curso_id;
    raise exception 'PROTEGIDO: % de % ya tiene notas o asistencia registradas, por eso no se puede quitar. Si cambia el docente, elige al nuevo docente en lugar de dejarla vacía: así no se pierde nada.',
      coalesce(v_asig, 'La asignatura'), coalesce(v_curso, 'este curso');
  end if;
  return old;
end;
$$;
drop trigger if exists clases_proteger on clases;
create trigger clases_proteger before delete on clases for each row execute function proteger_clase();

-- Un curso (antes de que se borren sus clases y su asistencia en cascada)
create or replace function proteger_curso()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from asistencia_registros where curso_id = old.id)
     or exists (select 1 from clases c where c.curso_id = old.id and clase_tiene_datos(c.id)) then
    raise exception 'PROTEGIDO: El curso % "%" ya tiene notas o asistencia registradas, por eso no se puede borrar.', old.grado, old.paralelo;
  end if;
  return old;
end;
$$;
drop trigger if exists cursos_proteger on cursos;
create trigger cursos_proteger before delete on cursos for each row execute function proteger_curso();

-- Una asignatura del catálogo
create or replace function proteger_asignatura()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from clases c where c.asignatura_id = old.id and clase_tiene_datos(c.id)) then
    raise exception 'PROTEGIDO: La asignatura % ya tiene notas o asistencia en algún curso, por eso no se puede borrar.', old.nombre;
  end if;
  return old;
end;
$$;
drop trigger if exists asignaturas_proteger on asignaturas;
create trigger asignaturas_proteger before delete on asignaturas for each row execute function proteger_asignatura();

-- Un estudiante (su ficha)
create or replace function proteger_estudiante()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from notas where estudiante_id = old.id)
     or exists (select 1 from asistencia_novedades where estudiante_id = old.id)
     or exists (select 1 from justificaciones where estudiante_id = old.id) then
    raise exception 'PROTEGIDO: % % ya tiene notas o asistencia registradas, por eso su ficha no se puede borrar. Si ya no estudia aquí, márcalo como retirado.', old.apellidos, old.nombres;
  end if;
  return old;
end;
$$;
drop trigger if exists estudiantes_proteger on estudiantes;
create trigger estudiantes_proteger before delete on estudiantes for each row execute function proteger_estudiante();

grant execute on function clase_tiene_datos(uuid) to authenticated;
