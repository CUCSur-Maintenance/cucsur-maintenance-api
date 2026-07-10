# Lógica de Asignación de Jefe de Departamento (Department Head)

Para evitar que un usuario promovido a **Jefe de Departamento** (`DEPARTMENT_HEAD`) conserve su asociación a su departamento anterior, la lógica de negocio realiza las siguientes acciones de forma atómica:

## Reglas de Negocio

1. **Creación de Departamento**:
   - Se crea el departamento primero para obtener su `id`.
   - Si se especifica un `headUserId`, se actualiza a dicho usuario con:
     - `role = DEPARTMENT_HEAD` (a menos que sea `MANAGER`, en cuyo caso conserva el rol de `MANAGER`).
     - `departmentId = <ID del departamento recién creado>`.

2. **Actualización de Departamento**:
   - **Remoción del Jefe Anterior**: Si cambia el jefe, el jefe anterior es degradado a rol `MEMBER` pero conserva su pertenencia a ese departamento (`departmentId`).
   - **Asignación del Nuevo Jefe**: El nuevo usuario asignado es actualizado a `role = DEPARTMENT_HEAD` (si no es `MANAGER`) y su `departmentId` se actualiza al ID del departamento actual.
   - **Departamento Sin Jefe**: Si se establece el jefe en `null`, el jefe anterior es degradado a `MEMBER` y el departamento queda sin jefe asociado.
