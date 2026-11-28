# UBUTUMIRE PLUS — Database Schema (`ubutumire_plus_db`)

All tables include `created_at` and `updated_at` timestamps, primary keys, foreign keys with appropriate `ON DELETE` rules, unique constraints, and query indexes.

## Core Tables
- **Identity & RBAC**: `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `password_reset_tokens`, `email_verification_tokens`
- **Multi-Tenant Organizations**: `organizations`, `organization_members`
- **Events**: `event_categories`, `events`, `event_schedules`
- **Templates & Designer**: `templates`, `template_sections`, `template_favorites`, `invitation_designs`, `invitation_design_elements`, `invitation_design_snapshots`, `invitation_personalizations`, `media`. Universal frame definitions live in `templates.layout_config_json.frames` and `invitation_designs.design_json.frames`; existing catalogues, designs, favorites, versions and usage rows are reused rather than duplicated.
- **Guests, Invitations & Check-in**: `guest_groups`, `guests`, `invitations`, `invitation_deliveries`, `rsvps`, `qr_codes`, `check_ins`
- **Billing, Contributions & Governance**: `subscription_plans`, `subscriptions`, `payments`, `contributions`, `notifications`, `activity_logs`, `platform_settings`

Migration files are located in `server/migrations/`:
- `001_schema_sqlite.sql`
- `mariadb/001_schema.sql`
