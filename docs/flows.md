# Flujos funcionales

## Emision individual de certificados

1. ADMIN o STAFF entra a `Certificados`.
2. Captura nombre, curso, fecha de emision y vencimiento opcional.
3. El servidor construye el payload canonico.
4. Se calcula `contentHash`.
5. El servicio Python firma con GPG.
6. Se guarda el certificado y se genera PDF institucional con QR a `/verify/[id]`.
7. Se registra auditoria.

## Emision en lote

1. ADMIN o STAFF captura curso, fechas y un nombre por linea.
2. Cada linea no vacia genera un certificado independiente.
3. Cada certificado se firma y audita.
4. El lote completo registra un evento adicional de auditoria.

## Verificacion publica

1. Usuario PUBLICO entra a `/verify`.
2. Ingresa ID o escanea QR.
3. `/verify/[id]` consulta exactamente ese ID.
4. Si existe, muestra estado valido o vencido, datos visibles, hash y firma.
5. Si no existe, muestra "No encontrado".
6. El PDF se puede descargar desde el resultado.

## Firma de documentos

1. STAFF o ADMIN crea documento como borrador o pendiente.
2. ADMIN revisa documentos pendientes.
3. ADMIN firma o rechaza.
4. Al firmar, el servidor manda payload canonico al servicio GPG.
5. Se persiste firma, algoritmo, llave y fecha.
6. Se registra auditoria.

## Expedientes cifrados

1. ADMIN o STAFF sube archivo con persona/asunto y descripcion.
2. El servidor cifra con AES-256-GCM.
3. Se guarda el binario cifrado en almacenamiento privado.
4. Se persisten metadatos, IV, auth tag y hash del archivo original.
5. ADMIN o STAFF puede preview/descarga desencriptada.
6. LECTOR solo ve metadatos.
7. Toda recuperacion de contenido se audita.
