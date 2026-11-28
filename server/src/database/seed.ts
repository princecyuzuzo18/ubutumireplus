import bcrypt from 'bcryptjs';
import { env } from '../config/env.ts';
import { execute, nowSql, query, queryOne } from './db.ts';
import { LEGACY_STARTER_CATEGORY_SLUGS, MAIN_EVENT_CATEGORIES } from './seedCategoriesData.ts';
import { INITIAL_TEMPLATES } from './seedTemplates.ts';
import {
  MARKETPLACE_COLLECTIONS,
  MARKETPLACE_TEMPLATES,
  buildMarketplaceLayout,
} from './seedMarketplaceTemplates.ts';
import { syncCategoryTranslation } from '../utils/categoryTranslations.ts';
import { SERVICE_CATEGORIES } from './seedServiceCategories.ts';
import { withUniversalFrames } from '../../../shared/templateFrames.ts';

const ROLES = [
  { name: 'super_admin', label: 'Platform Super Admin', description: 'Full platform governance and configuration' },
  { name: 'organizer', label: 'Event Organizer', description: 'Owns an organization and manages events, guests, and designs' },
  { name: 'event_manager', label: 'Event Manager', description: 'Manages assigned events and guest lists' },
  { name: 'photographer', label: 'Photographer', description: 'Uploads and curates event photographs' },
  { name: 'guest_manager', label: 'Guest Manager', description: 'Handles guest responses, gifts and check-in support' },
  { name: 'decoration_coordinator', label: 'Decoration Coordinator', description: 'Coordinates décor tasks and visual details' },
  { name: 'finance_manager', label: 'Finance Manager', description: 'Tracks event budgets, expenses and ticket income' },
  { name: 'invitation_designer', label: 'Invitation Designer', description: 'Designs and edits event invitations' },
  { name: 'checkin_staff', label: 'Check-in Staff', description: 'Scans QR codes and registers guest attendance' },
  { name: 'guest', label: 'Guest', description: 'Views personalized invitation and submits RSVP' },
];

const PERMISSIONS = [
  { name: 'admin.access', description: 'Access Super Admin dashboard' },
  { name: 'admin.users.manage', description: 'Manage platform users and suspend/reactivate accounts' },
  { name: 'admin.settings.manage', description: 'Configure platform settings, plans, categories, and templates' },
  { name: 'events.create', description: 'Create new events' },
  { name: 'events.edit', description: 'Edit organization events' },
  { name: 'events.delete', description: 'Delete organization events' },
  { name: 'designer.edit', description: 'Use invitation designer' },
  { name: 'guests.manage', description: 'Add, import, edit, and delete guests' },
  { name: 'invitations.send', description: 'Generate and share guest invitations' },
  { name: 'checkin.scan', description: 'Verify guest QR codes and mark attendance' },
  { name: 'analytics.view', description: 'View event analytics and export reports' },
  { name: 'team.manage', description: 'Manage organization team members' },
  { name: 'websites.manage', description: 'Create and publish event mini-websites' },
  { name: 'planning.manage', description: 'Manage event tasks, timelines and reminders' },
  { name: 'expenses.manage', description: 'Manage event budgets and expenses' },
  { name: 'gallery.manage', description: 'Manage event galleries and photo approvals' },
  { name: 'gifts.manage', description: 'Manage digital gift registries' },
  { name: 'tickets.manage', description: 'Configure and manage digital tickets' },
  { name: 'tickets.validate', description: 'Validate tickets and record attendance' },
  { name: 'marketplace.manage', description: 'Create and manage service provider profiles' },
  { name: 'rsvps.manage', description: 'Review public RSVPs and guest responses' },
];

const ROLE_PERMISSIONS_MAP: Record<string, string[]> = {
  super_admin: PERMISSIONS.map((p) => p.name),
  organizer: [
    'events.create',
    'events.edit',
    'events.delete',
    'designer.edit',
    'guests.manage',
    'invitations.send',
    'checkin.scan',
    'analytics.view',
    'team.manage',
    'websites.manage',
    'planning.manage',
    'expenses.manage',
    'gallery.manage',
    'gifts.manage',
    'tickets.manage',
    'tickets.validate',
    'marketplace.manage',
    'rsvps.manage',
  ],
  event_manager: [
    'events.edit',
    'guests.manage',
    'invitations.send',
    'checkin.scan',
    'analytics.view',
    'websites.manage',
    'planning.manage',
    'gallery.manage',
    'gifts.manage',
    'tickets.manage',
    'rsvps.manage',
  ],
  photographer: ['gallery.manage', 'websites.manage'],
  guest_manager: ['rsvps.manage', 'gifts.manage', 'checkin.scan', 'tickets.validate'],
  decoration_coordinator: ['planning.manage', 'gallery.manage', 'websites.manage'],
  finance_manager: ['expenses.manage', 'tickets.manage', 'analytics.view'],
  invitation_designer: ['designer.edit'],
  checkin_staff: ['checkin.scan', 'tickets.validate'],
  guest: [],
};


const PLANS = [
  {
    code: 'FREE',
    name_en: 'Free',
    name_rw: 'Ubuntu',
    description_en: 'For intimate gatherings and first-time event organizers.',
    description_rw: 'Ku birori bito no gutangira gukoresha urubuga.',
    price_rwf: 0,
    duration_days: 30,
    event_limit: 2,
    invitation_limit: 50,
    storage_limit_mb: 25,
    team_member_limit: 1,
    sort_order: 1,
    features: ['Up to 2 active events', 'Up to 50 personalized invitations', 'Basic free templates', 'Online RSVP & QR passes'],
  },
  {
    code: 'STARTER',
    name_en: 'Starter',
    name_rw: 'Itangiriro',
    description_en: 'For weddings, graduations, and growing family celebrations.',
    description_rw: 'Ku bukwe, gusoza amashuri n’ibirori by’imiryango.',
    price_rwf: 15000,
    duration_days: 30,
    event_limit: 5,
    invitation_limit: 250,
    storage_limit_mb: 150,
    team_member_limit: 3,
    sort_order: 2,
    features: ['Up to 5 active events', 'Up to 250 personalized invitations', 'All premium templates', 'CSV/Excel guest import & PNG/PDF export'],
  },
  {
    code: 'PROFESSIONAL',
    name_en: 'Professional',
    name_rw: 'Umunyamwuga',
    description_en: 'For event planners, large weddings, and organizations.',
    description_rw: 'Ku bategura ibirori binini n’abanyamwuga.',
    price_rwf: 45000,
    duration_days: 30,
    event_limit: 20,
    invitation_limit: 1500,
    storage_limit_mb: 1024,
    team_member_limit: 10,
    sort_order: 3,
    features: ['Up to 20 active events', 'Up to 1,500 invitations/month', 'Team roles & QR check-in staff', 'Advanced analytics & contributions module'],
  },
  {
    code: 'BUSINESS',
    name_en: 'Business',
    name_rw: 'Ubucuruzi',
    description_en: 'For corporate summits, institutions, and high-volume planners.',
    description_rw: 'Ku bigo binini, inama mpuzamahanga n’abategura ibirori byinshi.',
    price_rwf: 120000,
    duration_days: 30,
    event_limit: 100,
    invitation_limit: 10000,
    storage_limit_mb: 5120,
    team_member_limit: 30,
    sort_order: 4,
    features: ['Up to 100 events', 'Up to 10,000 invitations', '30 team members & staff accounts', 'Priority support & full PDF/Excel reporting'],
  },
];

const DEFAULT_SETTINGS: Array<{ key: string; value: string; description: string }> = [
  { key: 'platform_name', value: 'UBUTUMIRE PLUS', description: 'Public brand name' },
  { key: 'slogan_en', value: 'Create. Invite. Celebrate.', description: 'English slogan' },
  { key: 'slogan_rw', value: 'Tegura. Tumira. Twishimane.', description: 'Kinyarwanda slogan' },
  { key: 'default_currency', value: 'RWF', description: 'Primary currency' },
  { key: 'supported_currencies', value: 'RWF,USD,EUR,KES,UGX', description: 'Comma-separated supported currencies' },
  { key: 'default_language', value: 'en', description: 'Default UI language' },
  { key: 'support_email', value: 'support@ubutumire.rw', description: 'Official support contact email' },
  { key: 'support_phone', value: '+250 788 000 000', description: 'Official support phone' },
  { key: 'payment_providers', value: 'mtn_momo,airtel_money,card_gateway', description: 'Enabled payment provider adapters' },
];

export async function runSeed(): Promise<void> {
  // 1. Roles
  for (const role of ROLES) {
    const existing = await queryOne<{ id: number }>('SELECT id FROM roles WHERE name = ?', [role.name]);
    if (!existing) {
      await execute('INSERT INTO roles (name, label, description) VALUES (?, ?, ?)', [
        role.name,
        role.label,
        role.description,
      ]);
    }
  }

  // 2. Permissions
  for (const perm of PERMISSIONS) {
    const existing = await queryOne<{ id: number }>('SELECT id FROM permissions WHERE name = ?', [perm.name]);
    if (!existing) {
      await execute('INSERT INTO permissions (name, description) VALUES (?, ?)', [perm.name, perm.description]);
    }
  }

  // 3. Role-Permissions
  for (const [roleName, permNames] of Object.entries(ROLE_PERMISSIONS_MAP)) {
    const role = await queryOne<{ id: number }>('SELECT id FROM roles WHERE name = ?', [roleName]);
    if (!role) continue;
    for (const permName of permNames) {
      const perm = await queryOne<{ id: number }>('SELECT id FROM permissions WHERE name = ?', [permName]);
      if (!perm) continue;
      const exists = await queryOne<{ role_id: number }>(
        'SELECT role_id FROM role_permissions WHERE role_id = ? AND permission_id = ?',
        [role.id, perm.id],
      );
      if (!exists) {
        await execute('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [role.id, perm.id]);
      }
    }
  }

  // 4. Expanded Event Categories, Subcategories & Bilingual Translations
  // Safely retire legacy starter slugs without deleting any rows referenced by existing events
  for (const legacySlug of LEGACY_STARTER_CATEGORY_SLUGS) {
    await execute('UPDATE event_categories SET is_active = 0 WHERE slug = ? AND is_custom = 0', [legacySlug]);
  }

  for (const cat of MAIN_EVENT_CATEGORIES) {
    let existingCat = await queryOne<{ id: number }>('SELECT id FROM event_categories WHERE slug = ?', [cat.slug]);
    let categoryId: number;
    if (!existingCat) {
      const ins = await execute(
        `INSERT INTO event_categories
          (slug, name_en, name_rw, description_en, description_rw, icon_name, image_url, is_custom, review_status, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'approved', 1, ?)`,
        [
          cat.slug,
          cat.name_en,
          cat.name_rw,
          cat.description_en,
          cat.description_rw,
          cat.icon_name,
          cat.image_url,
          cat.sort_order,
        ],
      );
      categoryId = ins.insertId;
    } else {
      categoryId = existingCat.id;
      await execute(
        `UPDATE event_categories
         SET image_url = COALESCE(image_url, ?), review_status = 'approved'
         WHERE id = ?`,
        [cat.image_url, categoryId],
      );
    }

    await syncCategoryTranslation({
      entityType: 'category',
      categoryId,
      languageCode: 'en',
      name: cat.name_en,
      description: cat.description_en,
    });
    await syncCategoryTranslation({
      entityType: 'category',
      categoryId,
      languageCode: 'rw',
      name: cat.name_rw,
      description: cat.description_rw,
    });

    for (let idx = 0; idx < cat.subcategories.length; idx++) {
      const sub = cat.subcategories[idx];
      const existingSub = await queryOne<{ id: number }>(
        'SELECT id FROM event_subcategories WHERE slug = ?',
        [sub.slug],
      );
      let subcategoryId: number;
      if (!existingSub) {
        const subIns = await execute(
          `INSERT INTO event_subcategories
            (category_id, slug, name_en, name_rw, description_en, description_rw, icon_name, is_active, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
          [
            categoryId,
            sub.slug,
            sub.name_en,
            sub.name_rw,
            sub.description_en,
            sub.description_rw,
            sub.icon_name,
            idx + 1,
          ],
        );
        subcategoryId = subIns.insertId;
      } else {
        subcategoryId = existingSub.id;
      }

      await syncCategoryTranslation({
        entityType: 'subcategory',
        subcategoryId,
        languageCode: 'en',
        name: sub.name_en,
        description: sub.description_en,
      });
      await syncCategoryTranslation({
        entityType: 'subcategory',
        subcategoryId,
        languageCode: 'rw',
        name: sub.name_rw,
        description: sub.description_rw,
      });
    }
  }

  // 5. Templates (12 distinct templates)
  for (const tpl of INITIAL_TEMPLATES) {
    const existing = await queryOne<{ id: number }>('SELECT id FROM templates WHERE slug = ?', [tpl.slug]);
    if (!existing) {
      const result = await execute(
        `INSERT INTO templates
          (slug, name, category_slug, description_en, description_rw, preview_image_url, primary_color, secondary_color, background_color, text_color, font_heading, font_body, tier, layout_config_json, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          tpl.slug,
          tpl.name,
          tpl.category_slug,
          tpl.description_en,
          tpl.description_rw,
          tpl.preview_image_url,
          tpl.primary_color,
          tpl.secondary_color,
          tpl.background_color,
          tpl.text_color,
          tpl.font_heading,
          tpl.font_body,
          tpl.tier,
          JSON.stringify(tpl.layout_config),
        ],
      );
      if (result.insertId) {
        await execute(
          'INSERT INTO template_sections (template_id, section_key, label, config_json, sort_order) VALUES (?, ?, ?, ?, ?)',
          [result.insertId, 'hero', 'Main Card', JSON.stringify(tpl.layout_config), 1],
        );
      }
    }
  }

  // 5b. Premium marketplace collections
  for (const collection of MARKETPLACE_COLLECTIONS) {
    const existing = await queryOne<{ id: number }>(
      'SELECT id FROM template_collections WHERE slug = ?',
      [collection.slug],
    );
    if (!existing) {
      await execute(
        `INSERT INTO template_collections
          (slug, name_en, name_rw, description_en, description_rw, accent_color, icon_name, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          collection.slug,
          collection.name_en,
          collection.name_rw,
          collection.description_en,
          collection.description_rw,
          collection.accent_color,
          collection.icon_name,
          collection.sort_order,
        ],
      );
    }
  }

  // 5c. 30 curated invitation templates with distinct visual signatures
  for (const seed of MARKETPLACE_TEMPLATES) {
    const layout = buildMarketplaceLayout(seed);
    let row = await queryOne<{ id: number }>('SELECT id FROM templates WHERE slug = ?', [seed.slug]);
    if (!row) {
      const inserted = await execute(
        `INSERT INTO templates
          (slug, name, category_slug, description_en, description_rw, preview_image_url,
           primary_color, secondary_color, background_color, text_color, font_heading, font_body,
           tier, layout_config_json, collection_slug, style, design_variant, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          seed.slug,
          seed.name,
          seed.category_slug,
          seed.description_en,
          seed.description_rw,
          `/api/public/templates/${seed.slug}/preview.svg`,
          seed.primary_color,
          seed.secondary_color,
          seed.background_color,
          seed.text_color,
          seed.font_heading,
          seed.font_body,
          seed.tier,
          JSON.stringify(layout),
          seed.collection_slug,
          seed.style,
          seed.visual.variant,
          MARKETPLACE_TEMPLATES.indexOf(seed) + 1,
        ],
      );
      row = { id: inserted.insertId };
      await execute(
        'INSERT INTO template_sections (template_id, section_key, label, config_json, sort_order) VALUES (?, ?, ?, ?, ?)',
        [row.id, 'main', 'Invitation Card', JSON.stringify(layout), 1],
      );
    } else {
      // Keep curated metadata in sync without overwriting an administrator's
      // custom design configuration.
      await execute(
        `UPDATE templates
         SET collection_slug = ?, style = ?, design_variant = ?, sort_order = ?,
             preview_image_url = COALESCE(preview_image_url, ?)
         WHERE id = ?`,
        [
          seed.collection_slug,
          seed.style,
          seed.visual.variant,
          MARKETPLACE_TEMPLATES.indexOf(seed) + 1,
          `/api/public/templates/${seed.slug}/preview.svg`,
          row.id,
        ],
      );
    }

    const categoryLink = await queryOne<{ id: number }>(
      'SELECT id FROM template_categories WHERE template_id = ? AND category_slug = ?',
      [row.id, seed.category_slug],
    );
    if (!categoryLink) {
      await execute(
        'INSERT INTO template_categories (template_id, category_slug, is_primary) VALUES (?, ?, 1)',
        [row.id, seed.category_slug],
      );
    }

    const translations: Array<{ language: string; name: string; description: string; custom: Record<string, string> }> = [
      {
        language: 'en',
        name: seed.name,
        description: seed.description_en,
        custom: { headline: layout.defaultHeadline, body: layout.defaultBody, kicker: layout.headerKicker },
      },
      {
        language: 'rw',
        name: seed.custom_heading_rw || seed.name,
        description: seed.description_rw,
        custom: {
          headline: seed.custom_heading_rw || layout.headerKickerRw || seed.name,
          body: seed.custom_body_rw || seed.description_rw,
          kicker: layout.headerKickerRw || layout.headerKicker,
        },
      },
    ];
    for (const translation of translations) {
      const existingTranslation = await queryOne<{ id: number }>(
        'SELECT id FROM template_translations WHERE template_id = ? AND language = ?',
        [row.id, translation.language],
      );
      if (!existingTranslation) {
        await execute(
          `INSERT INTO template_translations
            (template_id, language, name, description, custom_text_json)
           VALUES (?, ?, ?, ?, ?)`,
          [row.id, translation.language, translation.name, translation.description, JSON.stringify(translation.custom)],
        );
      }
    }
  }

  // Group the original catalogue into collections so every existing template
  // remains filterable in the upgraded marketplace.
  const legacyCollectionMap: Record<string, { collection: string; style: string }> = {
    'royal-gold-wedding': { collection: 'royal-wedding', style: 'luxury' },
    'modern-white-wedding': { collection: 'modern-minimal', style: 'minimal' },
    'african-heritage-wedding': { collection: 'african-luxury', style: 'heritage' },
    'traditional-rwandan-ceremony': { collection: 'rwandan-cultural-heritage', style: 'heritage' },
    'floral-romance': { collection: 'romantic-floral', style: 'romantic' },
    'black-luxury-celebration': { collection: 'royal-wedding', style: 'luxury' },
    'elegant-birthday': { collection: 'birthday-and-family', style: 'classic' },
    'kids-birthday': { collection: 'birthday-and-family', style: 'playful' },
    'graduation-excellence': { collection: 'academic-excellence', style: 'academic' },
    'church-celebration': { collection: 'religious-celebrations', style: 'religious' },
    'corporate-excellence': { collection: 'corporate-professional', style: 'corporate' },
    'baby-shower': { collection: 'birthday-and-family', style: 'romantic' },
    'cultural-imigongo-festival': { collection: 'rwandan-cultural-heritage', style: 'heritage' },
    'arena-concert-night': { collection: 'special-occasions', style: 'festive' },
    'community-charity-gala': { collection: 'special-occasions', style: 'luxury' },
    'memorial-serene-tribute': { collection: 'special-occasions', style: 'memorial' },
    'diplomatic-state-gala': { collection: 'royal-wedding', style: 'luxury' },
    'academic-convocation-honors': { collection: 'academic-excellence', style: 'academic' },
  };
  for (const legacy of INITIAL_TEMPLATES) {
    const mapping = legacyCollectionMap[legacy.slug];
    if (!mapping) continue;
    await execute(
      `UPDATE templates SET collection_slug = ?, style = ?, design_variant = COALESCE(design_variant, ?),
        preview_image_url = COALESCE(preview_image_url, ?)
       WHERE slug = ? AND collection_slug IS NULL`,
      [mapping.collection, mapping.style, legacy.layout_config.motif, legacy.preview_image_url, legacy.slug],
    );
    const link = await queryOne<{ id: number }>(
      'SELECT id FROM template_categories WHERE category_slug = ? AND template_id = (SELECT id FROM templates WHERE slug = ?)',
      [legacy.category_slug, legacy.slug],
    );
    if (!link) {
      await execute(
        `INSERT INTO template_categories (template_id, category_slug, is_primary)
         VALUES ((SELECT id FROM templates WHERE slug = ?), ?, 1)`,
        [legacy.slug, legacy.category_slug],
      );
    }
  }

  // 5d. Migrate every catalogue template into the universal frame engine.
  // Frame definitions are added alongside the existing canvas elements, so an
  // administrator's customised design is preserved exactly as it was saved.
  const catalogue = await query<{
    id: number;
    category_slug: string;
    layout_config_json: string;
  }>('SELECT id, category_slug, layout_config_json FROM templates');
  for (const template of catalogue) {
    let layout: Record<string, any> = {};
    try {
      layout = JSON.parse(template.layout_config_json || '{}');
    } catch {
      layout = {};
    }
    const upgraded = withUniversalFrames(layout, template.category_slug || '');
    await execute(
      'UPDATE templates SET layout_config_json = ?, frame_schema_version = ? WHERE id = ?',
      [JSON.stringify(upgraded), upgraded.schemaVersion, template.id],
    );
    await execute(
      'UPDATE template_sections SET config_json = ? WHERE template_id = ?',
      [JSON.stringify(upgraded), template.id],
    );
  }

  // 6. Subscription Plans
  for (const plan of PLANS) {
    const existing = await queryOne<{ id: number }>('SELECT id FROM subscription_plans WHERE code = ?', [plan.code]);
    if (!existing) {
      await execute(
        `INSERT INTO subscription_plans
          (code, name_en, name_rw, description_en, description_rw, price_rwf, duration_days, event_limit, invitation_limit, storage_limit_mb, team_member_limit, features_json, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          plan.code,
          plan.name_en,
          plan.name_rw,
          plan.description_en,
          plan.description_rw,
          plan.price_rwf,
          plan.duration_days,
          plan.event_limit,
          plan.invitation_limit,
          plan.storage_limit_mb,
          plan.team_member_limit,
          JSON.stringify(plan.features),
          plan.sort_order,
        ],
      );
    }
  }

  // 7. Default Platform Settings
  for (const s of DEFAULT_SETTINGS) {
    const existing = await queryOne<{ setting_key: string }>(
      'SELECT setting_key FROM platform_settings WHERE setting_key = ?',
      [s.key],
    );
    if (!existing) {
      await execute(
        'INSERT INTO platform_settings (setting_key, setting_value, description) VALUES (?, ?, ?)',
        [s.key, s.value, s.description],
      );
    }
  }

  // 7b. Service marketplace categories only — never seed provider or review rows.
  for (const [index, category] of SERVICE_CATEGORIES.entries()) {
    const existing = await queryOne<{ id: number }>(
      'SELECT id FROM service_categories WHERE slug = ?',
      [category.slug],
    );
    if (existing) {
      await execute(
        `UPDATE service_categories SET name_en = ?, name_rw = ?, description_en = ?, description_rw = ?,
          icon_name = ?, sort_order = ?, is_active = 1, updated_at = ? WHERE id = ?`,
        [category.name_en, category.name_rw, category.description_en, category.description_rw, category.icon_name, index + 1, nowSql(), existing.id],
      );
    } else {
      await execute(
        `INSERT INTO service_categories
          (slug, name_en, name_rw, description_en, description_rw, icon_name, sort_order, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [category.slug, category.name_en, category.name_rw, category.description_en, category.description_rw, category.icon_name, index + 1, nowSql(), nowSql()],
      );
    }
  }

  // 8. Optional ENV-configured Super Admin bootstrap (if ADMIN_BOOTSTRAP_PASSCODE is provided)
  if (env.adminBootstrapPasscode) {
    const adminRole = await queryOne<{ id: number }>('SELECT id FROM roles WHERE name = ?', ['super_admin']);
    const existingAdmin = await queryOne<{ id: number }>('SELECT id FROM users WHERE email = ?', ['admin@ubutumire.rw']);
    const hash = await bcrypt.hash(env.adminBootstrapPasscode, 12);
    if (!existingAdmin && adminRole) {
      const inserted = await execute(
        `INSERT INTO users (first_name, last_name, email, phone, country, preferred_language, password_hash, status, email_verified, must_change_password)
         VALUES ('Platform', 'Administrator', 'admin@ubutumire.rw', '+250788000001', 'Rwanda', 'en', ?, 'active', 1, 1)`,
        [hash],
      );
      await execute('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [inserted.insertId, adminRole.id]);
    } else if (existingAdmin) {
      await execute('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?', [
        hash,
        existingAdmin.id,
      ]);
    }
  }
}
