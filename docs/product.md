# Producto Pasitos

La plataforma interna de Pasitos centraliza procesos administrativos sensibles para una organizacion pequena:

- emision y verificacion publica de certificados digitales;
- firma criptografica institucional de certificados;
- expedientes seguros cifrados con explorador de carpetas anidadas;
- analitica operativa agregada con graficas;
- auditoria visual y detalle filtrable;
- autenticacion y control de acceso por roles.

El modulo separado de documentos institucionales fue retirado. El servicio GPG se conserva porque sigue firmando certificados.

## Modulos

- **Resumen:** indicadores rapidos y eventos recientes.
- **Certificados:** emision individual y en lote con nombre(s), apellidos, fecha de nacimiento, CURP, correo, curso, fechas, calificacion, resultado y fecha de emision.
- **Expedientes seguros:** explorador de archivos con carpeta raiz, subcarpetas, breadcrumb, busqueda, filtros, carga cifrada, movimiento y eliminacion segura.
- **Analitica:** graficas agregadas por periodo sin exponer CURP, fecha de nacimiento, correo ni contenido de expedientes.
- **Auditoria:** graficas por estado, accion, recurso y tiempo; detalle completo colapsado con filtros, solo para ADMIN.
- **Usuarios:** administracion de usuarios internos por ADMIN en `/dashboard/users`.
- **Aviso de privacidad:** ruta publica `/aviso-de-privacidad`.

## Certificados y privacidad

Los certificados guardan datos internos suficientes para trazabilidad e integridad criptografica. El payload GPG protege el registro completo, incluyendo datos sensibles o de cuidado especial.

La verificacion publica y el PDF muestran solo:

- nombre completo;
- curso;
- resultado;
- calificacion;
- fecha de emision;
- periodo del curso/vigencia;
- folio de verificacion;
- QR o URL;
- evidencia tecnica no sensible.

No muestran CURP, fecha de nacimiento, correo electronico ni payload canonico completo.

## Duplicados

No se permite crear un certificado vigente o pendiente para la misma persona y el mismo curso. La regla usa CURP + curso y, como respaldo, nombre(s) + apellidos + fecha de nacimiento + curso. Certificados vencidos, rechazados, revocados o eliminados no bloquean una nueva emision.

## Datos demo

El seed crea tres usuarios por rol:

- ADMIN: `admin1@pasitos.local`, `admin2@pasitos.local`, `admin3@pasitos.local`
- STAFF: `staff1@pasitos.local`, `staff2@pasitos.local`, `staff3@pasitos.local`
- LECTOR: `lector1@pasitos.local`, `lector2@pasitos.local`, `lector3@pasitos.local`

Tambien crea certificados vigentes, vencidos, pendientes, rechazados y revocados; expedientes en carpetas anidadas; y auditoria distribuida en distintos periodos. Los certificados `SIGNED` solo se crean como firmados si el servicio GPG esta disponible.
