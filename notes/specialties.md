# Walkthrough: Soporte de Múltiples Especialidades por Técnico (`specialties`)

Se completó la migración del soporte para que un técnico (`Role.TECHNICIAN`) pueda tener múltiples especialidades técnicas utilizando un arreglo nativo de PostgreSQL en Prisma (`specialties: String[] @default([])`), eliminando sobreingeniería y centralizando la lógica de resolución de fallas en constantes de dominio.

---

## Cambios Realizados

### 1. Base de Datos & Prisma

- [prisma/schema.prisma](file:///home/juliann/dev/reportes-backend/prisma/schema.prisma):
    - Se modificó el campo `specialty String?` por `specialties String[] @default([])` en el modelo `User`.
    - Se ejecutó `npx prisma generate` para sincronizar los tipos del cliente de Prisma.
- [prisma/seed.ts](file:///home/juliann/dev/reportes-backend/prisma/seed.ts):
    - Actualizados los usuarios de prueba con el nuevo formato (`specialties: ['ELECTRICAL']`, `specialties: ['COMPUTER']`, etc.).

### 2. Constantes de Dominio

- [src/common/constants/domain.constants.ts](file:///home/juliann/dev/reportes-backend/src/common/constants/domain.constants.ts):
    - Se agregó `SPECIALTY_TO_FAULT_TYPES`:
        ```ts
        export const SPECIALTY_TO_FAULT_TYPES: Record<
        	TechnicianSpecialty,
        	readonly FaultType[]
        > = {
        	[TechnicianSpecialty.ELECTRICAL]: [FaultType.ELECTRICAL],
        	[TechnicianSpecialty.PLUMBING]: [FaultType.PLUMBING],
        	[TechnicianSpecialty.HVAC]: [FaultType.AC],
        	[TechnicianSpecialty.COMPUTER]: [FaultType.COMPUTER],
        	[TechnicianSpecialty.GENERAL]: FAULT_TYPES,
        };
        ```
    - Se implementó la función utilitaria `getMatchingFaultTypes(specialties: string[] = []): string[]` que combina y deduplica los tipos de falla que un técnico puede atender según todas sus especialidades.

### 3. DTOs de Validación

- [src/modules/auth/dto/register.dto.ts](file:///home/juliann/dev/reportes-backend/src/modules/auth/dto/register.dto.ts): Recibe `specialties?: string[]` validado con `@IsIn(TECHNICIAN_SPECIALTIES, { each: true })`.
- [src/modules/users/dto/create-user.dto.ts](file:///home/juliann/dev/reportes-backend/src/modules/users/dto/create-user.dto.ts): Recibe `specialties?: string[]`.
- [src/modules/users/dto/chnage-role.dto.ts](file:///home/juliann/dev/reportes-backend/src/modules/users/dto/chnage-role.dto.ts): Recibe `specialties?: TechnicianSpecialty[]`.
- Filtros (`user-filters.dto.ts` y `technician-filters.dto.ts`): Mantienen el parámetro `specialty` para buscar técnicos que posean dicha especialidad dentro de su arreglo.

### 4. Módulo de Autenticación & Usuarios

- [src/modules/auth/auth.service.ts](file:///home/juliann/dev/reportes-backend/src/modules/auth/auth.service.ts):
    - Retorna `specialties` en `login`.
    - Valida que al registrar técnicos con código de acceso se proporcione al menos una especialidad.
- [src/modules/users/users.service.ts](file:///home/juliann/dev/reportes-backend/src/modules/users/users.service.ts):
    - `create`: Valida y persiste `specialties`.
    - `findAll` & `getTechnicians`: Filtrado usando `{ specialties: { has: specialty } }`.
    - `changeRole`: Valida `specialties` para `Role.TECHNICIAN` y limpia a `specialties: []` al degradar de rol.
    - Selecciona `specialties: true` en todas las consultas de perfil.

### 5. Módulo de Reportes

- [src/modules/reports/reports.service.ts](file:///home/juliann/dev/reportes-backend/src/modules/reports/reports.service.ts):
    - Se eliminaron más de 60 líneas de lógica repetitiva `if/else`.
    - `getReportsSummary`, `findAll` y `findOne` ahora usan:
        ```ts
        const matchingFaultTypes = getMatchingFaultTypes(
        	dbUser?.specialties ?? [],
        );
        ```
    - Un técnico con múltiples especialidades (ej. `['ELECTRICAL', 'HVAC']`) ve automáticamente todas las fallas aprobadas de electricidad y aire acondicionado en su bandeja de entrada.

---

## Verificación & Pruebas

Se ejecutaron las pruebas unitarias automatizadas y el build de producción con éxito:

```bash
> npm run test

PASS src/common/constants/domain.constants.spec.ts
PASS src/app.controller.spec.ts
PASS src/modules/users/users.service.spec.ts
PASS src/modules/reports/reports.transitions.spec.ts

Test Suites: 4 passed, 4 total
Tests:       26 passed, 26 total
```

```bash
> npm run build
> nest build (Exit code: 0)
```
