import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className="pixel-btn h-10 bg-[#2C283E]/95 text-[#FFF3D1] px-3 flex items-center gap-2 text-xs font-medium"
      >
        <Download className="w-4 h-4 text-[#5FD38D]" />
        <span className="whitespace-nowrap">Instalar App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="pixel-btn h-10 bg-[#232030]/90 text-[#FFF3D1] px-3 flex items-center gap-2 text-xs font-medium"
        >
          <Download className="w-4 h-4 text-[#E5A93B]" />
          <span className="whitespace-nowrap">Instalar en iOS</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Instalar Ajedrez Pixel en iPhone o iPad"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0A10]/85 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="pixel-panel w-full max-w-sm p-5 animate-pixel-pop"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="font-pixel text-sm text-[#FFF3D1]">Instalar en iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar"
                  className="p-1 bg-[#252232] border border-[#38334B] text-[#E6DFD3]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#C8C1D6] leading-relaxed">
                1. Toca el botón <strong>Compartir</strong> en la barra de Safari.<br />
                2. Desliza hacia abajo y selecciona <strong>Añadir a pantalla de inicio</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="pixel-btn w-full mt-4 bg-[#E5A93B] text-[#14131A] py-2 text-xs font-bold"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
