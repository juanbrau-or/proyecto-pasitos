# Historial de iteraciones

El proyecto se desarrolló de forma incremental. Después de una primera versión con los módulos base (certificados digitales, firma GPG, expedientes cifrados, analítica, auditoría y control de acceso por roles), cada iteración incorporó la retroalimentación de la organización y de los profesores.

## Iteración 1: flujo de aprobación, carpetas y página pública

- Página de inicio pública con dos accesos: **Ingresar al sistema** y **Verificar un certificado**.
- Flujo de doble control para certificados: STAFF los crea como pendientes y ADMIN los firma.
- Carpetas para organizar los expedientes cifrados.
- Eliminación auditada de certificados y de expedientes cifrados.
- Integración de la firma GPG institucional en el flujo de certificados.

## Iteración 2: calificaciones y operaciones en lote

- Calificación en el certificado, validada entre 0 y 100.
- Emisión en lote mediante CSV.
- Botón **Seleccionar todo** para firmar varios certificados pendientes a la vez.
- Rechazo de certificados pendientes con motivo, registrado en auditoría.
- Tabla de expedientes más clara.

## Iteración 3: usuarios y transparencia del firmante

- La verificación pública muestra quién firmó el certificado.
- ADMIN puede crear usuarios y activarlos o desactivarlos desde `/dashboard/users`.
- Datos demo con varios usuarios por rol y base local regenerable.
- Documentación para consultar los usuarios existentes.

## Iteración 4: experiencia de verificación pública

- Página de verificación reorganizada: el estado del certificado se ve primero y la evidencia técnica queda en una sección desplegable de **Más información**.
- Vista previa del PDF en el navegador, sin tener que descargarlo.
- Correcciones en la verificación de firmas y en el envío de formularios con Server Actions.

## Iteración 5: robustez de la firma criptográfica

- Payload canónico versionado (`certificate-v2`) como fuente única de verdad, con serialización estable.
- Se guarda el payload exacto que se firmó, y la verificación usa ese mismo texto.
- Verificación inmediata después de firmar: un certificado solo queda como `SIGNED` si su firma se puede verificar.
- Herramientas de diagnóstico: `verify:certificate` y una prueba de humo (`smoke:signing`) que recorre los flujos de ADMIN (firma inmediata) y de STAFF a ADMIN (firma posterior).

## Iteración 6: explorador de expedientes, analítica, auditoría y privacidad

- La firma se concentró en los certificados y se retiró un módulo genérico de documentos que no aportaba al flujo de la organización.
- Explorador de expedientes con carpetas anidadas, ruta de navegación (breadcrumb), búsqueda y movimiento de archivos.
- Analítica con gráficas y periodos de tiempo configurables.
- Auditoría con gráficas agregadas y un detalle de eventos desplegable, visible solo para ADMIN.
- Regla contra certificados duplicados vigentes o pendientes por persona y curso, validada en el servidor; los duplicados dentro de un mismo CSV se detectan desde la previsualización.
- Aviso de privacidad público alineado con el marco mexicano de protección de datos personales.
- Modelo de certificado con nombre(s), apellidos, fecha de nacimiento, CURP, correo, curso y fechas, y un PDF institucional que no incluye datos sensibles.

## Iteración 7: búsqueda, folios y gestión de roles

- Ajuste automático de textos largos en el PDF.
- Búsqueda y paginación en el listado de certificados.
- Folios de verificación de 16 caracteres alfanuméricos.
- Confirmación explícita antes de eliminar un certificado.
- Gráficas de certificados por curso y de resultado por curso, con leyendas legibles.
- ADMIN puede cambiar el rol de un usuario, sin dejar el sistema sin administradores activos.
- Textos de la interfaz más simples y correcciones de ortografía.
- En la verificación pública solo se ofrece **Ver PDF**; la descarga queda en la plataforma interna.

## Iteración 8: refinamientos visuales

- Barra de filtros de tiempo sin traslapes.
- Leyendas de gráficas con formato legible.
- Flujo de eliminación de certificados en dos pasos (casilla de confirmación y modal final con semántica ARIA de diálogo).
- Corrección del marco del PDF.

## Iteración 9: tabla de certificados, barra lateral y CSV

- Listado de certificados más limpio: folio con más espacio y una columna de fechas simplificada.
- Barra lateral colapsable; la preferencia se guarda en el navegador.
- Plantilla CSV descargable, solo con encabezados, y un CSV demo con datos ficticios.
- La fila de encabezados del CSV se detecta e ignora automáticamente.

## Iteración 10: validaciones completas y errores controlados

- Validación completa de cada campo: nombre(s), apellidos, fecha de nacimiento, CURP, correo, curso, fechas, calificación y resultado.
- El servidor asigna automáticamente la fecha de emisión.
- Observaciones internas opcionales, visibles solo para ADMIN y STAFF.
- Formato CSV oficial actualizado.
- Emisión en lote atómica: si alguna fila falla, no se crea ningún certificado y los errores se muestran por fila.
- Mensajes de error claros para duplicados, tanto en la emisión individual como en lote.
