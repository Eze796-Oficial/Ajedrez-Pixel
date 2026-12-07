import React, { useMemo, useState } from 'react';
import { Lock, Pencil, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import {
  ACHIEVEMENTS,
  type AchievementCategory,
  type AchievementDef,
  type UnlockedAchievementsMap,
} from '../achievements/achievements';
import { PixelCrownEmblem, PixelMittensAvatar, PixelPiece } from './PixelPieces';

interface AchievementsModalProps {
  isOpen: boolean;
  unlockedMap: UnlockedAchievementsMap;
  isInEditorMode?: boolean;
  onClose: () => void;
  onReset: () => void;
}

type FilterTab = 'all' | AchievementCategory;

function AchievementSprite({ def }: { def: AchievementDef }) {
  if (def.icon === 'crown') {
    return <PixelCrownEmblem className="w-full h-full" />;
  }
  if (def.icon === 'mittens') {
    return <PixelMittensAvatar intense className="w-full h-full" />;
  }
  return <PixelPiece type={def.icon} color={def.iconColor} />;
}

function formatUnlockDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return '';
  }
}

export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  isOpen,
  unlockedMap,
  isInEditorMode = false,
  onClose,
  onReset,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [filter, setFilter] = useState<FilterTab>('all');

  const filteredAchievements = useMemo(() => {
    if (filter === 'all') return ACHIEVEMENTS;
    return ACHIEVEMENTS.filter((a) => a.category === filter);
  }, [filter]);

  if (!isOpen) return null;

  const unlockedCount = ACHIEVEMENTS.filter((a) => Boolean(unlockedMap[a.id])).length;
  const totalCount = ACHIEVEMENTS.length;
  const progressPct = Math.round((unlockedCount / totalCount) * 100);

  const tabCounts: Record<FilterTab, { done: number; total: number }> = {
    all: { done: unlockedCount, total: totalCount },
    official: {
      done: ACHIEVEMENTS.filter((a) => a.category === 'official' && unlockedMap[a.id]).length,
      total: ACHIEVEMENTS.filter((a) => a.category === 'official').length,
    },
    editor: {
      done: ACHIEVEMENTS.filter((a) => a.category === 'editor' && unlockedMap[a.id]).length,
      total: ACHIEVEMENTS.filter((a) => a.category === 'editor').length,
    },
    secret: {
      done: ACHIEVEMENTS.filter((a) => a.category === 'secret' && unlockedMap[a.id]).length,
      total: ACHIEVEMENTS.filter((a) => a.category === 'secret').length,
    },
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Logros de Ajedrez Pixel"
      className="fixed inset-0 z-50 bg-[#0B0A10]/85 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="pixel-panel w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-pixel-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b-2 border-[#2D293D] bg-[#171520] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 bg-[#242031] border-2 border-[#E5A93B] flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4 text-[#E5A93B]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-pixel text-sm sm:text-base text-[#FFF3D1] leading-none">
                LOGROS
              </h2>
              <p className="text-[11px] text-[#A8A0B8] mt-1 font-mono-tabular">
                {unlockedCount} / {totalCount} desbloqueados · {progressPct}%
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar logros"
            className="p-1.5 bg-[#252232] hover:bg-[#312D42] border border-[#38334B] text-[#E6DFD3]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Progress strip, anti-cheat note & category filter */}
        <div className="px-4 py-2.5 border-b border-[#282436] bg-[#15131C] space-y-2.5 shrink-0">
          <div className="h-2.5 w-full bg-[#100F16] border border-[#2F2B42] overflow-hidden">
            <div
              className="h-full bg-[#E5A93B] transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <p className="text-xs text-[#B5AEC4] leading-snug">
            {isInEditorMode
              ? 'Modo Editor / Entrenamiento: los logros oficiales están protegidos contra trampas aquí; solo aplican sus logros y secretos propios.'
              : 'Los logros oficiales requieren jugar 1 Jugador, 1 vs 1 o Coop vs IA. Editor y Entrenamiento tienen sus propios desafíos especiales.'}
          </p>

          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'official', label: 'Oficiales' },
                { id: 'editor', label: 'Editor' },
                { id: 'secret', label: 'Easter Eggs' },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              const counts = tabCounts[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`py-1.5 px-2 border text-[11px] font-semibold transition-colors whitespace-nowrap flex items-center justify-center gap-1 ${
                    active
                      ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                      : 'bg-[#191722] border-[#2E2A3F] text-[#9E97B0] hover:text-[#E6DFD3]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono-tabular text-[10px] opacity-75">
                    {counts.done}/{counts.total}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Achievement list */}
        <div className="flex-1 min-h-0 overflow-y-auto pixel-scroll p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filteredAchievements.map((def) => {
            const unlockedAt = unlockedMap[def.id];
            const isUnlocked = Boolean(unlockedAt);
            const hideSecretDetails = Boolean(def.secret && !isUnlocked);

            return (
              <div
                key={def.id}
                className={`p-3 border-2 flex items-start gap-3 transition-colors ${
                  isUnlocked
                    ? def.secret
                      ? 'bg-[#262135] border-[#E5A93B]'
                      : def.category === 'editor'
                        ? 'bg-[#1F2731] border-[#4B7FA8]'
                        : 'bg-[#222030] border-[#4E6B5B]'
                    : 'bg-[#15131C] border-[#292538]'
                }`}
              >
                <div
                  className={`w-10 h-10 border-2 p-1.5 shrink-0 flex items-center justify-center ${
                    isUnlocked
                      ? 'bg-[#14131B] border-[#E5A93B]'
                      : 'bg-[#111017] border-[#2C283B]'
                  }`}
                >
                  {hideSecretDetails ? (
                    <Lock className="w-4 h-4 text-[#6F6883]" />
                  ) : (
                    <div
                      className={
                        isUnlocked
                          ? 'w-full h-full'
                          : 'w-full h-full opacity-35 grayscale'
                      }
                    >
                      <AchievementSprite def={def} />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={`text-xs font-bold leading-snug ${
                        isUnlocked ? 'text-[#FFF3D1]' : 'text-[#9F98B0]'
                      }`}
                    >
                      {hideSecretDetails ? 'Secreto oculto' : def.title}
                    </h3>
                    {def.secret ? (
                      <span
                        title="Easter Egg"
                        className={`text-[10px] font-semibold flex items-center gap-0.5 shrink-0 ${
                          isUnlocked ? 'text-[#E5A93B]' : 'text-[#736C87]'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Easter Egg</span>
                      </span>
                    ) : def.category === 'editor' ? (
                      <span
                        title="Modo Editor"
                        className={`text-[10px] font-semibold flex items-center gap-0.5 shrink-0 ${
                          isUnlocked ? 'text-[#73B5E8]' : 'text-[#68798A]'
                        }`}
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Editor</span>
                      </span>
                    ) : null}
                  </div>

                  <p className="text-[11px] text-[#ACA4BD] mt-1 leading-snug">
                    {hideSecretDetails
                      ? def.secretHint || 'Descubre este secreto jugando...'
                      : def.description}
                  </p>

                  <p
                    className={`text-[10px] mt-1.5 font-mono-tabular ${
                      isUnlocked ? 'text-[#5FD38D]' : 'text-[#6A637D]'
                    }`}
                  >
                    {isUnlocked
                      ? `Desbloqueado · ${formatUnlockDate(unlockedAt)}`
                      : 'Bloqueado'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer actions */}
        <div className="px-4 py-2.5 border-t-2 border-[#2D293D] bg-[#171520] flex items-center justify-between gap-3 shrink-0">
          {confirmReset ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#FFD6D9]">¿Reiniciar todos tus logros?</span>
              <button
                type="button"
                onClick={() => {
                  onReset();
                  setConfirmReset(false);
                }}
                className="pixel-btn bg-[#D94854] text-white px-2.5 py-1 text-xs font-semibold"
              >
                Sí, reiniciar
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="pixel-btn bg-[#2A2638] text-[#E6DFD3] px-2.5 py-1 text-xs"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={unlockedCount === 0}
              className="text-xs text-[#9C95AD] hover:text-[#E6DFD3] disabled:opacity-40 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reiniciar progreso</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="pixel-btn bg-[#E5A93B] text-[#14131A] px-4 py-1.5 text-xs font-bold"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};

interface AchievementToastProps {
  achievement: AchievementDef | null;
  onDismiss: () => void;
}

export const AchievementToast: React.FC<AchievementToastProps> = ({
  achievement,
  onDismiss,
}) => {
  if (!achievement) return null;

  return (
    <div className="fixed top-4 right-4 z-[60] pointer-events-none max-w-xs w-[calc(100vw-2rem)]">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto pixel-panel border-[#E5A93B] p-3 flex items-center gap-3 animate-pixel-pop"
      >
        <div className="w-10 h-10 bg-[#14131B] border-2 border-[#E5A93B] p-1.5 shrink-0">
          <AchievementSprite def={achievement} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-pixel text-[10px] text-[#E5A93B] flex items-center gap-1">
            {achievement.secret ? (
              <Sparkles className="w-3 h-3 shrink-0" />
            ) : (
              <Trophy className="w-3 h-3 shrink-0" />
            )}
            <span>
              {achievement.secret
                ? 'EASTER EGG DESBLOQUEADO'
                : achievement.category === 'editor'
                  ? 'LOGRO DEL EDITOR'
                  : 'LOGRO DESBLOQUEADO'}
            </span>
          </p>
          <p className="text-xs font-bold text-[#FFF3D1] truncate mt-0.5">
            {achievement.title}
          </p>
          <p className="text-[11px] text-[#C2BAD0] leading-snug line-clamp-2">
            {achievement.description}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar notificación"
          className="text-[#8E87A0] hover:text-[#FFF3D1] p-0.5 self-start shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
