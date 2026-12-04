# Resident Portal Payments (Stripe Checkout Sandbox)

Hosted Stripe Checkout integration for the Jay Group Resident Portal.

## Flows

1. **Extra key (`/resident-portal/dashboard/extra-key`)**
   - Immediate charge (`capture_method: "automatic"`).
   - Triggered when the resident presses **Send request**.
   - Server computes total from `portalDemoData.keys` (`$25/key`, max `4`).
   - Reuses an existing open Checkout session if the resident retries an identical unpaid request.
   - Paid key requests transition to `paid_pending_pickup` (`Paid`) and move to card payment history on **Payments**.

2. **Book a space (`/resident-portal/dashboard/amenities`)**
   - Paid spaces (e.g., **Resident Lounge**) place a card authorization hold (`capture_method: "manual"`).
   - Triggered when the resident accepts the terms checkbox and presses **Confirm reservation**.
   - Free spaces bypass Stripe completely and keep the standard request flow.
   - Once authorized, the booking moves to `pending_approval` (`Card hold placed — awaiting approval`) with `approvalDeadline = min(capture_before - 1 day, createdAt + BOOKING_APPROVAL_DAYS)`.
   - Staff approves → captures the hold (`Approved — charged {total}`).
   - Staff declines or approval window expires → releases the hold (`Declined — hold released`).
   - Resident cancels:
     - While `authorized` → releases the hold immediately.
     - While `captured` → computes refund from space pricing (`freeCancellationDays` / `lateCancellationFeeCents`).

## Cómo probar

Prerrequisitos previos (solo una vez): tener Stripe CLI instalado, haber ejecutado `stripe login` y tener tu clave `sk_test_...` configurada en `.env.local` como `STRIPE_SECRET_KEY`.

1. `npm run stripe:setup` *(una vez)* — sube el logo y el ícono de `public/brand/` a Stripe y guarda `STRIPE_BRAND_LOGO_FILE` / `STRIPE_BRAND_ICON_FILE` en `.env.local` (idempotente).
2. `npm run stripe:secret` *(una vez)* — obtiene el secreto de firma local con `stripe listen --print-secret` y actualiza `STRIPE_WEBHOOK_SECRET` en `.env.local`.
3. `npm run dev:pay` — inicia Next.js (`localhost:3000`) y el listener de webhooks (`stripe listen --forward-to localhost:3000/api/stripe/webhook`) juntos.
4. Pagar con la tarjeta de prueba `4242 4242 4242 4242` (cualquier fecha futura y CVC `424`).

Usa el botón **Payments** en la barra superior de **Demo controls** (visible solo fuera de producción) para aprobar/capturar reservas, rechazar/liberar retenciones, emitir reembolsos o expirar retenciones al instante contra el sandbox real de Stripe.

## Mock Mode (sin Stripe)

Si estableces `PAYMENTS_MODE=mock` en `.env.local` (o no configuras `STRIPE_SECRET_KEY`), el portal usa `MockGateway` y redirige a `/resident-portal/dashboard/checkout/mock?session=...`, donde puedes simular **Pay (test)**, **Decline (test)** y **Cancel**.

## Seguridad y restricciones de sandbox

- Todos los scripts (`stripe:setup`, `stripe:secret`, `stripe:listen`) y `src/lib/env.ts` rechazan claves que no empiecen con `sk_test_` (salvo `PAYMENTS_ALLOW_LIVE=true`, no habilitado en esta fase).
- El cliente nunca envía montos, precios ni IDs de pago para cobrar; todo se calcula en el servidor en centavos enteros.
- El webhook (`/api/stripe/webhook`) está excluido de `src/proxy.ts`, valida la firma con `stripe.webhooks.constructEvent` sobre el cuerpo crudo (`req.text()`), es idempotente por `event.id` y sincroniza el estado consultando Stripe directamente (`syncCheckout`).
- Límite de tasa en memoria: máximo 5 sesiones de Checkout por residente cada 10 minutos.

## Checklist antes de pasar a producción

- **Base de datos real:** `PaymentRepository` (`src/lib/payments/repository.ts`) y `PortalRepository` (`src/lib/portal/repository.ts`) viven actualmente en memoria (`globalThis`). En producción deben migrarse a la base de datos real manteniendo control de concurrencia optimista (`version`) e idempotencia de eventos de webhook (`processed_stripe_events`).
- **Cron de expiración:** `releaseExpiredAuthorizations()` actualmente se invoca de forma perezosa al cargar el dashboard. En producción debe ejecutarse además desde un cron programado (p. ej., cada hora).
- **Recibos por correo:** activar recibos automáticos en el Dashboard de Stripe (Settings → Emails).
- **Disputas (`charge.dispute.created`):** conectar alerta al equipo de administración cuando un pago se marque con `needsReview: true`.
- **Confirmaciones con cliente (`TODO(client)`):**
  - Confirmar `BOOKING_APPROVAL_DAYS` (actualmente `5` días).
  - Confirmar si `branding_settings.display_name` en Checkout debe ser `"The Jay Group"` o el nombre del edificio (`"The Fleet Brooklyn"`).
