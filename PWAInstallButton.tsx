import {Download, Share, X} from 'lucide-react';
import React, {useState} from 'react';
import {usePWAInstall} from './usePWAInstall';
import {gameAudio} from './utils/helper';

export interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          gameAudio.playCrispClick();
          void install();
        }}
        className={`w-full min-h-[44px] bg-[#38BDF8] hover:bg-[#0EA5E9] text-white font-display font-bold ${
          compact
            ? 'text-sm [@media(max-height:450px)]:text-xs px-3 py-2 rounded-2xl'
            : 'text-sm sm:text-base [@media(max-height:450px)]:text-xs px-4 py-2 rounded-full'
        } border-2 border-white border-b-4 border-b-[#0284C7] shadow active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer`}>
        <Download size={17} />
        <span>Install Paint Pop App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            gameAudio.playCrispClick();
            setShowIOSGuide(true);
          }}
          className={`w-full min-h-[44px] bg-[#38BDF8] hover:bg-[#0EA5E9] text-white font-display font-bold ${
            compact
              ? 'text-sm [@media(max-height:450px)]:text-xs px-3 py-2 rounded-2xl'
              : 'text-sm sm:text-base [@media(max-height:450px)]:text-xs px-4 py-2 rounded-full'
          } border-2 border-white border-b-4 border-b-[#0284C7] shadow active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer`}>
          <Share size={16} />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm bg-[#FFF9F0] border-4 border-[#E8B87D] rounded-3xl p-5 shadow-2xl text-[#432818] flex flex-col gap-3">
              <h3 className="font-display text-xl font-bold text-[#E54B4B]">
                Install on iPhone / iPad
              </h3>
              <p className="text-sm font-bold text-[#5C3A21] leading-relaxed">
                1. Tap the <strong>Share</strong> button in the Safari toolbar.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setShowIOSGuide(false);
                }}
                className="w-full min-h-[44px] bg-[#FF6B6B] hover:bg-[#F05252] text-white font-display font-bold text-sm px-4 py-2 rounded-full border-2 border-white border-b-4 border-b-[#C83737] shadow active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer">
                <X size={16} />
                <span>Close</span>
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
