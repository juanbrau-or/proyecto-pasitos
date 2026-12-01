# Demo

## CSV de certificados

Archivos disponibles:

- `docs/demo/certificados-demo.csv`: registros ficticios para probar emisión en lote.
- `docs/demo/plantilla-certificados.csv`: solo encabezados para documentar el formato.
- `apps/web/public/demo/plantilla-certificados.csv`: plantilla descargable desde la interfaz en `/demo/plantilla-certificados.csv`.

Formato oficial:

```csv
nombres,apellidos,fechaNacimiento,curp,email,curso,fechaInicio,fechaVencimiento,calificacion,resultado,observaciones
```

Reglas principales:

- fechas en `YYYY-MM-DD`;
- `fechaVencimiento` puede quedar vacía para certificados sin vencimiento;
- calificación entre `0` y `100`, hasta 2 decimales;
- resultado `ACREDITADO`, `NO_ACREDITADO` o `PENDIENTE`;
- `observaciones` es opcional, breve y sin comas;
- `fechaEmision` no se captura porque el servidor la asigna automáticamente;
- la fila de encabezados se ignora automáticamente;
- si no hay encabezados, el CSV debe conservar el orden documentado.

Los datos de `certificados-demo.csv` son ficticios y solo sirven para demostración. No usan las mismas personas/cursos del seed para evitar duplicados después de `db:seed`. No uses datos reales de personas en demos.

## Dashboard

La barra lateral izquierda puede contraerse con el botón de menú para dar más espacio a tablas, gráficas y expedientes. En modo colapsado se conservan iconos, títulos accesibles y resaltado de la sección activa.

En el listado interno de certificados:

- la huella criptográfica no se muestra como columna (está en la verificación técnica);
- el folio de 16 caracteres tiene ancho suficiente y usa fuente monoespaciada;
- la columna **Fechas** muestra solo emisión y vencimiento.
