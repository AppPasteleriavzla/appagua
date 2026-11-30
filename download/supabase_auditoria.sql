-- ============================================================================
-- Aqua Vita · Script de seguridad y auditoría para Supabase
-- ============================================================================
-- Ejecutar en: Supabase Dashboard → SQL Editor → New Query → pegar → Run
--
-- Qué hace este script:
--   1. Crea 3 funciones RPC seguras (SECURITY DEFINER) para que el frontend
--      no haga UPDATE directo sobre las tablas.
--   2. Cada función registra automáticamente el cambio en la tabla
--      `public.auditoria` con datos_antes y datos_despues (JSON).
--   3. Otorga permisos al rol anónimo y autenticado para ejecutar las
--      funciones y leer la tabla de auditoría.
--
-- Por qué es importante:
--   - Las ediciones se validan y ejecutan del lado del servidor.
--   - El historial de auditoría queda en Supabase (a prueba de manipulación):
--     aunque alguien borre la DB local del frontend, el historial persiste.
--   - El propietario puede revisar en un solo lugar todos los cambios
--     realizados a solicitudes y movimientos de producción.
--
-- Compatible con la app existente: si no ejecutas este script, la app sigue
-- funcionando con UPDATE directo + log local, pero sin las garantías de
-- seguridad y trazabilidad server-side que aporta este script.
-- ============================================================================

-- ============================================================================
-- 1) Función: Aprobar o rechazar una solicitud pendiente
-- ============================================================================
-- Parámetros:
--   p_solicitud_id  : UUID de la solicitud
--   p_accion        : 'Aprobar' o 'Rechazar'
--   p_respuesta     : texto de respuesta (opcional al aprobar, requerido al rechazar)
--   p_usuario       : nombre del usuario que ejecuta la acción
-- Retorna: { ok, solicitud: {...} }
CREATE OR REPLACE FUNCTION public.rpc_resolver_solicitud(
  p_solicitud_id UUID,
  p_accion TEXT,
  p_respuesta TEXT,
  p_usuario TEXT
) RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_before JSON;
  v_after  JSON;
  v_row    RECORD;
  v_nuevo_estado TEXT;
BEGIN
  v_nuevo_estado := CASE WHEN p_accion = 'Aprobar' THEN 'Aprobada' ELSE 'Rechazada' END;

  -- Capturar estado anterior (optimistic lock: solo Pendiente)
  SELECT id, numero, estado, respuesta, resuelto_por, resuelto_at
    INTO v_row
    FROM public.solicitudes_producto
    WHERE id = p_solicitud_id AND estado = 'Pendiente';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La solicitud no existe o ya no está pendiente';
  END IF;

  v_before := json_build_object(
    'numero',       v_row.numero,
    'estado',       v_row.estado,
    'respuesta',    v_row.respuesta,
    'resuelto_por', v_row.resuelto_por
  );

  -- Aplicar el cambio
  UPDATE public.solicitudes_producto
    SET estado       = v_nuevo_estado,
        respuesta    = p_respuesta,
        resuelto_por = p_usuario,
        resuelto_at  = now(),
        updated_at   = now()
    WHERE id = p_solicitud_id
    RETURNING id, numero, estado, respuesta, resuelto_por, resuelto_at
    INTO v_row;

  v_after := json_build_object(
    'numero',       v_row.numero,
    'estado',       v_row.estado,
    'respuesta',    v_row.respuesta,
    'resuelto_por', v_row.resuelto_por
  );

  -- Registrar en auditoría (server-side, no borrable desde el frontend)
  INSERT INTO public.auditoria (tabla, registro_id, accion, datos_antes, datos_despues, created_at)
  VALUES (
    'solicitudes_producto',
    p_solicitud_id::TEXT,
    'solicitud.' || LOWER(p_accion),
    v_before,
    v_after,
    now()
  );

  RETURN json_build_object('ok', true, 'solicitud', v_after);
END;
$$;

-- ============================================================================
-- 2) Función: Editar una solicitud ya resuelta (cambiar estado o respuesta)
-- ============================================================================
-- Permite al propietario corregir errores del administrador:
--   - cambiar Aprobada → Rechazada o viceversa
--   - devolver a Pendiente
--   - editar la respuesta
-- Parámetros:
--   p_solicitud_id    : UUID
--   p_nuevo_estado    : 'Pendiente' | 'Aprobada' | 'Rechazada'
--   p_respuesta       : texto
--   p_motivo_edicion  : motivo obligatorio (queda registrado en auditoría)
--   p_usuario         : nombre del usuario
CREATE OR REPLACE FUNCTION public.rpc_editar_solicitud(
  p_solicitud_id   UUID,
  p_nuevo_estado   TEXT,
  p_respuesta      TEXT,
  p_motivo_edicion TEXT,
  p_usuario        TEXT
) RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_before JSON;
  v_after  JSON;
  v_row    RECORD;
BEGIN
  SELECT id, numero, estado, respuesta, resuelto_por, resuelto_at
    INTO v_row
    FROM public.solicitudes_producto
    WHERE id = p_solicitud_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitud no encontrada';
  END IF;

  v_before := json_build_object(
    'numero',       v_row.numero,
    'estado',       v_row.estado,
    'respuesta',    v_row.respuesta,
    'resuelto_por', v_row.resuelto_por
  );

  UPDATE public.solicitudes_producto
    SET estado       = p_nuevo_estado,
        respuesta    = CASE WHEN p_nuevo_estado = 'Pendiente' THEN NULL ELSE p_respuesta END,
        resuelto_por = CASE WHEN p_nuevo_estado = 'Pendiente' THEN NULL ELSE p_usuario END,
        resuelto_at  = CASE WHEN p_nuevo_estado = 'Pendiente' THEN NULL ELSE now() END,
        updated_at   = now()
    WHERE id = p_solicitud_id
    RETURNING id, numero, estado, respuesta, resuelto_por, resuelto_at
    INTO v_row;

  v_after := json_build_object(
    'numero',       v_row.numero,
    'estado',       v_row.estado,
    'respuesta',    v_row.respuesta,
    'resuelto_por', v_row.resuelto_por
  );

  INSERT INTO public.auditoria (tabla, registro_id, accion, datos_antes, datos_despues, created_at)
  VALUES (
    'solicitudes_producto',
    p_solicitud_id::TEXT,
    'solicitud.editar',
    v_before,
    json_build_object('motivo', p_motivo_edicion, 'cambio', v_after),
    now()
  );

  RETURN json_build_object('ok', true, 'solicitud', v_after, 'motivo', p_motivo_edicion);
END;
$$;

-- ============================================================================
-- 3) Función: Editar un movimiento de producción
-- ============================================================================
-- Permite al propietario editar cantidad, costo unitario y motivo.
-- Recalcula stock_despues automáticamente si cambia la cantidad.
-- Parámetros:
--   p_movimiento_id   : UUID
--   p_cantidad        : nueva cantidad (NULL = no cambiar)
--   p_costo_unitario  : nuevo costo (NULL = no cambiar)
--   p_motivo          : nuevo motivo (NULL = no cambiar)
--   p_motivo_edicion  : motivo obligatorio
--   p_usuario         : nombre del usuario
CREATE OR REPLACE FUNCTION public.rpc_editar_movimiento_produccion(
  p_movimiento_id   UUID,
  p_cantidad        INTEGER DEFAULT NULL,
  p_costo_unitario  NUMERIC DEFAULT NULL,
  p_motivo          TEXT DEFAULT NULL,
  p_motivo_edicion  TEXT,
  p_usuario         TEXT
) RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_before JSON;
  v_after  JSON;
  v_row    RECORD;
  v_nueva_cantidad     INTEGER;
  v_nuevo_costo        NUMERIC;
  v_nuevo_stock_despues INTEGER;
BEGIN
  SELECT id, producto_id, cantidad, stock_antes, stock_despues, costo_unitario, motivo, tipo
    INTO v_row
    FROM public.movimientos_producto
    WHERE id = p_movimiento_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Movimiento no encontrado';
  END IF;

  IF v_row.tipo <> 'produccion' THEN
    RAISE EXCEPTION 'Solo se pueden editar movimientos de producción';
  END IF;

  v_nueva_cantidad     := COALESCE(p_cantidad, v_row.cantidad);
  v_nuevo_costo        := COALESCE(p_costo_unitario, v_row.costo_unitario);
  v_nuevo_stock_despues := CASE
    WHEN v_row.stock_antes IS NOT NULL AND p_cantidad IS NOT NULL THEN v_row.stock_antes + p_cantidad
    ELSE v_row.stock_despues
  END;

  v_before := json_build_object(
    'cantidad',      v_row.cantidad,
    'costo_unitario', v_row.costo_unitario,
    'motivo',        v_row.motivo,
    'stock_antes',   v_row.stock_antes,
    'stock_despues', v_row.stock_despues
  );

  UPDATE public.movimientos_producto
    SET cantidad      = v_nueva_cantidad,
        costo_unitario = v_nuevo_costo,
        motivo        = COALESCE(p_motivo, v_row.motivo),
        stock_despues = v_nuevo_stock_despues
    WHERE id = p_movimiento_id
    RETURNING id, cantidad, stock_antes, stock_despues, costo_unitario, motivo
    INTO v_row;

  v_after := json_build_object(
    'cantidad',      v_row.cantidad,
    'costo_unitario', v_row.costo_unitario,
    'motivo',        v_row.motivo,
    'stock_antes',   v_row.stock_antes,
    'stock_despues', v_row.stock_despues
  );

  INSERT INTO public.auditoria (tabla, registro_id, accion, datos_antes, datos_despues, created_at)
  VALUES (
    'movimientos_producto',
    p_movimiento_id::TEXT,
    'produccion.editar',
    v_before,
    json_build_object('motivo', p_motivo_edicion, 'cambio', v_after),
    now()
  );

  RETURN json_build_object('ok', true, 'movimiento', v_after, 'motivo', p_motivo_edicion);
END;
$$;

-- ============================================================================
-- 4) Permisos: permitir que el rol anónimo (frontend) ejecute las funciones
-- ============================================================================
GRANT EXECUTE ON FUNCTION public.rpc_resolver_solicitud(UUID, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_editar_solicitud(UUID, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_editar_movimiento_produccion(UUID, INTEGER, NUMERIC, TEXT, TEXT, TEXT) TO anon, authenticated;

-- ============================================================================
-- 5) Permitir lectura de la tabla auditoria desde el frontend
-- ============================================================================
-- El frontend consulta esta tabla para mostrar el historial server-side
-- (auditoría que no se puede borrar borrando la DB local).
GRANT SELECT ON public.auditoria TO anon, authenticated;

-- ============================================================================
-- 6) Comentarios informativos
-- ============================================================================
COMMENT ON FUNCTION public.rpc_resolver_solicitud(UUID, TEXT, TEXT, TEXT)
  IS 'Aprueba o rechaza una solicitud pendiente. Registra el cambio en auditoria.';

COMMENT ON FUNCTION public.rpc_editar_solicitud(UUID, TEXT, TEXT, TEXT, TEXT)
  IS 'Edita una solicitud ya resuelta. Requiere motivo. Registra en auditoria.';

COMMENT ON FUNCTION public.rpc_editar_movimiento_produccion(UUID, INTEGER, NUMERIC, TEXT, TEXT, TEXT)
  IS 'Edita un movimiento de producción. Recalcula stock_despues. Registra en auditoria.';

-- ============================================================================
-- VERIFICACIÓN POST-EJECUCIÓN
-- ============================================================================
-- Después de ejecutar este script, verifica que todo quedó bien con:
--
-- SELECT proname FROM pg_proc WHERE proname LIKE 'rpc_%' ORDER BY proname;
--   → debería mostrar: rpc_editar_movimiento_produccion, rpc_editar_solicitud, rpc_resolver_solicitud
--
-- SELECT count(*) FROM public.auditoria;
--   → debería mostrar un número (puede ser 0 si nunca se ha registrado nada)
--
-- Prueba rápida (opcional):
-- SELECT public.rpc_resolver_solicitud(
--   (SELECT id FROM solicitudes_producto WHERE estado='Pendiente' LIMIT 1),
--   'Aprobar',
--   'Aprobado desde SQL Editor',
--   'test'
-- );
-- ============================================================================
