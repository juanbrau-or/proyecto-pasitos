# Producto Pasitos

La plataforma interna de Pasitos centraliza procesos administrativos sensibles para una organizacion pequena:

- emision y verificacion publica de certificados digitales;
- firma criptografica institucional de certificados y documentos;
- expedientes almacenados cifrados con recuperacion autorizada;
- analitica operativa agregada;
- auditoria de operaciones sensibles;
- autenticacion y control de acceso por roles.

El sistema prioriza claridad operativa sobre complejidad. Los flujos principales estan pensados para ADMIN, STAFF y LECTOR; el usuario PUBLICO solo entra al flujo `/verify`.

## Modulos

- **Resumen:** indicadores rapidos y eventos recientes.
- **Certificados:** emision individual con calificacion, emision en lote manual o CSV, firma/rechazo por ADMIN, descarga de PDF y verificacion por ID.
- **Documentos:** creacion, firma GPG por ADMIN, rechazo e historial.
- **Expedientes:** subida cifrada, metadatos, preview y descarga desencriptada para roles autorizados.
- **Analitica:** datos agregados sin exponer informacion personal innecesaria.
- **Auditoria:** registro de acciones sensibles, visible solo para ADMIN.

## Datos demo

El seed crea:

- `admin@pasitos.local`
- `staff@pasitos.local`
- `lector@pasitos.local`

La contrasena comun es `Pasitos2026!`.
