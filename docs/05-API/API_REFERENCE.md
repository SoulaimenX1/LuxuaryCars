# Complete API Reference — LUXUAR

- **OpenAPI 3.1 Specification:** [openapi.yaml](openapi.yaml) (verified parseable YAML covering all **undefined** NestJS endpoints and **65** DTO schemas)
- **Backend Controllers:** `undefined` classes across `29` files
- **Frontend Next.js BFF Routes:** `95` handlers under `frontend/src/app/api/`

## Error Codes & Security Envelopes

- `400 Bad Request` — DTO constraint or `forbidNonWhitelisted` rejection via global `ValidationPipe`.
- `401 Unauthorized` — Missing, expired, revoked `sid`, or `pre_auth=true` (`scope: 'mfa_pending'`) JWT on protected endpoints.
- `403 Forbidden` — Role mismatch, Fetch Metadata CSRF rejection, `ADMIN_MFA_STEP_UP_REQUIRED` (when `ADMIN_READ_ONLY` attempts mutation), or `FRESH_PASSKEY_REQUIRED` (when `@RequireFreshStepUp` age > `120s`).
- `409 Conflict` — Unique plate/email collision or PostgreSQL GiST `ex_res_no_double_booking` / unavailability trigger conflict.
- `429 Too Many Requests` — `AuthRateLimitGuard` / MFA failure rate limit exceeded.

## 1. Backend NestJS Endpoints (undefined)

| Module / File | Controller.Method | HTTP | Path | Auth / Guards | Roles | MFA / Fresh Step-Up | Params / Body DTO |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| `admin-customers/admin-customers.controller.ts` | `AdminCustomersController.findAll` | **GET** | `/admin/customers` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `admin-customers/admin-customers.controller.ts` | `AdminCustomersController.findById` | **GET** | `/admin/customers/:id` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `param:id` |
| `admin-customers/admin-customers.controller.ts` | `AdminCustomersController.suspend` | **PATCH** | `/admin/customers/:id/suspend` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id` |
| `admin-customers/admin-customers.controller.ts` | `AdminCustomersController.reactivate` | **PATCH** | `/admin/customers/:id/reactivate` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id` |
| `admin-security/admin-security.controller.ts` | `AdminSecurityController.getOverview` | **GET** | `/admin/security/overview` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `admin-security/admin-security.controller.ts` | `AdminSecurityController.getSecurityActivity` | **GET** | `/admin/security/activity` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `query:category:string; query:page:string; query:limit:string` |
| `admin-security/admin-security.controller.ts` | `AdminSecurityController.getAuditLogs` | **GET** | `/admin/security/audit-logs` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `query:action:string; query:entityType:string; query:search:string; query:page:string; query:limit:string` |
| `app.controller.ts` | `AppController.getHello` | **GET** | `/` | Public | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `app.controller.ts` | `AppController.getHealth` | **GET** | `/health` | Public | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `auth/auth.controller.ts` | `AuthController.register` | **POST** | `/auth/register` | AuthRateLimitGuard | — | Interceptor Gate on Admin/Staff Mutations | `body:RegisterDto` |
| `auth/auth.controller.ts` | `AuthController.login` | **POST** | `/auth/login` | AuthRateLimitGuard | — | Interceptor Gate on Admin/Staff Mutations | `body:LoginDto` |
| `auth/auth.controller.ts` | `AuthController.refresh` | **POST** | `/auth/refresh` | Public | — | Interceptor Gate on Admin/Staff Mutations | `body:RefreshTokenDto` |
| `auth/auth.controller.ts` | `AuthController.logout` | **POST** | `/auth/logout` | Public | — | Interceptor Gate on Admin/Staff Mutations | `body:LogoutDto` |
| `auth/auth.controller.ts` | `AuthController.requestEmailVerification` | **POST** | `/auth/verify-email/request` | AuthRateLimitGuard | — | Interceptor Gate on Admin/Staff Mutations | `body:RequestEmailVerificationDto` |
| `auth/auth.controller.ts` | `AuthController.confirmEmailVerification` | **POST** | `/auth/verify-email/confirm` | AuthRateLimitGuard | — | Interceptor Gate on Admin/Staff Mutations | `body:ConfirmEmailVerificationDto` |
| `auth/auth.controller.ts` | `AuthController.requestPasswordReset` | **POST** | `/auth/password-reset/request` | AuthRateLimitGuard | — | Interceptor Gate on Admin/Staff Mutations | `body:RequestPasswordResetDto` |
| `auth/auth.controller.ts` | `AuthController.confirmPasswordReset` | **POST** | `/auth/password-reset/confirm` | AuthRateLimitGuard | — | Interceptor Gate on Admin/Staff Mutations | `body:ConfirmPasswordResetDto` |
| `auth/auth.controller.ts` | `AuthController.me` | **GET** | `/auth/me` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `auth/auth.controller.ts` | `AuthController.adminCheck` | **GET** | `/auth/admin-check` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `auth/mfa/mfa.controller.ts` | `MfaController.getChallengeMetadata` | **POST** | `/auth/mfa/challenge` | Public | — | Interceptor Gate on Admin/Staff Mutations | `body:PreAuthTokenDto` |
| `auth/mfa/mfa.controller.ts` | `MfaController.skipToReadOnly` | **POST** | `/auth/mfa/skip` | Public | — | Interceptor Gate on Admin/Staff Mutations | `body:PreAuthTokenDto` |
| `auth/mfa/mfa.controller.ts` | `MfaController.verifyRecovery` | **POST** | `/auth/mfa/verify-recovery` | Public | — | Interceptor Gate on Admin/Staff Mutations | `body:VerifyRecoveryDto` |
| `auth/mfa/mfa.controller.ts` | `MfaController.verifyPasskey` | **POST** | `/auth/mfa/verify-passkey` | Public | — | Interceptor Gate on Admin/Staff Mutations | `body:VerifyPasskeyMfaDto` |
| `auth/mfa/mfa.controller.ts` | `MfaController.stepUpPasskey` | **POST** | `/auth/mfa/step-up/passkey` | JwtAuthGuard, RolesGuard | ADMIN, STAFF | Interceptor Gate on Admin/Staff Mutations | `body:StepUpPasskeyDto` |
| `auth/mfa/mfa.controller.ts` | `MfaController.stepUpRecovery` | **POST** | `/auth/mfa/step-up/recovery` | JwtAuthGuard, RolesGuard | ADMIN, STAFF | Interceptor Gate on Admin/Staff Mutations | `body:StepUpRecoveryDto` |
| `auth/mfa/mfa.controller.ts` | `MfaController.revokeElevation` | **POST** | `/auth/mfa/elevation/revoke` | JwtAuthGuard, RolesGuard | ADMIN, STAFF | Interceptor Gate on Admin/Staff Mutations | `—` |
| `auth/mfa/mfa.controller.ts` | `MfaController.generateRecoveryCodes` | **POST** | `/auth/mfa/recovery-codes/generate` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF | Fresh ({ passkeyOnly: true, maxAgeSeconds: FRESH_PASSKEY_MAX_AGE_SECONDS }) | `body:RegenerateRecoveryCodesDto` |
| `auth/mfa/mfa.controller.ts` | `MfaController.regenerateRecoveryCodes` | **POST** | `/auth/mfa/recovery-codes/regenerate` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF | Fresh ({ passkeyOnly: true, maxAgeSeconds: FRESH_PASSKEY_MAX_AGE_SECONDS }) | `body:RegenerateRecoveryCodesDto` |
| `auth/mfa/mfa.controller.ts` | `MfaController.issueEnrollment` | **POST** | `/auth/mfa/enroll/issue` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Fresh ({ passkeyOnly: true, maxAgeSeconds: FRESH_PASSKEY_MAX_AGE_SECONDS }) | `body:IssueEnrollmentDto` |
| `auth/mfa/mfa.controller.ts` | `MfaController.verifyEnrollment` | **POST** | `/auth/mfa/enroll/verify` | JwtAuthGuard, RolesGuard | ADMIN, STAFF | Interceptor Gate on Admin/Staff Mutations | `body:VerifyEnrollmentDto` |
| `auth/mfa/mfa.controller.ts` | `MfaController.verifyEnrollmentPreAuth` | **POST** | `/auth/mfa/enroll/verify-preauth` | Public | — | Interceptor Gate on Admin/Staff Mutations | `body:VerifyEnrollmentDto` |
| `auth/mfa/mfa.controller.ts` | `MfaController.getMfaStatus` | **GET** | `/auth/mfa/status` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `auth/passkeys/passkeys.controller.ts` | `PasskeysController.generateRegistrationOptions` | **POST** | `/auth/passkeys/register/options` | JwtAuthGuard, MfaGuard | — | Fresh ({ maxAgeSeconds: 120 }) | `—` |
| `auth/passkeys/passkeys.controller.ts` | `PasskeysController.verifyRegistration` | **POST** | `/auth/passkeys/register/verify` | JwtAuthGuard, MfaGuard | — | Fresh ({ maxAgeSeconds: 120 }) | `body:VerifyRegistrationDto` |
| `auth/passkeys/passkeys.controller.ts` | `PasskeysController.generateAuthenticationOptions` | **POST** | `/auth/passkeys/authenticate/options` | Public | — | Interceptor Gate on Admin/Staff Mutations | `body:AuthenticateOptionsDto` |
| `auth/passkeys/passkeys.controller.ts` | `PasskeysController.verifyAuthentication` | **POST** | `/auth/passkeys/authenticate/verify` | Public | — | Interceptor Gate on Admin/Staff Mutations | `body:VerifyAuthenticationDto` |
| `auth/passkeys/passkeys.controller.ts` | `PasskeysController.listCredentials` | **GET** | `/auth/passkeys` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `auth/passkeys/passkeys.controller.ts` | `PasskeysController.deleteCredential` | **DELETE** | `/auth/passkeys/:id` | JwtAuthGuard, MfaGuard | — | Fresh ({ maxAgeSeconds: 120 }) | `param:id` |
| `availability/availability.controller.ts` | `AvailabilityController.calendar` | **GET** | `/vehicles/:vehicleId/availability-calendar` | Public | — | Interceptor Gate on Admin/Staff Mutations | `param:vehicleId; query:(dto):CalendarQueryDto` |
| `availability/availability.controller.ts` | `AvailabilityCheckController.check` | **POST** | `/availability/check` | Public | — | Interceptor Gate on Admin/Staff Mutations | `body:CheckIntervalDto` |
| `availability/availability.controller.ts` | `AvailabilityCheckController.alternatives` | **POST** | `/availability/alternatives` | Public | — | Interceptor Gate on Admin/Staff Mutations | `body:AlternativesQueryDto` |
| `customer-profiles/customer-profiles.controller.ts` | `CustomerProfilesController.createMyProfile` | **POST** | `/customer-profiles/me` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `body:CreateCustomerProfileDto` |
| `customer-profiles/customer-profiles.controller.ts` | `CustomerProfilesController.updateMyProfile` | **PATCH** | `/customer-profiles/me` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `body:CreateCustomerProfileDto` |
| `customer-profiles/customer-profiles.controller.ts` | `CustomerProfilesController.getMyProfile` | **GET** | `/customer-profiles/me` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `—` |
| `dashboard/dashboard.controller.ts` | `DashboardController.getAdminDashboard` | **GET** | `/dashboard/admin` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `dashboard/dashboard.controller.ts` | `DashboardController.getAdminIntelligence` | **GET** | `/dashboard/admin/intelligence` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `query:(dto):DashboardIntelligenceQueryDto` |
| `dashboard/dashboard.controller.ts` | `DashboardController.getFleetMaintenanceOverview` | **GET** | `/dashboard/admin/maintenance/overview` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `dashboard/dashboard.controller.ts` | `DashboardController.recordMaintenanceActivity` | **POST** | `/dashboard/admin/maintenance/records` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:CreateMaintenanceRecordRequestDto` |
| `dashboard/dashboard.controller.ts` | `DashboardController.getPricingDemandOverview` | **GET** | `/dashboard/admin/pricing-demand/overview` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `query:(dto):PricingDemandOverviewQueryDto` |
| `dashboard/dashboard.controller.ts` | `DashboardController.applyPricingRecommendation` | **POST** | `/dashboard/admin/pricing-demand/recommendations/:id/apply` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id; query:licensePlate:string; body:ApplyPricingRecommendationDto` |
| `dashboard/dashboard.controller.ts` | `DashboardController.simulatePricingRecommendation` | **POST** | `/dashboard/admin/pricing-demand/recommendations/:id/simulate` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `param:id; body:SimulatePricingRecommendationDto` |
| `dashboard/dashboard.controller.ts` | `DashboardController.dismissPricingRecommendation` | **POST** | `/dashboard/admin/pricing-demand/recommendations/:id/dismiss` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id; body:DismissPricingRecommendationDto` |
| `dashboard/dashboard.controller.ts` | `DashboardController.getApprovedPricingRules` | **GET** | `/dashboard/admin/pricing-demand/rules` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `dashboard/dashboard.controller.ts` | `DashboardController.rollbackPricingRule` | **POST** | `/dashboard/admin/pricing-demand/rules/:id/rollback` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id; body:RollbackPricingRuleDto` |
| `dashboard/dashboard.controller.ts` | `DashboardController.getOperationsRiskOverview` | **GET** | `/dashboard/admin/operations-risk/overview` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `query:(dto):OperationsRiskQueryDto` |
| `dashboard/dashboard.controller.ts` | `DashboardController.sendOperationsReminder` | **POST** | `/dashboard/admin/operations-risk/actions/send-reminder` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:SendReminderActionDto` |
| `dashboard/dashboard.controller.ts` | `DashboardController.flagOperationsRiskForReview` | **POST** | `/dashboard/admin/operations-risk/actions/flag-review` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:FlagReviewActionDto` |
| `dashboard/dashboard.controller.ts` | `DashboardController.resolveOperationsRisk` | **POST** | `/dashboard/admin/operations-risk/actions/resolve` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:ResolveRiskActionDto` |
| `dashboard/dashboard.controller.ts` | `DashboardController.cancelExpiredReservation` | **POST** | `/dashboard/admin/operations-risk/actions/cancel-expired` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:CancelExpiredActionDto` |
| `delivery/delivery.controller.ts` | `DeliveryController.quote` | **POST** | `/booking/quotes` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `body:QuoteDto` |
| `finance/agency-payment.controller.ts` | `AgencyPaymentController.requestAgencyPayment` | **POST** | `/finance/agency-payment/request/:reservationNumber` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `param:reservationNumber; body:RequestAgencyPaymentDto` |
| `finance/agency-payment.controller.ts` | `AgencyPaymentController.listAgencyPaymentRequests` | **GET** | `/finance/admin/agency-payments/requests` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `finance/agency-payment.controller.ts` | `AgencyPaymentController.approveAgencyPayment` | **POST** | `/finance/admin/agency-payments/:reservationNumber/approve` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationNumber; body:ApproveAgencyPaymentDto` |
| `finance/agency-payment.controller.ts` | `AgencyPaymentController.rejectAgencyPayment` | **POST** | `/finance/admin/agency-payments/:reservationNumber/reject` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationNumber; body:RejectAgencyPaymentDto` |
| `finance/finance.controller.ts` | `FinanceAdminController.overview` | **GET** | `/finance/admin/overview` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `finance/finance.controller.ts` | `FinanceAdminController.reservationSummary` | **GET** | `/finance/admin/reservations/:reservationId` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `param:reservationId` |
| `finance/finance.controller.ts` | `FinanceAdminController.reservationPayment` | **POST** | `/finance/admin/reservations/:reservationId/payments` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationId; body:ReservationPaymentDto` |
| `finance/finance.controller.ts` | `FinanceAdminController.reservationDepositReceipt` | **POST** | `/finance/admin/reservations/:reservationId/deposit/receipt` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationId; body:DepositReceiptDto` |
| `finance/finance.controller.ts` | `FinanceAdminController.paymentReceipt` | **GET** | `/finance/admin/payments/:paymentId/receipt` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `param:paymentId` |
| `finance/finance.controller.ts` | `FinanceAdminController.summary` | **GET** | `/finance/admin/:rentalId` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `param:rentalId` |
| `finance/finance.controller.ts` | `FinanceAdminController.payment` | **POST** | `/finance/admin/:rentalId/payments` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:rentalId; body:ManualPaymentDto` |
| `finance/finance.controller.ts` | `FinanceAdminController.hold` | **POST** | `/finance/admin/:rentalId/deposit/hold` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:rentalId; body:DepositHoldDto` |
| `finance/finance.controller.ts` | `FinanceAdminController.settle` | **POST** | `/finance/admin/:rentalId/deposit/settle` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:rentalId; body:DepositSettleDto` |
| `finance/finance.controller.ts` | `FinanceAdminController.addCharge` | **POST** | `/finance/admin/:rentalId/charges` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:rentalId; body:AddChargeDto` |
| `finance/finance.controller.ts` | `FinanceAdminController.issue` | **POST** | `/finance/admin/:rentalId/invoice` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:rentalId` |
| `finance/finance.controller.ts` | `FinanceAdminController.adminContract` | **GET** | `/finance/admin/:rentalId/documents/contract` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `param:rentalId` |
| `finance/finance.controller.ts` | `FinanceAdminController.adminInvoice` | **GET** | `/finance/admin/:rentalId/documents/invoice` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `param:rentalId` |
| `finance/finance.controller.ts` | `FinanceCustomerController.reservations` | **GET** | `/finance/me/reservations` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `—` |
| `finance/finance.controller.ts` | `FinanceCustomerController.reservationByNumber` | **GET** | `/finance/me/reservations/by-number/:reservationNumber` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `param:reservationNumber` |
| `finance/finance.controller.ts` | `FinanceCustomerController.paymentReceipt` | **GET** | `/finance/me/payments/:paymentId/receipt` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `param:paymentId` |
| `finance/finance.controller.ts` | `FinanceCustomerController.summary` | **GET** | `/finance/me/:rentalId` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `param:rentalId` |
| `finance/finance.controller.ts` | `FinanceCustomerController.contract` | **GET** | `/finance/me/:rentalId/documents/contract` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `param:rentalId` |
| `finance/finance.controller.ts` | `FinanceCustomerController.invoice` | **GET** | `/finance/me/:rentalId/documents/invoice` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `param:rentalId` |
| `finance/stripe.controller.ts` | `StripeController.createSession` | **POST** | `/finance/stripe/checkout-session/:reservationNumber` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `param:reservationNumber` |
| `finance/stripe.controller.ts` | `StripeController.handleWebhook` | **POST** | `/finance/stripe/webhook` | Public | — | Interceptor Gate on Admin/Staff Mutations | `body:any` |
| `finance/stripe.controller.ts` | `StripeController.confirmCardPayment` | **POST** | `/finance/stripe/confirm-card-payment/:reservationNumber` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `param:reservationNumber; body:{ cardholderName?: string; last4?: string; brand?: string; paymentMethodId?: string }` |
| `finance/stripe.controller.ts` | `StripeController.simulatePayment` | **POST** | `/finance/stripe/simulate-payment/:reservationNumber` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `param:reservationNumber` |
| `finance/stripe.controller.ts` | `StripeController.performHandover` | **POST** | `/finance/stripe/admin/handover/:reservationNumber` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationNumber; body:{ notes?: string; conditionNotes?: string; mileageKm?: number; fuelLevelPct?: number }` |
| `finance/stripe.controller.ts` | `StripeController.returnAndRefund` | **POST** | `/finance/stripe/admin/return-refund/:reservationNumber` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationNumber; body:{
            refundAmount: number;
            retainedAmount: number;
            reason?: string;
            evidenceNotes?: string;
            excessDamageAmount?: number;
            inspectionDetails?: Record<string, any>;
        }` |
| `finance/stripe.controller.ts` | `StripeController.autoActivate` | **POST** | `/finance/stripe/admin/auto-activate` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `—` |
| `finance/stripe.controller.ts` | `StripeController.checkExpired` | **POST** | `/finance/stripe/admin/check-expired` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `—` |
| `locations/locations.controller.ts` | `LocationsController.agencyForVehicle` | **GET** | `/vehicles/:vehicleId/agency` | Public | — | Interceptor Gate on Admin/Staff Mutations | `param:vehicleId` |
| `locations/locations.controller.ts` | `LocationsAdminController.vehicles` | **GET** | `/locations/admin/vehicles` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `locations/locations.controller.ts` | `LocationsAdminController.assigned` | **GET** | `/locations/admin/:locationId/vehicles` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `param:locationId` |
| `locations/locations.controller.ts` | `LocationsAdminController.assign` | **POST** | `/locations/admin/:locationId/vehicles` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:locationId; body:AssignVehiclesDto` |
| `notifications/admin-communications.controller.ts` | `AdminCommunicationsController.getOverview` | **GET** | `/admin/communications/overview` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `notifications/admin-communications.controller.ts` | `AdminCommunicationsController.getOutbox` | **GET** | `/admin/communications/outbox` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `query:status:string; query:search:string; query:page:string; query:limit:string` |
| `notifications/admin-communications.controller.ts` | `AdminCommunicationsController.retryOutbox` | **POST** | `/admin/communications/outbox/:id/retry` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id` |
| `notifications/admin-communications.controller.ts` | `AdminCommunicationsController.triggerWorkerProcess` | **POST** | `/admin/communications/outbox/process` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `—` |
| `notifications/inbox.controller.ts` | `InboxController.stream` | **SSE** | `/notifications/inbox/stream` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `notifications/inbox.controller.ts` | `InboxController.list` | **GET** | `/notifications/inbox` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `query:category:unknown; query:unread:unknown; query:page:unknown` |
| `notifications/inbox.controller.ts` | `InboxController.unreadCount` | **GET** | `/notifications/inbox/unread-count` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `notifications/inbox.controller.ts` | `InboxController.preferences` | **GET** | `/notifications/inbox/preferences` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `notifications/inbox.controller.ts` | `InboxController.updatePreferences` | **PATCH** | `/notifications/inbox/preferences` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `body:unknown` |
| `notifications/inbox.controller.ts` | `InboxController.readAll` | **PATCH** | `/notifications/inbox/read-all` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `notifications/inbox.controller.ts` | `InboxController.markRead` | **PATCH** | `/notifications/inbox/:id/read` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `param:id` |
| `notifications/inbox.controller.ts` | `InboxController.archive` | **PATCH** | `/notifications/inbox/:id/archive` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `param:id` |
| `notifications/notifications.controller.ts` | `NotificationsController.findPublished` | **GET** | `/notifications` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `premium/premium-admin.controller.ts` | `PremiumAdminController.locations` | **GET** | `/premium/admin/locations` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `premium/premium-admin.controller.ts` | `PremiumAdminController.upsertLocation` | **POST** | `/premium/admin/locations` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:LocationDto` |
| `premium/premium-admin.controller.ts` | `PremiumAdminController.deleteLocation` | **DELETE** | `/premium/admin/locations/:id` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id` |
| `premium/premium-admin.controller.ts` | `PremiumAdminController.extras` | **GET** | `/premium/admin/extras` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `premium/premium-admin.controller.ts` | `PremiumAdminController.upsertExtra` | **POST** | `/premium/admin/extras` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:AdminExtraDto` |
| `premium/premium-admin.controller.ts` | `PremiumAdminController.deleteExtra` | **DELETE** | `/premium/admin/extras/:id` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id` |
| `premium/premium-admin.controller.ts` | `PremiumAdminController.promotions` | **GET** | `/premium/admin/promotions` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `premium/premium-admin.controller.ts` | `PremiumAdminController.upsertPromo` | **POST** | `/premium/admin/promotions` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:AdminPromotionDto` |
| `premium/premium-admin.controller.ts` | `PremiumAdminController.deletePromo` | **DELETE** | `/premium/admin/promotions/:code` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:code` |
| `premium/premium.controller.ts` | `PremiumController.locations` | **GET** | `/premium/locations` | Public | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `premium/premium.controller.ts` | `PremiumController.options` | **GET** | `/premium/options` | Public | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `premium/premium.controller.ts` | `PremiumController.quote` | **POST** | `/premium/quote` | Public | — | Interceptor Gate on Admin/Staff Mutations | `body:QuoteDto` |
| `premium/premium.controller.ts` | `PremiumController.reviews` | **GET** | `/premium/reviews/:vehicleId` | Public | — | Interceptor Gate on Admin/Staff Mutations | `param:vehicleId` |
| `premium/premium.controller.ts` | `PremiumController.editorialReviews` | **GET** | `/premium/editorial-reviews/:vehicleId` | Public | — | Interceptor Gate on Admin/Staff Mutations | `param:vehicleId` |
| `premium/premium.controller.ts` | `PremiumController.favorites` | **GET** | `/premium/me/favorites` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `—` |
| `premium/premium.controller.ts` | `PremiumController.favorite` | **POST** | `/premium/me/favorites/:vehicleId` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `param:vehicleId` |
| `premium/premium.controller.ts` | `PremiumController.loyalty` | **GET** | `/premium/me/loyalty` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `—` |
| `premium/premium.controller.ts` | `PremiumController.reviewable` | **GET** | `/premium/me/reviewable` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `—` |
| `premium/premium.controller.ts` | `PremiumController.review` | **POST** | `/premium/me/reviews` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `body:CreateReviewDto` |
| `premium/premium.controller.ts` | `PremiumController.checkin` | **POST** | `/premium/me/checkin/:number` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `param:number; body:CheckinDto` |
| `pricing/admin-pricing.controller.ts` | `AdminPricingController.getStatus` | **GET** | `/admin/pricing/status` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `pricing/admin-pricing.controller.ts` | `AdminPricingController.toggle` | **PATCH** | `/admin/pricing/toggle` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Fresh ({ maxAgeSeconds: 120 }) | `body:{ enabled: boolean }` |
| `pricing/admin-pricing.controller.ts` | `AdminPricingController.getApprovedRules` | **GET** | `/admin/pricing/rules` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `pricing/admin-pricing.controller.ts` | `AdminPricingController.applyRule` | **POST** | `/admin/pricing/rules/apply` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Fresh ({ maxAgeSeconds: 120 }) | `body:ApplyPricingRecommendationDto & { recommendationId?: string }` |
| `pricing/admin-pricing.controller.ts` | `AdminPricingController.rollbackRule` | **POST** | `/admin/pricing/rules/:id/rollback` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Fresh ({ maxAgeSeconds: 120 }) | `param:id; body:RollbackPricingRuleDto` |
| `profile/profile.controller.ts` | `ProfileController.getMyProfile` | **GET** | `/profile/me` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `profile/profile.controller.ts` | `ProfileController.updateMyProfile` | **PATCH** | `/profile/me` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `body:UpdateProfileDto` |
| `rentals/rentals-customer.controller.ts` | `RentalsCustomerController.findMine` | **GET** | `/rentals/me` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `—` |
| `rentals/rentals.controller.ts` | `RentalsController.findAll` | **GET** | `/rentals/admin` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF | Interceptor Gate on Admin/Staff Mutations | `—` |
| `rentals/rentals.controller.ts` | `RentalsController.extendRental` | **POST** | `/rentals/admin/:rentalId/extend` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:rentalId; body:ExtendRentalDto` |
| `rentals/rentals.controller.ts` | `RentalsController.startRental` | **POST** | `/rentals/admin/start` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF | Required (@RequireMfa) | `body:StartRentalDto` |
| `rentals/rentals.controller.ts` | `RentalsController.uploadCheckInPhoto` | **POST** | `/rentals/admin/:rentalId/check-in-photos` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF | Required (@RequireMfa) | `param:rentalId; multipart:file` |
| `rentals/rentals.controller.ts` | `RentalsController.findCheckInPhotos` | **GET** | `/rentals/admin/:rentalId/check-in-photos` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF | Interceptor Gate on Admin/Staff Mutations | `param:rentalId` |
| `rentals/rentals.controller.ts` | `RentalsController.checkInPhoto` | **GET** | `/rentals/admin/check-in-photos/:photoId` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF | Interceptor Gate on Admin/Staff Mutations | `param:photoId` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.getPendingReservations` | **GET** | `/reservations/admin/pending` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.getAllReservations` | **GET** | `/reservations/admin/all` | JwtAuthGuard, RolesGuard | ADMIN, STAFF | Interceptor Gate on Admin/Staff Mutations | `—` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.getUnavailability` | **GET** | `/reservations/admin/unavailability` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `query:month:string` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.getUnavailabilityHistory` | **GET** | `/reservations/admin/unavailability/history` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `query:month:string` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.createUnavailability` | **POST** | `/reservations/admin/unavailability` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:CreateVehicleBlockDto` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.updateUnavailability` | **PATCH** | `/reservations/admin/unavailability/:id` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id; body:UpdateVehicleBlockDto` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.releaseUnavailability` | **DELETE** | `/reservations/admin/unavailability/:id` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id; body:ReleaseBlockDto` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.rejectReservation` | **PATCH** | `/reservations/admin/by-number/:reservationNumber/reject` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationNumber; body:RejectReservationDto` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.approveReservation` | **PATCH** | `/reservations/admin/by-number/:reservationNumber/approve` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationNumber` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.confirmReservation` | **PATCH** | `/reservations/admin/by-number/:reservationNumber/confirm` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationNumber` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.cancelUnpaid` | **PATCH** | `/reservations/admin/by-number/:reservationNumber/cancel-unpaid` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationNumber` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.updateReservation` | **PATCH** | `/reservations/admin/by-number/:reservationNumber/edit` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationNumber; body:UpdateReservationDto` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.previewReservationEdit` | **POST** | `/reservations/admin/by-number/:reservationNumber/edit/preview` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationNumber; body:UpdateReservationDto` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.archiveReservation` | **PATCH** | `/reservations/admin/by-number/:reservationNumber/archive` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationNumber` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.restoreReservation` | **PATCH** | `/reservations/admin/by-number/:reservationNumber/restore` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationNumber` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.previewAutoArchive` | **GET** | `/reservations/admin/archive-preview` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.reconcileAutoArchive` | **POST** | `/reservations/admin/archive-reconcile` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `—` |
| `reservations/reservations-admin.controller.ts` | `ReservationsAdminController.deleteReservation` | **DELETE** | `/reservations/admin/by-number/:reservationNumber` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:reservationNumber` |
| `reservations/reservations.controller.ts` | `ReservationsController.createReservation` | **POST** | `/reservations` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `body:CreateReservationDto` |
| `reservations/reservations.controller.ts` | `ReservationsController.getMyReservations` | **GET** | `/reservations/me` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `—` |
| `reservations/reservations.controller.ts` | `ReservationsController.issueMyCheckInCode` | **POST** | `/reservations/me/:reservationNumber/check-in-code` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `param:reservationNumber` |
| `reservations/reservations.controller.ts` | `ReservationsController.getByNumber` | **GET** | `/reservations/by-number/:reservationNumber` | JwtAuthGuard | — | Interceptor Gate on Admin/Staff Mutations | `param:reservationNumber` |
| `reservations/reservations.controller.ts` | `ReservationsController.cancelMyReservation` | **PATCH** | `/reservations/by-number/:reservationNumber/cancel` | JwtAuthGuard, RolesGuard | CUSTOMER | Interceptor Gate on Admin/Staff Mutations | `param:reservationNumber` |
| `returns/returns.controller.ts` | `ReturnsController.policy` | **GET** | `/returns/admin/policy` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF | Interceptor Gate on Admin/Staff Mutations | `—` |
| `returns/returns.controller.ts` | `ReturnsController.damages` | **GET** | `/returns/admin/:rentalId/damages` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF | Interceptor Gate on Admin/Staff Mutations | `param:rentalId` |
| `returns/returns.controller.ts` | `ReturnsController.upload` | **POST** | `/returns/admin/damages/:damageId/photo` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:damageId; multipart:file` |
| `returns/returns.controller.ts` | `ReturnsController.photo` | **GET** | `/returns/admin/damages/:damageId/photo` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `param:damageId` |
| `returns/returns.controller.ts` | `ReturnsController.setPolicy` | **PUT** | `/returns/admin/policy` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Fresh ({maxAgeSeconds:120}) | `body:FeePolicyDto` |
| `returns/returns.controller.ts` | `ReturnsController.returnRentalForAgency` | **POST** | `/returns/admin/:rentalId/return` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF | Required (@RequireMfa) | `param:rentalId; body:ReturnRentalDto` |
| `returns/returns.controller.ts` | `ReturnsController.returnPhotos` | **GET** | `/returns/admin/:rentalId/return-photos` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF | Interceptor Gate on Admin/Staff Mutations | `param:rentalId` |
| `returns/returns.controller.ts` | `ReturnsController.uploadReturnPhoto` | **POST** | `/returns/admin/:rentalId/return-photos` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF | Required (@RequireMfa) | `param:rentalId; multipart:file` |
| `returns/returns.controller.ts` | `ReturnsController.returnPhoto` | **GET** | `/returns/admin/return-photos/:photoId` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN, STAFF | Interceptor Gate on Admin/Staff Mutations | `param:photoId` |
| `returns/returns.controller.ts` | `ReturnsController.releaseVehicle` | **POST** | `/returns/admin/:rentalId/preparation/release` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:rentalId; body:ReleaseVehicleDto` |
| `returns/returns.controller.ts` | `ReturnsController.closeRental` | **POST** | `/returns/admin/:rentalId/close` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:rentalId` |
| `settings/settings.controller.ts` | `SettingsController.getSettings` | **GET** | `/admin/settings` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `settings/settings.controller.ts` | `SettingsController.updateSettings` | **PATCH** | `/admin/settings` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Fresh ({ maxAgeSeconds: 120 }) | `body:Partial<PlatformSettingsValues>` |
| `vehicle-movements/vehicle-movements.controller.ts` | `VehicleMovementsAdminController.current` | **GET** | `/vehicle-movements/admin/current` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `query:vehicleId:string` |
| `vehicle-movements/vehicle-movements.controller.ts` | `VehicleMovementsAdminController.list` | **GET** | `/vehicle-movements/admin` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `query:vehicleId:string; query:limit:string` |
| `vehicle-movements/vehicle-movements.controller.ts` | `VehicleMovementsAdminController.create` | **POST** | `/vehicle-movements/admin` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:CreateManualEventDto` |
| `vehicle-movements/vehicle-movements.controller.ts` | `VehicleMovementsAdminController.setHome` | **PATCH** | `/vehicle-movements/admin/vehicles/:id/home` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id; body:SetHomeLocationDto` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.getBrands` | **GET** | `/vehicles/brands` | Public | — | Interceptor Gate on Admin/Staff Mutations | `query:inFleet:string` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.getCategories` | **GET** | `/vehicles/categories` | Public | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.getModels` | **GET** | `/vehicles/models` | Public | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.createBrand` | **POST** | `/vehicles/brands` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:CreateBrandDto` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.createCategory` | **POST** | `/vehicles/categories` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:CreateCategoryDto` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.createModel` | **POST** | `/vehicles/models` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:CreateVehicleModelDto` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.deleteBrand` | **DELETE** | `/vehicles/brands/:id` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id; query:force:string` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.uploadBrandLogo` | **POST** | `/vehicles/brands/:id/logo` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id; multipart:file` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.deleteBrandLogo` | **DELETE** | `/vehicles/brands/:id/logo` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.deleteCategory` | **DELETE** | `/vehicles/categories/:id` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id; query:force:string` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.deleteModel` | **DELETE** | `/vehicles/models/:id` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id; query:force:string` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.getPublicCatalog` | **GET** | `/vehicles/catalog` | Public | — | Interceptor Gate on Admin/Staff Mutations | `—` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.publicMedia` | **GET** | `/vehicles/media/:vehicleId` | Public | — | Interceptor Gate on Admin/Staff Mutations | `param:vehicleId` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.galleryPhotoUpload` | **POST** | `/vehicles/by-plate/:licensePlate/gallery` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:licensePlate; multipart:file` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.getAvailableVehicles` | **GET** | `/vehicles/available` | Public | — | Interceptor Gate on Admin/Staff Mutations | `query:(dto):CheckAvailabilityDto` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.getVehicles` | **GET** | `/vehicles` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.createVehicle` | **POST** | `/vehicles` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `body:CreateVehicleDto` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.updateVehicle` | **PATCH** | `/vehicles/by-plate/:licensePlate` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:licensePlate; body:UpdateVehicleDto` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.uploadVehicleImage` | **POST** | `/vehicles/by-plate/:licensePlate/image` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:licensePlate; multipart:file` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.deleteVehicleImages` | **DELETE** | `/vehicles/by-plate/:licensePlate/image` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:licensePlate` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.deleteGalleryMedia` | **DELETE** | `/vehicles/media/:mediaId` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:mediaId` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.setPrimaryPhoto` | **PATCH** | `/vehicles/media/:mediaId/primary` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:mediaId` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.deleteVehicle` | **DELETE** | `/vehicles/by-plate/:licensePlate` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:licensePlate` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.getMaintenanceOverview` | **GET** | `/vehicles/maintenance/overview` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `—` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.getVehicleMaintenance` | **GET** | `/vehicles/:id/maintenance` | JwtAuthGuard, RolesGuard | ADMIN | Interceptor Gate on Admin/Staff Mutations | `param:id` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.startVehicleMaintenance` | **POST** | `/vehicles/:id/maintenance/start` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id; body:StartMaintenanceDto` |
| `vehicles/vehicles.controller.ts` | `VehiclesController.finishVehicleMaintenance` | **POST** | `/vehicles/:id/maintenance/finish` | JwtAuthGuard, RolesGuard, MfaGuard | ADMIN | Required (@RequireMfa) | `param:id; body:FinishMaintenanceDto` |

## 2. Frontend Next.js BFF API Proxy Routes (95)

BFF routes reside under `frontend/src/app/api/**/route.ts`, resolve HTTP-only cookies via `resolveAccessToken()`, and never expose long-lived credentials to browser JavaScript.

| Next.js BFF Route | HTTP Methods | Source Handler |
| :--- | :--- | :--- |
| `/api/admin/agency-payments/[reservationNumber]/approve` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/agency-payments/[reservationNumber]/approve/route.ts) |
| `/api/admin/agency-payments/[reservationNumber]/reject` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/agency-payments/[reservationNumber]/reject/route.ts) |
| `/api/admin/agency-payments/requests` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/agency-payments/requests/route.ts) |
| `/api/admin/availability/[blockId]` | `PATCH, DELETE` | [`route.ts`](../../frontend/src/app/api/admin/availability/[blockId]/route.ts) |
| `/api/admin/availability/history` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/availability/history/route.ts) |
| `/api/admin/availability` | `GET, POST` | [`route.ts`](../../frontend/src/app/api/admin/availability/route.ts) |
| `/api/admin/communications/outbox/[id]/retry` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/communications/outbox/[id]/retry/route.ts) |
| `/api/admin/communications/outbox/process` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/communications/outbox/process/route.ts) |
| `/api/admin/communications/outbox` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/communications/outbox/route.ts) |
| `/api/admin/communications/overview` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/communications/overview/route.ts) |
| `/api/admin/customers/[customerId]` | `PATCH` | [`route.ts`](../../frontend/src/app/api/admin/customers/[customerId]/route.ts) |
| `/api/admin/customers` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/customers/route.ts) |
| `/api/admin/dashboard/intelligence` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/intelligence/route.ts) |
| `/api/admin/dashboard/maintenance/overview` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/maintenance/overview/route.ts) |
| `/api/admin/dashboard/maintenance/records` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/maintenance/records/route.ts) |
| `/api/admin/dashboard/operations-risk/actions/cancel-expired` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/operations-risk/actions/cancel-expired/route.ts) |
| `/api/admin/dashboard/operations-risk/actions/flag-review` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/operations-risk/actions/flag-review/route.ts) |
| `/api/admin/dashboard/operations-risk/actions/resolve` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/operations-risk/actions/resolve/route.ts) |
| `/api/admin/dashboard/operations-risk/actions/send-reminder` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/operations-risk/actions/send-reminder/route.ts) |
| `/api/admin/dashboard/operations-risk/overview` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/operations-risk/overview/route.ts) |
| `/api/admin/dashboard/pricing-demand/overview` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/pricing-demand/overview/route.ts) |
| `/api/admin/dashboard/pricing-demand/recommendations/[id]/apply` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/pricing-demand/recommendations/[id]/apply/route.ts) |
| `/api/admin/dashboard/pricing-demand/recommendations/[id]/dismiss` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/pricing-demand/recommendations/[id]/dismiss/route.ts) |
| `/api/admin/dashboard/pricing-demand/recommendations/[id]/simulate` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/pricing-demand/recommendations/[id]/simulate/route.ts) |
| `/api/admin/dashboard/pricing-demand/rules/[ruleId]/rollback` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/pricing-demand/rules/[ruleId]/rollback/route.ts) |
| `/api/admin/dashboard/pricing-demand/rules` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/dashboard/pricing-demand/rules/route.ts) |
| `/api/admin/operations/[...segments]` | `GET, POST, PATCH, DELETE` | [`route.ts`](../../frontend/src/app/api/admin/operations/[...segments]/route.ts) |
| `/api/admin/operations/operations/[...segments]` | `GET, POST, PATCH, DELETE` | [`route.ts`](../../frontend/src/app/api/admin/operations/operations/[...segments]/route.ts) |
| `/api/admin/pricing/rules/[ruleId]/rollback` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/pricing/rules/[ruleId]/rollback/route.ts) |
| `/api/admin/pricing/rules/apply` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/pricing/rules/apply/route.ts) |
| `/api/admin/pricing/rules` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/pricing/rules/route.ts) |
| `/api/admin/pricing/status` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/pricing/status/route.ts) |
| `/api/admin/pricing/toggle` | `PATCH` | [`route.ts`](../../frontend/src/app/api/admin/pricing/toggle/route.ts) |
| `/api/admin/rentals/auto-activate` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/rentals/auto-activate/route.ts) |
| `/api/admin/rentals` | `GET, POST` | [`route.ts`](../../frontend/src/app/api/admin/rentals/route.ts) |
| `/api/admin/reservations/[reservationNumber]/edit` | `PATCH, POST` | [`route.ts`](../../frontend/src/app/api/admin/reservations/[reservationNumber]/edit/route.ts) |
| `/api/admin/reservations` | `GET, PATCH, DELETE` | [`route.ts`](../../frontend/src/app/api/admin/reservations/route.ts) |
| `/api/admin/security/activity` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/security/activity/route.ts) |
| `/api/admin/security/audit-logs` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/security/audit-logs/route.ts) |
| `/api/admin/security/overview` | `GET` | [`route.ts`](../../frontend/src/app/api/admin/security/overview/route.ts) |
| `/api/admin/settings` | `GET, PATCH` | [`route.ts`](../../frontend/src/app/api/admin/settings/route.ts) |
| `/api/admin/vehicles/brand-logo` | `POST, DELETE` | [`route.ts`](../../frontend/src/app/api/admin/vehicles/brand-logo/route.ts) |
| `/api/admin/vehicles/gallery` | `POST` | [`route.ts`](../../frontend/src/app/api/admin/vehicles/gallery/route.ts) |
| `/api/admin/vehicles/image` | `POST, DELETE` | [`route.ts`](../../frontend/src/app/api/admin/vehicles/image/route.ts) |
| `/api/admin/vehicles/media/[mediaId]` | `DELETE, PATCH` | [`route.ts`](../../frontend/src/app/api/admin/vehicles/media/[mediaId]/route.ts) |
| `/api/admin/vehicles` | `GET, POST, PATCH, DELETE` | [`route.ts`](../../frontend/src/app/api/admin/vehicles/route.ts) |
| `/api/auth/login` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/login/route.ts) |
| `/api/auth/logout` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/logout/route.ts) |
| `/api/auth/me` | `GET` | [`route.ts`](../../frontend/src/app/api/auth/me/route.ts) |
| `/api/auth/mfa/challenge` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/mfa/challenge/route.ts) |
| `/api/auth/mfa/enroll` | `POST, PUT` | [`route.ts`](../../frontend/src/app/api/auth/mfa/enroll/route.ts) |
| `/api/auth/mfa/recovery-codes` | `GET, POST` | [`route.ts`](../../frontend/src/app/api/auth/mfa/recovery-codes/route.ts) |
| `/api/auth/mfa/skip` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/mfa/skip/route.ts) |
| `/api/auth/mfa/status` | `GET` | [`route.ts`](../../frontend/src/app/api/auth/mfa/status/route.ts) |
| `/api/auth/mfa/step-up` | `POST, DELETE` | [`route.ts`](../../frontend/src/app/api/auth/mfa/step-up/route.ts) |
| `/api/auth/mfa/verify` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/mfa/verify/route.ts) |
| `/api/auth/passkeys/authenticate/options` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/passkeys/authenticate/options/route.ts) |
| `/api/auth/passkeys/authenticate/verify` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/passkeys/authenticate/verify/route.ts) |
| `/api/auth/passkeys/register/options` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/passkeys/register/options/route.ts) |
| `/api/auth/passkeys/register/verify` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/passkeys/register/verify/route.ts) |
| `/api/auth/passkeys` | `GET, DELETE` | [`route.ts`](../../frontend/src/app/api/auth/passkeys/route.ts) |
| `/api/auth/password-reset/confirm` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/password-reset/confirm/route.ts) |
| `/api/auth/password-reset/request` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/password-reset/request/route.ts) |
| `/api/auth/refresh` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/refresh/route.ts) |
| `/api/auth/register` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/register/route.ts) |
| `/api/auth/session` | `GET` | [`route.ts`](../../frontend/src/app/api/auth/session/route.ts) |
| `/api/auth/verify-email/confirm` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/verify-email/confirm/route.ts) |
| `/api/auth/verify-email/request` | `POST` | [`route.ts`](../../frontend/src/app/api/auth/verify-email/request/route.ts) |
| `/api/availability/alternatives` | `POST` | [`route.ts`](../../frontend/src/app/api/availability/alternatives/route.ts) |
| `/api/availability/check` | `POST` | [`route.ts`](../../frontend/src/app/api/availability/check/route.ts) |
| `/api/booking/quotes` | `POST` | [`route.ts`](../../frontend/src/app/api/booking/quotes/route.ts) |
| `/api/currency-rates` | `GET` | [`route.ts`](../../frontend/src/app/api/currency-rates/route.ts) |
| `/api/customer-profile` | `GET, POST, PATCH` | [`route.ts`](../../frontend/src/app/api/customer-profile/route.ts) |
| `/api/finance/agency-payment/request/[reservationNumber]` | `POST` | [`route.ts`](../../frontend/src/app/api/finance/agency-payment/request/[reservationNumber]/route.ts) |
| `/api/finance/confirm-card-payment/[reservationNumber]` | `POST` | [`route.ts`](../../frontend/src/app/api/finance/confirm-card-payment/[reservationNumber]/route.ts) |
| `/api/finance/me/[rentalId]/documents/[type]` | `GET` | [`route.ts`](../../frontend/src/app/api/finance/me/[rentalId]/documents/[type]/route.ts) |
| `/api/finance/me/payments/[paymentId]/receipt` | `GET` | [`route.ts`](../../frontend/src/app/api/finance/me/payments/[paymentId]/receipt/route.ts) |
| `/api/finance/me/reservations/[reservationNumber]` | `GET` | [`route.ts`](../../frontend/src/app/api/finance/me/reservations/[reservationNumber]/route.ts) |
| `/api/finance/me/reservations` | `GET` | [`route.ts`](../../frontend/src/app/api/finance/me/reservations/route.ts) |
| `/api/notifications/inbox/[[...segments]]` | `GET, PATCH` | [`route.ts`](../../frontend/src/app/api/notifications/inbox/[[...segments]]/route.ts) |
| `/api/notifications` | `GET` | [`route.ts`](../../frontend/src/app/api/notifications/route.ts) |
| `/api/premium/[...segments]` | `GET, POST` | [`route.ts`](../../frontend/src/app/api/premium/[...segments]/route.ts) |
| `/api/profile` | `GET, PATCH` | [`route.ts`](../../frontend/src/app/api/profile/route.ts) |
| `/api/rentals/me` | `GET` | [`route.ts`](../../frontend/src/app/api/rentals/me/route.ts) |
| `/api/reservations/by-number/[reservationNumber]/cancel` | `PATCH` | [`route.ts`](../../frontend/src/app/api/reservations/by-number/[reservationNumber]/cancel/route.ts) |
| `/api/reservations/by-number/[reservationNumber]/check-in-code` | `POST` | [`route.ts`](../../frontend/src/app/api/reservations/by-number/[reservationNumber]/check-in-code/route.ts) |
| `/api/reservations/by-number/[reservationNumber]/checkout` | `POST` | [`route.ts`](../../frontend/src/app/api/reservations/by-number/[reservationNumber]/checkout/route.ts) |
| `/api/reservations/by-number/[reservationNumber]` | `GET` | [`route.ts`](../../frontend/src/app/api/reservations/by-number/[reservationNumber]/route.ts) |
| `/api/reservations` | `GET, POST` | [`route.ts`](../../frontend/src/app/api/reservations/route.ts) |
| `/api/vehicles/[vehicleId]/agency` | `GET` | [`route.ts`](../../frontend/src/app/api/vehicles/[vehicleId]/agency/route.ts) |
| `/api/vehicles/[vehicleId]/availability-calendar` | `GET` | [`route.ts`](../../frontend/src/app/api/vehicles/[vehicleId]/availability-calendar/route.ts) |
| `/api/vehicles/available` | `GET` | [`route.ts`](../../frontend/src/app/api/vehicles/available/route.ts) |
| `/api/vehicles/brands` | `GET` | [`route.ts`](../../frontend/src/app/api/vehicles/brands/route.ts) |
| `/api/vehicles/catalog` | `GET` | [`route.ts`](../../frontend/src/app/api/vehicles/catalog/route.ts) |
| `/api/vehicles/media/[vehicleId]` | `GET` | [`route.ts`](../../frontend/src/app/api/vehicles/media/[vehicleId]/route.ts) |
