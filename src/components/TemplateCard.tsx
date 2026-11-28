import React from 'react';
import { Link } from 'react-router-dom';
import { Eye, Heart } from 'lucide-react';
import type { InvitationTemplate, Language } from '../types';
import { marketplaceStrings } from '../locales/marketplace';
import { TemplateArtwork } from './TemplateArtwork';
import { Badge } from './ui/Badge';

interface TemplateCardProps {
  template: InvitationTemplate;
  lang?: Language;
  onPreview?: (template: InvitationTemplate) => void;
  onFavorite?: (template: InvitationTemplate) => void;
}

export function TemplateCard({ template, lang = 'en', onPreview, onFavorite }: TemplateCardProps) {
  const s = marketplaceStrings(lang);
  const isFavorite = Boolean(template.isFavorite);

  return (
    <article className="group bg-white rounded-xl border border-[#E5E7EB] overflow-hidden flex flex-col hover:border-[#D4AF37] hover:shadow-md transition-all">
      <div className="p-4 bg-[#FAF8F2] relative">
        {template.preview_image_url ? (
          <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#F1EDE3]">
            <img
              src={template.preview_image_url}
              alt={`${template.name} invitation design preview`}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
            />
          </div>
        ) : (
          <TemplateArtwork template={template} compact />
        )}
        {onFavorite && (
          <button
            type="button"
            onClick={() => onFavorite(template)}
            title={isFavorite ? s.unfavorite : s.favorite}
            aria-label={isFavorite ? s.unfavorite : s.favorite}
            aria-pressed={isFavorite}
            className="absolute right-6 top-6 grid h-9 w-9 place-items-center rounded-full bg-white/90 border border-[#E5E7EB] shadow-sm cursor-pointer hover:border-[#D4AF37] transition-colors"
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-[#A85D70] text-[#A85D70]' : 'text-[#6B7280]'}`} />
          </button>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <span className="capitalize text-[#6B7280] font-medium truncate">
              {template.collection_slug?.replace(/-/g, ' ') || template.category_slug.replace(/-/g, ' ')}
            </span>
            <Badge tone={template.tier === 'free' ? 'success' : 'gold'} className="uppercase text-[11px]">
              {template.tier === 'free' ? s.free : s.premium}
            </Badge>
          </div>

          <h3 className="mt-2 type-card text-[#172554]">{template.name}</h3>
          <p className="mt-1.5 text-[14px] text-[#6B7280] line-clamp-2 leading-relaxed">
            {lang === 'rw' ? template.description_rw : template.description_en}
          </p>
          {Boolean(template.frameCount) && (
            <p className="mt-2 text-[11px] font-medium uppercase tracking-wide text-[#9A7B2C]">
              {lang === 'rw' ? `${template.frameCount} ibyuma by’ubutumire byahindurwa` : lang === 'fr' ? `${template.frameCount} cadres modifiables` : `${template.frameCount} editable frames`}
            </p>
          )}
          {Boolean(template.usage_count) && (
            <p className="mt-2 text-[11px] font-medium uppercase tracking-wide text-[#6B7280]">
              {template.usage_count} · {s.sortPopular.toLowerCase()}
            </p>
          )}
        </div>

        <div className="mt-5 pt-3.5 border-t border-[#E5E7EB] flex items-center justify-between gap-2">
          {onPreview ? (
            <button
              type="button"
              onClick={() => onPreview(template)}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#172554] hover:text-[#9A7B2C] cursor-pointer"
            >
              <Eye className="w-4 h-4" aria-hidden="true" /> {s.preview}
            </button>
          ) : (
            <Link
              to={`/templates?preview=${template.slug}`}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#172554] hover:text-[#9A7B2C]"
            >
              <Eye className="w-4 h-4" aria-hidden="true" /> {s.preview}
            </Link>
          )}
          <Link
            to={`/dashboard/designer?template=${template.slug}`}
            className="inline-flex items-center justify-center min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#172554] text-white text-[13px] font-semibold hover:bg-[#0F1B3D] transition-colors whitespace-nowrap"
          >
            {s.useTemplate}
          </Link>
        </div>
      </div>
    </article>
  );
}
