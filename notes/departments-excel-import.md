# Importación de Departamentos desde Excel

## Endpoint

`POST /api/departments/import`

- **Autenticación**: requerida, rol `MANAGER`.
- **Content-Type**: `multipart/form-data`, campo `file` (archivo `.xlsx`, máximo 2 MB).
- **Respuesta**: archivo Excel `.xlsx` con el resultado de la importación.
  - `Content-Disposition: attachment; filename="resultado-importacion-departamentos.xlsx"`
  - Headers con el resumen: `X-Total`, `X-Created`, `X-Failed`.
  - HTTP `200` si todas las filas se crearon, HTTP `400` si hubo errores (no se crea nada).

## Funcionamiento

1. Se lee la primera hoja del archivo. La fila 1 debe contener los encabezados `NOMBRE` y `ES PÚBLICO` (se aceptan variaciones: `ES_PUBLICO`, `PUBLICO`, con/sin tildes, minúsculas).
2. Cada fila se valida:
   - El **nombre** es obligatorio.
   - El nombre **no puede repetirse** dentro del archivo ni existir ya en la base de datos (comparación insensible a mayúsculas).
   - `ES PÚBLICO` acepta: `SI`, `SÍ`, `TRUE`, `VERDADERO`, `1`, `S`, `X` → público; `NO`, `FALSO`, `FALSE`, `0`, `N` → restringido. Si la celda está vacía, se asume público. Cualquier otro valor es un error.
   - Las filas completamente vacías se ignoran.
3. **Todo o nada**: si alguna fila tiene error, no se crea ningún departamento y el archivo de resultado marca cada fila como `Error` (con el motivo) o `Pendiente` (filas válidas, canceladas por errores en otras filas).
4. Si todas las filas son válidas, se crean en una sola transacción. Los departamentos **restringidos** reciben un código de inscripción (`enrollmentCode`) generado automáticamente (8 caracteres alfanuméricos, único). Los públicos no llevan código.

## Plantilla del archivo de entrada

| NOMBRE            | ES PÚBLICO |
| ----------------- | ---------- |
| Ingeniería Civil  | SI         |
| Enfermería        | NO         |
| Artes y Letras    | SI         |

Solo se admiten archivos `.xlsx` (no `.xls`). La columna `ES PÚBLICO` es opcional; sin ella todo se crea como público.

## Archivo de resultado

| NOMBRE | ES_PUBLICO | CODIGO_INSCRIPCION | ESTADO | DETALLE |
| ------ | ---------- | ------------------ | ------ | ------- |

- `ESTADO`: `Creado` (fila insertada), `Error` (fila inválida) o `Pendiente` (válida pero la importación se canceló).
- `DETALLE`: motivo del error, o `Código generado automáticamente` cuando el sistema asignó el código.
