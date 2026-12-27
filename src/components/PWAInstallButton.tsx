import React, { useEffect, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { sound } from '../utils/audio';
import { Download, Share2, PlusSquare, X, CheckCircle2, Smartphone, ExternalLink } from 'lucide-react';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'prominent' | 'dock';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState<boolean>(false);
  const [installSuccess, setInstallSuccess] = useState<boolean>(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  // If already running as an installed standalone PWA, hide the button
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    sound.playClick();
    if (isInstallable) {
      const success = await install();
      if (success) {
        setInstallSuccess(true);
        sound.playLevelUp();
      }
      return;
    }
    setShowGuide(true);
  };

  if (installSuccess) {
    return (
      <div className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-mono font-bold flex items-center gap-1.5">
        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
        <span>GeoHunter Instalado</span>
      </div>
    );
  }

  return (
    <>
      {variant === 'prominent' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          aria-label="Instalar GeoHunter como aplicação"
          className="group px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500/20 to-sky-500/20 border border-cyan-400/50 hover:border-cyan-400 text-cyan-300 text-xs font-mono font-bold tracking-wider uppercase transition-all shadow-[0_0_15px_rgba(56,189,248,0.25)] flex items-center gap-2 cursor-pointer active:scale-95"
          title="Instalar GeoHunter como Aplicação Independente"
        >
          <Download className="w-4 h-4 text-cyan-400 group-hover:translate-y-0.5 transition-transform" />
          <span>{isInstallable ? 'Instalar GeoHunter' : 'Instalar App'}</span>
        </button>
      ) : variant === 'dock' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          aria-label="Instalar GeoHunter no dispositivo"
          className="px-2.5 py-1.5 rounded-lg bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-900/60 transition-colors flex items-center gap-1.5 text-xs font-mono"
          title="Instalar no Smartphone ou Computador"
        >
          <Smartphone className="w-3.5 h-3.5 text-cyan-400" />
          <span className="hidden sm:inline">Instalar App</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleInstallClick}
          aria-label="Instalar GeoHunter como PWA"
          className="p-2 rounded-xl bg-slate-900/90 border border-slate-700 hover:border-cyan-400 text-slate-300 hover:text-cyan-300 transition-colors flex items-center gap-1.5 text-xs font-mono"
          title="Instalar Aplicação PWA"
        >
          <Download className="w-4 h-4 text-cyan-400" />
          <span className="hidden sm:inline">Instalar App</span>
        </button>
      )}

      {/* Guided Installation Modal (Android Chrome / iOS Safari / Desktop / Preview Frame) */}
      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md select-none pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="relative w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-6 text-slate-100 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-cyan-400" />
                <h3 id="pwa-install-title" className="text-sm font-bold font-mono text-slate-100 uppercase">
                  Instalar GeoHunter
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fechar instruções de instalação"
                className="p-1 rounded text-slate-400 hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="my-4 space-y-3 text-xs text-slate-300 font-sans leading-relaxed">
              <p>
                Instala o <strong>GeoHunter</strong> como aplicação independente para abrir diretamente no ecrã inicial, em modo ecrã inteiro e com suporte offline.
              </p>

              {isInIframe && (
                <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/40 space-y-1.5 text-[11px] text-amber-200">
                  <div className="flex items-center gap-1.5 font-mono font-bold text-amber-300">
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>Abre a app diretamente no navegador</span>
                  </div>
                  <p>
                    O botão automático de instalação só aparece quando o <strong>GeoHunter</strong> é aberto pelo seu próprio endereço publicado (fora da pré-visualização).
                  </p>
                </div>
              )}

              {isIOS ? (
                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2 font-mono text-[11px]">
                  <div className="flex items-center gap-2 text-cyan-300">
                    <Share2 className="w-4 h-4 shrink-0 text-cyan-400" />
                    <span>1. Toca em <strong>Partilhar</strong> na barra do Safari.</span>
                  </div>
                  <div className="flex items-center gap-2 text-cyan-300">
                    <PlusSquare className="w-4 h-4 shrink-0 text-cyan-400" />
                    <span>2. Toca em <strong>&quot;Adicionar ao Ecrã Principal&quot;</strong>.</span>
                  </div>
                </div>
              ) : isAndroid ? (
                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2 font-mono text-[11px]">
                  <div className="flex items-center gap-2 text-cyan-300">
                    <Download className="w-4 h-4 shrink-0 text-cyan-400" />
                    <span>1. No Chrome, toca no menu (⋮) no canto superior direito.</span>
                  </div>
                  <div className="flex items-center gap-2 text-cyan-300">
                    <Smartphone className="w-4 h-4 shrink-0 text-cyan-400" />
                    <span>2. Escolhe <strong>&quot;Instalar aplicação&quot;</strong> ou <strong>&quot;Adicionar ao ecrã inicial&quot;</strong>.</span>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2 font-mono text-[11px]">
                  <div className="flex items-center gap-2 text-cyan-300">
                    <Download className="w-4 h-4 shrink-0 text-cyan-400" />
                    <span>1. Clica no ícone de instalação na barra de endereço do Chrome ou no menu (⋮).</span>
                  </div>
                  <div className="flex items-center gap-2 text-cyan-300">
                    <Smartphone className="w-4 h-4 shrink-0 text-cyan-400" />
                    <span>2. Confirma <strong>&quot;Instalar GeoHunter&quot;</strong>.</span>
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-400">
                Setores simulados, radar 3D, desafios, conquistas, caçadas diárias e inventário funcionam mesmo sem Internet ou GPS.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl font-mono text-xs font-bold uppercase bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-colors"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
