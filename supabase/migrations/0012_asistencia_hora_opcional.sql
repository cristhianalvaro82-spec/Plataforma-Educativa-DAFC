-- =====================================================================
-- Asistencia: la hora de clase pasa a ser opcional.
-- hora = 0 significa "clase registrada sin indicar la hora".
-- Se puede ejecutar más de una vez sin dañar nada.
-- =====================================================================
alter table asistencia_registros drop constraint if exists asistencia_registros_hora_check;
alter table asistencia_registros add constraint asistencia_registros_hora_check check (hora between 0 and 12);
