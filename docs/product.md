# Producto Pasitos

La plataforma interna de Pasitos centraliza procesos administrativos sensibles para una organización pequeña:

- emisión y verificación pública de certificados digitales;
- firma criptográfica institucional de certificados;
- expedientes seguros cifrados con explorador de carpetas anidadas;
- analítica operativa agregada con gráficas;
- auditoría visual y detalle filtrable;
- autenticación y control de acceso por roles.

El módulo separado de documentos institucionales fue retirado. El servicio GPG se conserva porque sigue firmando certificados.

## Módulos

- **Resumen:** indicadores rápidos y eventos recientes con leyendas humanas.
- **Certificados:** emisión individual y en lote con nombre(s), apellidos, fecha de nacimiento, CURP, correo, curso, fecha de inicio del curso, vencimiento opcional del certificado, calificación, resultado y observaciones internas opcionales. La fecha de emisión se asigna automáticamente en servidor. Incluye buscador, paginación, selector de registros por página, plantilla CSV descargable y CSV demo documentado.
- **Expedientes seguros:** explorador de archivos con carpeta raíz, subcarpetas, breadcrumb, búsqueda, filtros, carga cifrada, movimiento y eliminación segura.
- **Analítica:** métricas y gráficas agregadas por periodo flexible en días, meses o años. Incluye certificados por estado, certificados por curso, resultado por curso, resultados, calificaciones por rango y series de tiempo con leyendas humanas.
- **Auditoría:** gráficas por estado, acción, recurso y tiempo; detalle completo colapsado con filtros, solo para ADMIN.
- **Usuarios:** administración de usuarios internos por ADMIN en `/dashboard/users`, incluyendo creación, activación, desactivación y actualización de roles.
- **Aviso de privacidad:** ruta pública `/aviso-de-privacidad`.

La barra lateral del dashboard puede colapsarse para dar más espacio horizontal a tablas, gráficas y expedientes. En estado colapsado conserva iconos, `title` accesible en enlaces y resaltado de sección activa; la preferencia se guarda en `localStorage`.

## Certificados y privacidad

Los certificados guardan datos internos suficientes para trazabilidad e integridad criptográfica. El payload GPG protege el registro completo, incluyendo datos sensibles o de cuidado especial.

Los folios nuevos son códigos alfanuméricos de 16 caracteres, sin prefijo `cert_` y sin guiones bajos.

La verificación pública y el PDF muestran solo:

- nombre completo;
- curso;
- resultado;
- calificación;
- fecha de emisión;
- inicio del curso;
- vencimiento del certificado si aplica;
- folio de verificación;
- QR o URL;
- evidencia técnica no sensible.

No muestran CURP, fecha de nacimiento, correo electrónico, observaciones ni payload canónico completo. En `/verify/[id]` solo se muestra la acción **Ver PDF**; la descarga directa queda disponible desde el visor del navegador. En la sección interna de certificados se conservan **Ver PDF** y **Descargar PDF**. ADMIN y STAFF pueden consultar las observaciones desde el detalle interno del listado; LECTOR no las ve.

La eliminación interna de certificados es solo para ADMIN. Requiere marcar una única casilla de confirmación y después aceptar una advertencia final en modal; la eliminación sigue siendo soft delete y queda auditada. Los certificados firmados deben revocarse antes de eliminarse.

En el listado interno principal de certificados no se muestra la columna **Huella**. La columna **Fechas** se limita a emisión y vencimiento del certificado; la fecha de inicio del curso queda disponible en el detalle interno, PDF y payload.

## CSV de certificados

El formato oficial de carga masiva usa encabezados:

```csv
nombres,apellidos,fechaNacimiento,curp,email,curso,fechaInicio,fechaVencimiento,calificacion,resultado,observaciones
```

Las fechas usan `YYYY-MM-DD`, la calificación debe estar entre 0 y 100 con máximo 2 decimales, y `resultado` acepta `ACREDITADO`, `NO_ACREDITADO` o `PENDIENTE`. `fechaVencimiento` puede quedar vacía. `observaciones` puede quedar vacía, debe ser breve y no debe contener comas en CSV. La fila de encabezados se ignora automáticamente en cliente y servidor. Si un CSV viejo trae `fechaEmision`, se ignora con advertencia no bloqueante.

Las validaciones de emisión revisan nombre(s), apellidos, fecha de nacimiento no futura ni anterior a 1900, CURP mexicana de 18 caracteres, email, curso, fecha de inicio, vencimiento posterior o igual al inicio, calificación y resultado. Los errores esperados se muestran en el formulario o por fila en lote, sin pantalla runtime de Next.

La plantilla pública descargable está en `/demo/plantilla-certificados.csv` y contiene solo encabezados. Para demostración existe `docs/demo/certificados-demo.csv` con registros ficticios; no debe reemplazarse por datos reales de personas.

## Duplicados

No se permite crear un certificado vigente o pendiente para la misma persona y el mismo curso. La regla usa CURP + curso y, como respaldo, nombre(s) + apellidos + fecha de nacimiento + curso. Certificados vencidos, rechazados, revocados o eliminados no bloquean una nueva emisión.

## Datos demo

El seed crea tres usuarios por rol:

- ADMIN: `admin1@pasitos.local`, `admin2@pasitos.local`, `admin3@pasitos.local`
- STAFF: `staff1@pasitos.local`, `staff2@pasitos.local`, `staff3@pasitos.local`
- LECTOR: `lector1@pasitos.local`, `lector2@pasitos.local`, `lector3@pasitos.local`

También crea certificados vigentes, vencidos, pendientes, rechazados y revocados; cursos con distintos volúmenes; certificados recientes y antiguos; expedientes en carpetas anidadas; y auditoría distribuida en distintos periodos. Los certificados `SIGNED` solo se crean como firmados si el servicio GPG está disponible.
