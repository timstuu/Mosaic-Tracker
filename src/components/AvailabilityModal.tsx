import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clapperboard, Film, Loader2, MonitorPlay, Tv, X } from 'lucide-react';
import { MediaItem, MediaType } from '../types';
import { useAvailability } from '../hooks/useAvailability';

interface AvailabilityModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: MediaItem[];
  onItemClick: (item: MediaItem) => void;
  /** True while an entry opened from here is shown on top. Esc then belongs to that entry. */
  suspended?: boolean;
}

const CINEMA = 'cinema';

/**
 * "Wo läuft was?": the saved titles that run in cinemas or on a streaming service right now,
 * without opening each entry. The first view is the cinema list.
 */
export const AvailabilityModal: React.FC<AvailabilityModalProps> = ({ isOpen, onClose, items, onItemClick, suspended = false }) => {
  const [selected, setSelected] = useState<string>(CINEMA);
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const { cinemaItems, providerGroups, checked, total } = useAvailability(items, isOpen, includeCompleted);

  // Each new opening starts on the cinema view.
  useEffect(() => {
    if (isOpen) setSelected(CINEMA);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || suspended) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, suspended, onClose]);

  const selectedGroup = providerGroups.find(g => `p:${g.provider.name}` === selected);
  const shown = selected === CINEMA ? cinemaItems : selectedGroup?.items ?? [];
  const loading = checked < total;

  const chipClass = (active: boolean) =>
    `flex items-center gap-2 pl-1 pr-3 py-1 rounded-xl border whitespace-nowrap transition-colors flex-shrink-0 ${
      active ? 'bg-white/10 border-white/30 text-white' : 'bg-app-bg border-white/[0.06] text-zinc-300 hover:border-white/20'
    }`;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-stretch md:items-center justify-center md:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="relative w-full md:max-w-3xl md:max-h-[85vh] bg-secondary-accent md:border md:border-white/10 md:rounded-[2rem] p-5 md:p-8 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary-accent/20 rounded-xl text-primary-accent">
                  <MonitorPlay size={20} />
                </div>
                <h2 className="text-xl font-bold text-white tracking-tight">Wo läuft was?</h2>
              </div>
              <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-full text-zinc-500 transition-colors" title="Schließen">
                <X size={20} />
              </button>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1" style={{ scrollbarWidth: 'none' }}>
              <button onClick={() => setSelected(CINEMA)} className={chipClass(selected === CINEMA)}>
                <span className="w-6 h-6 rounded-md bg-amber-400/10 flex items-center justify-center">
                  <Clapperboard size={14} className="text-amber-400" />
                </span>
                <span className="text-xs">Im Kino</span>
                <span className="text-[10px] text-zinc-500">{cinemaItems.length}</span>
              </button>
              {providerGroups.map(({ provider, items: groupItems }) => (
                <button
                  key={provider.name}
                  onClick={() => setSelected(`p:${provider.name}`)}
                  className={chipClass(selected === `p:${provider.name}`)}
                >
                  {provider.logoUrl ? (
                    <img src={provider.logoUrl} alt="" loading="lazy" className="w-6 h-6 rounded-md" />
                  ) : (
                    <span className="w-6 h-6 rounded-md bg-white/5" />
                  )}
                  <span className="text-xs">{provider.name}</span>
                  <span className="text-[10px] text-zinc-500">{groupItems.length}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3 mt-2 mb-4 text-[11px] text-zinc-500">
              <span className="flex items-center gap-2">
                {loading && (
                  <>
                    <Loader2 size={12} className="animate-spin" /> Prüfe {checked} von {total} Titeln …
                  </>
                )}
              </span>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeCompleted}
                  onChange={e => setIncludeCompleted(e.target.checked)}
                  className="accent-primary-accent"
                />
                Auch gesehene
              </label>
            </div>

            <div className="flex-1 overflow-y-auto -mx-1 px-1">
              {shown.length === 0 ? (
                <div className="text-sm text-zinc-500 italic p-6 text-center bg-app-bg rounded-xl border border-white/[0.03]">
                  {selected === CINEMA
                    ? 'Gerade läuft keiner deiner Filme im Kino.'
                    : 'Keine Titel bei diesem Anbieter.'}
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-x-3 gap-y-4 items-start">
                  {shown.map(item => (
                    <button
                      key={item.id}
                      // The entry opens on top (higher z-index); closing it returns here.
                      onClick={() => onItemClick(item)}
                      title={item.title}
                      className="text-left group flex flex-col justify-start"
                    >
                      <div className="relative w-full aspect-[2/3] rounded-lg overflow-hidden shadow-lg shadow-black/40 border border-white/10">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full bg-white/5 flex items-center justify-center text-zinc-500">
                            {item.type === MediaType.SHOW ? <Tv size={24} /> : <Film size={24} />}
                          </div>
                        )}
                      </div>
                      <span className="block mt-1.5 text-[11px] text-zinc-300 line-clamp-2">{item.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="mt-3 text-[9px] text-zinc-600">Daten: TMDB und JustWatch, nur Abo-Dienste in DE</p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
