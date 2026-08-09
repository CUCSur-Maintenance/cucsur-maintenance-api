# Role-Aware Report Stats Implementation

Currently, `GET /reports/faults/stats` and `GET /reports/services/stats` are restricted to the `MANAGER` role and return global system statistics.

To support dashboard metrics for all roles (`MEMBER`, `DEPARTMENT_HEAD`, `TECHNICIAN`, and `MANAGER`), we will enhance the existing stats endpoints so they dynamically calculate role-scoped metrics based on the authenticated user.

---

## Proposed Changes

### Reports Module (`reportes-backend`)

#### [MODIFY] [reports.controller.ts](file:///home/juliann/dev/reportes-backend/src/modules/reports/reports.controller.ts)

- Remove the `@Roles(Role.MANAGER)` restriction from `@Get('faults/stats')` and `@Get('services/stats')` to allow all authenticated users to fetch their role-specific metrics.
- Inject `@GetUser() user: ActiveUser` into both controller methods and pass `user` to the service.

#### [MODIFY] [reports.service.ts](file:///home/juliann/dev/reportes-backend/src/modules/reports/reports.service.ts)

- Update `getFaultsStats(user)` and `getServicesStats(user)` to accept the active user context.
- Update `getReportStats(type: ReportType, user: ActiveUser)`:
    - **Construct a `roleWhere` filter base** based on `user.role`:
        - **`Role.MEMBER`**: `{ createdById: user.id }`
        - **`Role.DEPARTMENT_HEAD`**: `{ departmentId: user.departmentId }`
        - **`Role.TECHNICIAN`**: `{ assignedToId: user.id }` (or matching specialty for unassigned approved tasks)
        - **`Role.MANAGER`**: Global (no extra condition)
    - **Return role-customized metrics**:
        - **Member**: `{ total, pending, inProgress, resolved }`
        - **Department Head**: `{ total, pending, inProgress, resolved }`
        - **Technician**: `{ total, assigned, inProgress, resolved }`
        - **Manager**: Complete global metrics (`{ total, pendingApproval, inAttention, escalated, resolved, byStatus, byPriority, bySede, avgResolutionTime }`)

---

## Metric Definitions by Role

| Metric Field   | Description / Database Query                                             |
| :------------- | :----------------------------------------------------------------------- |
| **total**      | All reports matching the role's scope and report type                    |
| **pending**    | Status = `PENDING_APPROVAL`                                              |
| **assigned**   | Status = `ASSIGNED`                                                      |
| **inProgress** | Status = `IN_PROGRESS` (or `ASSIGNED` + `IN_PROGRESS` for Member / Head) |
| **resolved**   | Status IN (`RESOLVED`, `CLOSED`)                                         |

---

## Verification Plan

### Automated Verification

- Run `pnpm run build` in `reportes-backend` to verify TypeScript type checking and NestJS compilation.
