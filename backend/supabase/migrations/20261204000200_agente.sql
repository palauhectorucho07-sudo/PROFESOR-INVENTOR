-- Fase 3: agente local. El PC con Inventor coge trabajos de la tabla trabajos, los ejecuta y sube los resultados.
-- Todo con la sesion de la duena (RLS): nunca la clave de servicio.

-- ---------- Trabajos: salida en directo, resultado y solo scripts conocidos ----------
alter table public.trabajos
  add column salida text,                    -- final del registro (lo que se ve en directo)
  add column actualizado timestamptz,
  add column resultado jsonb,                -- p. ej. { "analisis_id": ..., "carpeta": ... }
  add constraint trabajos_script_conocido check (script in
    ('corregir', 'corregir_carpeta', 'corregir_ensamblaje', 'estudiar_carpeta', 'comparar_geometria', 'medir', 'pdf_a_png', 'recortar_cajetin', 'proyecto'));

create index trabajos_pendientes on public.trabajos (owner, creado) where estado = 'pendiente';

-- La web (fase 4) vera el progreso en directo
alter publication supabase_realtime add table public.trabajos;

-- ---------- Latido del PC ----------
-- Devuelve false si el PC esta revocado (el agente deja de trabajar)
create or replace function public.latido(p_dispositivo uuid, p_version text default null)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare v_ok boolean;
begin
  update public.dispositivos
     set ultimo_latido = now(), version_inventor = coalesce(p_version, version_inventor)
   where id = p_dispositivo
  returning not revocado into v_ok;
  return coalesce(v_ok, false);
end $$;

-- ---------- Coger el siguiente trabajo (uno por agente, sin pisarse) ----------
create or replace function public.coger_trabajo(p_dispositivo uuid)
returns setof public.trabajos language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if not public.latido(p_dispositivo) then return; end if;
  -- Trabajos de un PC que dejo de dar senales hace mas de 3 minutos: se reintentan (hasta 3 veces) o quedan interrumpidos
  update public.trabajos t
     set estado = case when t.intentos < 3 then 'pendiente'::public.estado_trabajo else 'interrumpido'::public.estado_trabajo end,
         dispositivo_id = null,
         error = 'El PC dejo de responder mientras lo hacia'
   where t.estado = 'en_curso'
     and t.dispositivo_id is distinct from p_dispositivo
     and not exists (select 1 from public.dispositivos d where d.id = t.dispositivo_id and d.ultimo_latido > now() - interval '3 minutes');
  select id into v_id from public.trabajos
   where estado = 'pendiente'
   order by creado
   limit 1
   for update skip locked;
  if v_id is null then return; end if;
  return query
    update public.trabajos
       set estado = 'en_curso', dispositivo_id = p_dispositivo, empezado = now(), actualizado = now(),
           intentos = intentos + 1, error = null, codigo = null, terminado = null
     where id = v_id
    returning *;
end $$;

-- ---------- Guardar un analisis de golpe (todo o nada) ----------
-- Quita todo lo que no sea letra o numero: 'CB-900 00.00.00.02' y 'CB_900_00_00_00_02' quedan iguales
create or replace function public.normalizar(t text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(lower(coalesce(t, '')), '[^a-z0-9]', '', 'g')
$$;

-- p = { proyecto, alumno?, entrega_id?, trabajo_id?, entrega: {origen_hash, nombre_archivo, inventario},
--       analisis?: {origen_hash, fecha, con_referencia, version_scripts, patrones, piezas_resumen},
--       piezas?: [...], ensamblajes?: [...] }
-- Si ya habia un analisis con la misma huella se sustituye, y las correcciones que lo usaban pasan al nuevo.
create or replace function public.subir_analisis(p jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_proy uuid; v_alumno uuid; v_ent uuid; v_an uuid; v_viejo uuid;
  a jsonb := p->'analisis';
begin
  if (select auth.uid()) is null then raise exception 'Hay que iniciar sesion'; end if;
  if coalesce(p->>'proyecto', '') = '' then raise exception 'Falta el proyecto'; end if;

  select id into v_proy from public.proyectos where nombre = p->>'proyecto';
  if v_proy is null then insert into public.proyectos (nombre) values (p->>'proyecto') returning id into v_proy; end if;

  if coalesce(p->>'alumno', '') <> '' then
    select id into v_alumno from public.alumnos where codigo = p->>'alumno';
    if v_alumno is null then insert into public.alumnos (codigo) values (p->>'alumno') returning id into v_alumno; end if;
  end if;

  v_ent := nullif(p->>'entrega_id', '')::uuid;
  if v_ent is null then
    insert into public.entregas (proyecto_id, alumno_id, origen_hash, nombre_archivo, inventario, recibida)
    values (v_proy, v_alumno, p->'entrega'->>'origen_hash', p->'entrega'->>'nombre_archivo', p->'entrega'->'inventario', now())
    on conflict (owner, origen_hash) do update
       set inventario = coalesce(excluded.inventario, public.entregas.inventario),
           alumno_id = coalesce(public.entregas.alumno_id, excluded.alumno_id)
    returning id into v_ent;
  end if;

  if a is null or jsonb_typeof(a) <> 'object' then
    return jsonb_build_object('entrega_id', v_ent);
  end if;

  select id into v_viejo from public.analisis where origen_hash = a->>'origen_hash';
  insert into public.analisis (entrega_id, trabajo_id, origen_hash, fecha, con_referencia, version_scripts, patrones, piezas_resumen)
  values (v_ent, nullif(p->>'trabajo_id', '')::uuid, coalesce(a->>'origen_hash', md5(random()::text)), (a->>'fecha')::timestamptz,
          (a->>'con_referencia')::boolean, a->>'version_scripts', a->'patrones', a->'piezas_resumen')
  on conflict (owner, origen_hash) do nothing
  returning id into v_an;
  if v_an is null then
    -- ya existia: se crea el nuevo con otra huella, se mueven las correcciones y se borra el viejo
    insert into public.analisis (entrega_id, trabajo_id, origen_hash, fecha, con_referencia, version_scripts, patrones, piezas_resumen)
    values (v_ent, nullif(p->>'trabajo_id', '')::uuid, 'tmp-' || gen_random_uuid(), (a->>'fecha')::timestamptz,
            (a->>'con_referencia')::boolean, a->>'version_scripts', a->'patrones', a->'piezas_resumen')
    returning id into v_an;
    update public.correcciones set analisis_id = v_an where analisis_id = v_viejo;
    delete from public.analisis where id = v_viejo;
    update public.analisis set origen_hash = a->>'origen_hash' where id = v_an;
  end if;

  insert into public.analisis_piezas (analisis_id, pieza_plano_id, archivo, part_number, descripcion, material, volumen_cm3, caja,
                                      n_operaciones, n_bocetos, nota_preliminar, iprops, arbol, avisos, geometria)
  select v_an,
         (select pp.id from public.piezas_plano pp
           where pp.proyecto_id = v_proy and length(public.normalizar(pp.numero)) >= 4
             and public.normalizar(coalesce(e->>'part_number', e->>'archivo')) like public.normalizar(pp.numero) || '%'
           order by length(public.normalizar(pp.numero)) desc limit 1),
         coalesce(e->>'archivo', '?'), e->>'part_number', e->>'descripcion', e->>'material', (e->>'volumen_cm3')::numeric, e->>'caja',
         (e->>'n_operaciones')::int, (e->>'n_bocetos')::int, (e->>'nota_preliminar')::numeric, e->'iprops', e->'arbol', e->'avisos', e->>'geometria'
    from jsonb_array_elements(coalesce(p->'piezas', '[]'::jsonb)) e;

  insert into public.analisis_ensamblajes (analisis_id, archivo, n_ocurrencias, n_restricciones, n_uniones, ocurrencias, informe)
  select v_an, coalesce(e->>'archivo', '?'), (e->>'n_ocurrencias')::int, (e->>'n_restricciones')::int, (e->>'n_uniones')::int, e->'ocurrencias', e->>'informe'
    from jsonb_array_elements(coalesce(p->'ensamblajes', '[]'::jsonb)) e;

  if nullif(p->>'trabajo_id', '') is not null then
    update public.trabajos set entrega_id = v_ent where id = (p->>'trabajo_id')::uuid and entrega_id is null;
  end if;

  return jsonb_build_object('entrega_id', v_ent, 'analisis_id', v_an);
end $$;

revoke execute on function public.latido(uuid, text) from public, anon;
revoke execute on function public.coger_trabajo(uuid) from public, anon;
revoke execute on function public.subir_analisis(jsonb) from public, anon;
revoke execute on function public.normalizar(text) from public, anon;
grant execute on function public.latido(uuid, text) to authenticated;
grant execute on function public.coger_trabajo(uuid) to authenticated;
grant execute on function public.subir_analisis(jsonb) to authenticated;
grant execute on function public.normalizar(text) to authenticated;
