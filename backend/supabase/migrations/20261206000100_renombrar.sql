-- Poder cambiar desde la web el nombre de una clase o de un proyecto sin que la siguiente importacion lo deshaga.
-- "clave" guarda el nombre que tiene en el PC (la carpeta); "nombre" es el que se ve en la web y se puede cambiar.
-- Los datos que ya hay se quedan igual: la clave de cada fila es su nombre actual.

alter table public.proyectos add column if not exists clave text;
alter table public.grupos add column if not exists clave text;
update public.proyectos set clave = nombre where clave is null;
update public.grupos set clave = nombre where clave is null;
alter table public.proyectos alter column clave set not null;
alter table public.grupos alter column clave set not null;
create unique index if not exists proyectos_owner_clave_idx on public.proyectos (owner, clave);
create unique index if not exists grupos_owner_clave_idx on public.grupos (owner, clave);

-- Si algo crea una fila sin clave (versiones antiguas del importador), la clave es su nombre.
create or replace function public.poner_clave()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.clave := coalesce(nullif(new.clave, ''), new.nombre);
  return new;
end $$;
revoke execute on function public.poner_clave() from public, anon, authenticated;
create trigger proyectos_poner_clave before insert on public.proyectos for each row execute function public.poner_clave();
create trigger grupos_poner_clave before insert on public.grupos for each row execute function public.poner_clave();

-- La subida de analisis busca el proyecto por su clave.
create or replace function public.subir_analisis(p jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_proy uuid; v_alumno uuid; v_ent uuid; v_an uuid; v_viejo uuid;
  a jsonb := p->'analisis';
begin
  if (select auth.uid()) is null then raise exception 'Hay que iniciar sesion'; end if;
  if coalesce(p->>'proyecto', '') = '' then raise exception 'Falta el proyecto'; end if;

  -- el proyecto se busca por su clave (el nombre que tiene en el PC): el nombre que se ve en la web se puede cambiar
  select id into v_proy from public.proyectos where clave = p->>'proyecto';
  if v_proy is null then insert into public.proyectos (nombre, clave) values (p->>'proyecto', p->>'proyecto') returning id into v_proy; end if;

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
