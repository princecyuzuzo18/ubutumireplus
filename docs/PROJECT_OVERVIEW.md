# UBUTUMIRE PLUS — Project Overview

## Vision
UBUTUMIRE PLUS enables organizers across Rwanda and Africa to design digital invitations, manage guests, send personalized invitation links, track RSVPs, verify entry via QR codes, accept optional event contributions, and monitor event analytics in English and Kinyarwanda.

## Roles & Access Control (RBAC)
1. **Super Admin (`super_admin`)**: Platform governance, users, organizers, events, templates, categories, subscription plans, payments, reports, activity logs, and settings.
2. **Event Organizer (`organizer`)**: Isolated organization workspace for creating events, designing invitations, managing guests, team members, RSVPs, check-ins, contributions, and analytics.
3. **Event Manager (`event_manager`)**: Manages assigned organization events, guest lists, and RSVP monitoring.
4. **Invitation Designer (`invitation_designer`)**: Edits invitation designs and layouts for assigned organization events.
5. **Check-in Staff (`checkin_staff`)**: Scans guest QR codes and verifies attendance at event entrances.
6. **Guest (`guest`)**: Accesses personalized public invitation via cryptographic token without registration, submits RSVP, views QR pass, and optionally contributes.
