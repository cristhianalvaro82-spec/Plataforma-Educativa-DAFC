-- =====================================================================
-- Notas · Número de insumos por trimestre (lo decide el administrador o
-- el Vicerrectorado; el docente no lo puede cambiar). Por defecto, 3.
-- Se puede ejecutar más de una vez sin dañar nada.
-- =====================================================================
alter table instituciones add column if not exists num_insumos smallint not null default 3
  check (num_insumos between 1 and 15);
