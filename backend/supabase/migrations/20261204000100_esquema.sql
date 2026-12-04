-- PROFESOR INVENTOR - esquema de la base de datos (fase 2).
-- Cada fila es de una profesora (columna owner) y solo ella la ve o la cambia: RLS en todas las tablas.
-- Los alumnos se guardan con un codigo (A001, A002...). La lista codigo -> nombre se queda en el PC de la profesora.

-- ---------- Tipos ----------
create type public.gravedad as enum ('grave', 'medio', 'leve');
create type public.estado_trabajo as enum ('pendiente', 'en_curso', 'ok', 'error', 'cancelado', 'interrumpido');
create type public.estado_correccion as enum ('borrador', 'revisada', 'entregada', 'superada');
create type public.tipo_archivo as enum ('rubrica', 'plano', 'plano_png', 'referencia', 'otro');

-- ---------- Usuarias y equipos ----------
create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text,
  rol text not null default 'profesora' check (rol in ('profesora', 'admin')),
  creado timestamptz not null default now()
);

create table public.dispositivos (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null,
  version_inventor text,
  token_hash text,                       -- huella del token del agente local (fase 3); nunca el token
  ultimo_latido timestamptz,
  revocado boolean not null default false,
  creado timestamptz not null default now()
);

-- ---------- Proyecto ----------
create table public.proyectos (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null,
  se_reconoce_por text,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  unique (owner, nombre)
);

create table public.proyecto_archivos (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  proyecto_id uuid not null references public.proyectos (id) on delete cascade,
  tipo public.tipo_archivo not null,
  ruta_almacen text not null,            -- <owner>/<proyecto>/... dentro del almacen "proyectos"
  nombre text not null,
  sha256 text,
  hoja integer,
  bytes bigint,
  creado timestamptz not null default now()
);

create table public.rubrica_apartados (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  proyecto_id uuid not null references public.proyectos (id) on delete cascade,
  orden integer not null default 0,
  apartado text not null,
  que_mide text,
  puntos numeric(6, 2),
  reparto text
);

create table public.rubrica_gravedades (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  proyecto_id uuid not null references public.proyectos (id) on delete cascade,
  apartado_id uuid references public.rubrica_apartados (id) on delete set null,
  tipo_fallo text not null,
  gravedad public.gravedad not null,
  resta text
);

create table public.piezas_plano (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  proyecto_id uuid not null references public.proyectos (id) on delete cascade,
  orden integer not null default 0,
  numero text not null,                  -- n.o del plano o posicion ("CB-900 01.00.00.03", "02.00 pos.4")
  denominacion text,
  cantidad text,                         -- texto: el plano a veces dice "1 + 1" o "2 (+2 en ...)"
  material text,
  norma text,
  hoja text,
  operaciones text,                      -- de medidas.md: operaciones que pide el plano
  volumen_referencia text,
  notas text
);

create table public.cotas_plano (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pieza_plano_id uuid not null references public.piezas_plano (id) on delete cascade,
  orden integer not null default 0,
  cota text not null,
  valor text,
  que_mide text,
  donde text,
  duda boolean not null default false
);

create table public.iprops_esperadas (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  proyecto_id uuid not null references public.proyectos (id) on delete cascade,
  propiedad text not null,
  valor_esperado text,
  fuente text
);

-- Criterios de la profesora: generales (proyecto_id nulo) o de un proyecto. Incluye "lo que la rubrica no aclara".
create table public.criterios (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  proyecto_id uuid references public.proyectos (id) on delete cascade,
  orden integer not null default 0,
  fecha date,
  texto text not null,
  aplica_a text
);

-- Errores aprendidos: generales (sin proyecto), de un proyecto o de una pieza del plano
create table public.catalogo_errores (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  proyecto_id uuid references public.proyectos (id) on delete cascade,
  pieza_plano_id uuid references public.piezas_plano (id) on delete set null,
  pieza text,                            -- pieza tal como la nombra el catalogo, si no se ha podido enlazar
  orden integer not null default 0,
  error text not null,
  como_se_ve text,
  como_arreglar text,
  gravedad_habitual public.gravedad,
  apartado text,
  veces_previas integer not null default 0,   -- las "Veces" que traia el .md; a partir de ahora se cuentan en fallos
  ultimo_previo text
);

-- ---------- Alumnos y entregas ----------
create table public.grupos (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null,
  curso text,
  unique (owner, nombre)
);

create table public.alumnos (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  grupo_id uuid references public.grupos (id) on delete set null,
  codigo text not null,                  -- A001, A002...: sin nombre en la nube
  creado timestamptz not null default now(),
  unique (owner, codigo)
);

create table public.entregas (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  proyecto_id uuid not null references public.proyectos (id) on delete cascade,
  alumno_id uuid references public.alumnos (id) on delete set null,
  origen_hash text not null,             -- huella de la ruta original: identifica la entrega sin guardar la ruta
  nombre_archivo text,                   -- solo el nombre, con el alumno ya cambiado por su codigo
  ruta_almacen text,                     -- en el almacen "entregas" (cuando se suba el .zip)
  sha256 text,
  recibida timestamptz,
  inventario jsonb,
  creado timestamptz not null default now(),
  unique (owner, origen_hash)
);

-- ---------- Ejecucion ----------
create table public.trabajos (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dispositivo_id uuid references public.dispositivos (id) on delete set null,
  entrega_id uuid references public.entregas (id) on delete set null,
  script text not null,
  titulo text,
  parametros jsonb not null default '{}'::jsonb,
  estado public.estado_trabajo not null default 'pendiente',
  intentos integer not null default 0,
  codigo integer,
  error text,
  ruta_log text,
  creado timestamptz not null default now(),
  empezado timestamptz,
  terminado timestamptz
);

create table public.analisis (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entrega_id uuid not null references public.entregas (id) on delete cascade,
  trabajo_id uuid references public.trabajos (id) on delete set null,
  origen_hash text not null,             -- huella de la carpeta de resultados de la que salio
  fecha timestamptz,
  con_referencia boolean,
  version_scripts text,
  patrones jsonb,
  piezas_resumen jsonb,                  -- la tabla de piezas de RESUMEN.md
  creado timestamptz not null default now(),
  unique (owner, origen_hash)
);

create table public.analisis_piezas (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  analisis_id uuid not null references public.analisis (id) on delete cascade,
  pieza_plano_id uuid references public.piezas_plano (id) on delete set null,
  archivo text not null,
  part_number text,
  descripcion text,
  material text,
  volumen_cm3 numeric(14, 3),
  caja text,
  n_operaciones integer,
  n_bocetos integer,
  nota_preliminar numeric(4, 2),
  iprops jsonb,
  arbol jsonb,
  avisos jsonb,
  geometria text
);

create table public.analisis_ensamblajes (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  analisis_id uuid not null references public.analisis (id) on delete cascade,
  archivo text not null,
  n_ocurrencias integer,
  n_restricciones integer,
  n_uniones integer,
  ocurrencias jsonb,
  informe text
);

-- ---------- Correccion final ----------
create table public.correcciones (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entrega_id uuid not null references public.entregas (id) on delete cascade,
  analisis_id uuid references public.analisis (id) on delete set null,
  sustituye_a uuid references public.correcciones (id) on delete set null,
  origen_hash text not null,
  version integer not null default 1,
  estado public.estado_correccion not null default 'borrador',
  fecha date,
  nota numeric(4, 2) check (nota is null or nota between 0 and 10),
  nota_texto text,                       -- "sin nota (no hay rubrica)" y similares
  graves integer not null default 0,
  medios integer not null default 0,
  leves integer not null default 0,
  dudas integer not null default 0,
  resumen text,
  documento_md text,
  creado timestamptz not null default now(),
  unique (owner, origen_hash)
);

create table public.fallos (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  correccion_id uuid not null references public.correcciones (id) on delete cascade,
  pieza_plano_id uuid references public.piezas_plano (id) on delete set null,
  catalogo_error_id uuid references public.catalogo_errores (id) on delete set null,
  pieza text,
  gravedad public.gravedad not null,
  titulo text not null,
  explicacion text,
  donde_ver text,
  como_arreglar text,
  prueba text,
  se_repite boolean not null default false,
  descartado boolean not null default false,
  motivo_descarte text,
  creado timestamptz not null default now()
);

-- ---------- Registro de cambios ----------
create table public.auditoria (
  id bigint generated always as identity primary key,
  owner uuid not null references auth.users (id) on delete cascade,
  quien uuid,
  cuando timestamptz not null default now(),
  tabla text not null,
  fila uuid,
  accion text not null,
  antes jsonb,
  despues jsonb
);

-- ---------- Indices (claves ajenas y owner) ----------
create index on public.dispositivos (owner);
create index on public.proyecto_archivos (proyecto_id);
create index on public.proyecto_archivos (owner);
create index on public.rubrica_apartados (proyecto_id);
create index on public.rubrica_apartados (owner);
create index on public.rubrica_gravedades (proyecto_id);
create index on public.rubrica_gravedades (apartado_id);
create index on public.rubrica_gravedades (owner);
create index on public.piezas_plano (proyecto_id);
create index on public.piezas_plano (owner);
create index on public.cotas_plano (pieza_plano_id);
create index on public.cotas_plano (owner);
create index on public.iprops_esperadas (proyecto_id);
create index on public.iprops_esperadas (owner);
create index on public.criterios (proyecto_id);
create index on public.criterios (owner);
create index on public.catalogo_errores (proyecto_id);
create index on public.catalogo_errores (pieza_plano_id);
create index on public.catalogo_errores (owner);
create index on public.alumnos (grupo_id);
create index on public.entregas (proyecto_id);
create index on public.entregas (alumno_id);
create index on public.trabajos (owner, estado, creado);
create index on public.trabajos (dispositivo_id);
create index on public.trabajos (entrega_id);
create index on public.analisis (entrega_id);
create index on public.analisis (trabajo_id);
create index on public.analisis_piezas (analisis_id);
create index on public.analisis_piezas (pieza_plano_id);
create index on public.analisis_piezas (owner);
create index on public.analisis_ensamblajes (analisis_id);
create index on public.analisis_ensamblajes (owner);
create index on public.correcciones (entrega_id);
create index on public.correcciones (analisis_id);
create index on public.correcciones (sustituye_a);
create index on public.fallos (correccion_id);
create index on public.fallos (pieza_plano_id);
create index on public.fallos (catalogo_error_id);
create index on public.fallos (owner);
create index on public.auditoria (owner, cuando);

-- ---------- Funciones y disparadores ----------
-- Perfil automatico al crear una usuaria
create function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.crear_perfil() from public, anon, authenticated;
create trigger crear_perfil after insert on auth.users for each row execute function public.crear_perfil();

create function public.tocar_actualizado() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.actualizado := now();
  return new;
end $$;
create trigger proyectos_actualizado before update on public.proyectos for each row execute function public.tocar_actualizado();

-- Registro de cambios y borrados en lo que importa (notas, fallos, alumnos, entregas)
create function public.auditar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.auditoria (owner, quien, tabla, fila, accion, antes)
    values (old.owner, auth.uid(), tg_table_name, old.id, tg_op, to_jsonb(old));
    return old;
  end if;
  insert into public.auditoria (owner, quien, tabla, fila, accion, antes, despues)
  values (new.owner, auth.uid(), tg_table_name, new.id, tg_op, to_jsonb(old), to_jsonb(new));
  return new;
end $$;
revoke execute on function public.auditar() from public, anon, authenticated;
create trigger auditar_correcciones after update or delete on public.correcciones for each row execute function public.auditar();
create trigger auditar_fallos after update or delete on public.fallos for each row execute function public.auditar();
create trigger auditar_alumnos after update or delete on public.alumnos for each row execute function public.auditar();
create trigger auditar_entregas after update or delete on public.entregas for each row execute function public.auditar();

-- ---------- Seguridad por filas (RLS) ----------
alter table public.perfiles enable row level security;
create policy "perfil propio: ver" on public.perfiles for select to authenticated using (id = (select auth.uid()));
create policy "perfil propio: cambiar" on public.perfiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()) and rol = 'profesora');

do $$
declare t text;
begin
  foreach t in array array['dispositivos', 'proyectos', 'proyecto_archivos', 'rubrica_apartados', 'rubrica_gravedades',
    'piezas_plano', 'cotas_plano', 'iprops_esperadas', 'criterios', 'catalogo_errores', 'grupos', 'alumnos', 'entregas',
    'trabajos', 'analisis', 'analisis_piezas', 'analisis_ensamblajes', 'correcciones', 'fallos']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "solo la duena" on public.%I for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()))', t);
  end loop;
end $$;

alter table public.auditoria enable row level security;
create policy "registro propio: ver" on public.auditoria for select to authenticated using (owner = (select auth.uid()));

-- Nadie sin sesion toca nada
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke insert, update, delete on public.auditoria from authenticated;

-- ---------- Vistas (respetan la RLS de quien consulta) ----------
create view public.historial with (security_invoker = true) as
select c.fecha, p.nombre as proyecto, a.codigo as alumno, g.nombre as grupo, c.version, c.estado,
       c.nota, c.nota_texto, c.graves, c.medios, c.leves, c.dudas, c.id as correccion_id
from public.correcciones c
join public.entregas e on e.id = c.entrega_id
join public.proyectos p on p.id = e.proyecto_id
left join public.alumnos a on a.id = e.alumno_id
left join public.grupos g on g.id = a.grupo_id;

create view public.errores_frecuentes with (security_invoker = true) as
select ce.id, ce.proyecto_id, ce.pieza, ce.error, ce.gravedad_habitual,
       ce.veces_previas + count(f.id) filter (where not f.descartado) as veces
from public.catalogo_errores ce
left join public.fallos f on f.catalogo_error_id = ce.id
group by ce.id;
revoke all on public.historial, public.errores_frecuentes from anon;

-- ---------- Almacenes de archivos (privados; cada una solo en su carpeta <owner>/...) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('proyectos', 'proyectos', false, 52428800),
       ('entregas', 'entregas', false, 52428800),
       ('resultados', 'resultados', false, 52428800)
on conflict (id) do nothing;

create policy "archivos propios: ver" on storage.objects for select to authenticated
  using (bucket_id in ('proyectos', 'entregas', 'resultados') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "archivos propios: subir" on storage.objects for insert to authenticated
  with check (bucket_id in ('proyectos', 'entregas', 'resultados') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "archivos propios: cambiar" on storage.objects for update to authenticated
  using (bucket_id in ('proyectos', 'entregas', 'resultados') and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id in ('proyectos', 'entregas', 'resultados') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "archivos propios: borrar" on storage.objects for delete to authenticated
  using (bucket_id in ('proyectos', 'entregas', 'resultados') and (storage.foldername(name))[1] = (select auth.uid())::text);
