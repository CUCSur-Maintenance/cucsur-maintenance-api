# Exportación de Reportes a Excel

## Endpoint

`GET /api/reports/export`

- **Autenticación**: requerida, **solo rol `MANAGER`**. Ve todos los reportes del sistema sin restricciones.
- **Rango de fechas obligatorio**: la petición es rechazada (HTTP 400) si no se envía `period` o al menos `startDate`/`endDate`. Esto evita exportar toda la base de datos por accidente.
- **Content-Type**: devuelve `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
- **Respuesta**: archivo Excel `.xlsx` descargable (`Content-Disposition: attachment; filename="reportes.xlsx"`).

## Parámetros (Query) — mismos que `GET /reports/list`

| Parámetro   | Tipo   | Descripción |
| ----------- | ------ | ----------- |
| `search`    | string | Búsqueda textual en subcategoría, ubicación, creador, técnico y departamento |
| `type`      | enum   | `FAULT` o `SERVICE_REQUEST` |
| `status`    | enum o lista | `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`, `CANCELLED`. Admite múltiples separados por coma. |
| `priority`  | enum   | `LOW`, `NORMAL`, `HIGH`, `URGENT` |
| `impact`    | enum   | `LOW`, `MEDIUM`, `HIGH` |
| `faultType` | string | Tipo de falla (ej. `ELECTRICAL`, `PLUMBING`) |
| `serviceType` | string | Tipo de servicio (ej. `CLEANING`, `SUPPLIES`) |
| `sede`      | string | Sede / campus |
| `departmentId` | string | ID del departamento |
| `assignedToId` | string | ID del técnico asignado |
| `createdById` | string | ID del usuario creador |
| `period`    | string | **Acceso directo a rango de fechas:** `7d` (última semana), `1m` (último mes), `6m` (últimos 6 meses), `1y` (último año). Tiene prioridad sobre `startDate`/`endDate`. |
| `startDate` | ISO-8601 | Fecha de inicio del rango |
| `endDate`   | ISO-8601 | Fecha de fin del rango |

## Columnas del archivo de salida

| Columna            | Fuente |
| ------------------ | ------ |
| ID                 | `report.id` (primeros 8 caracteres) |
| Tipo               | `report.type` |
| Subcategoría       | `report.subcategory` |
| Sede               | `report.sede` |
| Ubicación          | `report.location` |
| Descripción        | `report.description` |
| Estado             | `report.status` |
| Prioridad          | `report.priority` |
| Impacto            | `report.impact` |
| Creador            | `report.createdBy.name` |
| Departamento       | `report.department.name` |
| Técnico Asignado   | `report.assignedTo.name` |
| Fecha Creación     | `dd/MM/yyyy HH:mm` |
| Fecha Límite SLA   | `dd/MM/yyyy HH:mm` (vacío si no tiene) |

## Ejemplos de uso

```
GET /api/reports/export?period=1m&status=RESOLVED,CLOSED
GET /api/reports/export?type=FAULT&priority=HIGH&period=7d
GET /api/reports/export?search=ventilador&departmentId=abc123&period=6m
```

## Notas

- A diferencia del listado paginado, el export devuelve **todos** los reportes que coinciden con los filtros (sin límite).
- El parámetro `period` también funciona en `GET /reports/list` (tabla del frontend), reemplazando `startDate`/`endDate`.
- Las fechas en el Excel se formatean como `dd/MM/yyyy HH:mm` para facilitar la lectura en español.
