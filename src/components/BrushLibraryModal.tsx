import React, { useMemo, useState } from 'react';
import { Search, X, Check } from 'lucide-react';
import {
  BRUSH_CATALOG,
  BRUSH_CATEGORIES,
  BrushCategory,
  BrushDefinition,
} from '../utils/brushCatalog';
import { getBrushPreviewDataUrl } from '../utils/brushRenderer';
import { BrushPreset } from '../types/animation';

interface BrushLibraryModalProps {
  activePreset: BrushPreset;
  onSelectBrush: (brush: BrushDefinition) => void;
  onClose: () => void;
}

export const BrushLibraryModal: React.FC<BrushLibraryModalProps> = ({
  activePreset,
  onSelectBrush,
  onClose,
}) => {
  const [category, setCategory] = useState<BrushCategory>('all');
  const [query, setQuery] = useState('');

  const filteredBrushes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BRUSH_CATALOG.filter((b) => {
      const catMatch = category === 'all' || b.category === category;
      const textMatch =
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [category, query]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/55 backdrop-blur-[1px] flex items-center justify-end pr-[284px] pl-16 py-14 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] max-h-full bg-[#1B1D22] border border-[#323642] rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-[#2A2D36] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#F5F7FA]">
              Brush Library
            </h2>
            <p className="text-[11px] text-[#8D95A5]">
              Choose from 40 brushes or customize in Brush Settings
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close brush library"
            className="p-1.5 rounded-md text-[#8D95A5] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Category Filter */}
        <div className="p-3 border-b border-[#252831] space-y-2.5 bg-[#17191E]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#7E8696] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search brushes (e.g. halftone, 6B, ink, sparks)..."
              className="w-full bg-[#121317] border border-[#2B2F3A] rounded-md pl-8 pr-7 py-1.5 text-xs text-[#EEF0F4] placeholder:text-[#6B7282] focus:outline-none focus:border-[#F05438]"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7E8696] hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {BRUSH_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F05438] text-white'
                      : 'bg-[#22252D] text-[#A2AAB9] hover:text-white hover:bg-[#2B2F39]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable 40-Brush List */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          {filteredBrushes.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#838B9B]">
              No brushes match “{query}”.
            </div>
          ) : (
            filteredBrushes.map((brush) => {
              const isSelected = brush.id === activePreset;
              const previewUrl = getBrushPreviewDataUrl(brush.id);

              return (
                <button
                  key={brush.id}
                  onClick={() => {
                    onSelectBrush(brush);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#282C36] border-[#F05438] text-white'
                      : 'bg-[#16181D] border-[#252831] hover:border-[#3A3F4D] hover:bg-[#1E2128]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#F1F3F7] truncate">
                        {brush.name}
                      </span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[#F05438] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#858D9E] truncate mt-0.5">
                      {brush.description}
                    </p>
                  </div>

                  {/* Live Stroke Preview */}
                  <div className="w-[126px] h-[34px] rounded bg-[#111216] border border-[#262932] shrink-0 flex items-center justify-center overflow-hidden">
                    {previewUrl && (
                      <img
                        src={previewUrl}
                        alt={`${brush.name} stroke`}
                        draggable={false}
                        className="w-full h-full object-contain"
                      />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
