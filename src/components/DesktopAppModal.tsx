import React, { useState } from 'react';
import {
  X,
  Monitor,
  Download,
  Terminal,
  Check,
  Copy,
  HardDrive,
  WifiOff,
  FileJson,
} from 'lucide-react';

interface DesktopAppModalProps {
  isInstallable: boolean;
  isIOS: boolean;
  isInIframe: boolean;
  onInstallPWA: () => Promise<boolean>;
  onClose: () => void;
}

const WIN_BUILD_COMMANDS = `npm install
npm install -D electron electron-builder
npm run build:win`;

export const DesktopAppModal: React.FC<DesktopAppModalProps> = ({
  isInstallable,
  isIOS,
  isInIframe,
  onInstallPWA,
  onClose,
}) => {
  const [tab, setTab] = useState<'instant' | 'exe'>('instant');
  const [copied, setCopied] = useState(false);
  const [installing, setInstalling] = useState(false);

  const handleInstallNow = async () => {
    setInstalling(true);
    try {
      const accepted = await onInstallPWA();
      if (accepted) {
        onClose();
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleCopyCommands = async () => {
    try {
      await navigator.clipboard.writeText(WIN_BUILD_COMMANDS);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in iframe
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-[#303440] bg-[#1B1D22] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2A2D36] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F05438]/15 text-[#F05438]">
              <Monitor className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F5F7FA]">
                Install FlipDesk on Windows
              </h2>
              <p className="text-xs text-[#8D95A5]">
                Run as a standalone offline desktop studio with Start Menu &amp; Taskbar icon
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-[#8D95A5] hover:bg-[#262932] hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex border-b border-[#2A2D36] bg-[#16181D] px-5 pt-2.5 gap-2">
          <button
            onClick={() => setTab('instant')}
            className={`flex items-center gap-1.5 border-b-2 pb-2.5 px-1 text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'instant'
                ? 'border-[#F05438] text-[#F5F7FA]'
                : 'border-transparent text-[#8D95A5] hover:text-[#D2D7E0]'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Instant Windows App</span>
          </button>
          <button
            onClick={() => setTab('exe')}
            className={`flex items-center gap-1.5 border-b-2 pb-2.5 px-1 text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'exe'
                ? 'border-[#F05438] text-[#F5F7FA]'
                : 'border-transparent text-[#8D95A5] hover:text-[#D2D7E0]'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>Build Native .exe Installer</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {tab === 'instant' ? (
            <>
              {/* Desktop Capabilities */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-[#2A2D36] bg-[#141518] p-3 space-y-1">
                  <WifiOff className="h-4 w-4 text-[#F05438]" />
                  <div className="text-xs font-semibold text-[#EEF0F4]">
                    100% Offline
                  </div>
                  <div className="text-[11px] leading-snug text-[#8D95A5]">
                    Service worker caches the full studio locally.
                  </div>
                </div>
                <div className="rounded-lg border border-[#2A2D36] bg-[#141518] p-3 space-y-1">
                  <HardDrive className="h-4 w-4 text-[#F05438]" />
                  <div className="text-xs font-semibold text-[#EEF0F4]">
                    Local Storage
                  </div>
                  <div className="text-[11px] leading-snug text-[#8D95A5]">
                    Projects &amp; audio autosave to local IndexedDB.
                  </div>
                </div>
                <div className="rounded-lg border border-[#2A2D36] bg-[#141518] p-3 space-y-1">
                  <FileJson className="h-4 w-4 text-[#F05438]" />
                  <div className="text-xs font-semibold text-[#EEF0F4]">
                    File Handler
                  </div>
                  <div className="text-[11px] leading-snug text-[#8D95A5]">
                    Opens .flipdesk.json files from Explorer.
                  </div>
                </div>
              </div>

              {isInstallable ? (
                <div className="rounded-lg border border-[#F05438]/35 bg-[#F05438]/10 p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-[#F5F7FA]">
                      Ready to install on your PC
                    </div>
                    <p className="mt-0.5 text-xs text-[#C5CBD6]">
                      Creates a native desktop window, Start Menu entry, and Taskbar pin.
                    </p>
                  </div>
                  <button
                    onClick={handleInstallNow}
                    disabled={installing}
                    className="flex items-center gap-1.5 rounded-md bg-[#F05438] hover:bg-[#E0462A] px-4 py-2 text-xs font-semibold text-white transition-colors shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{installing ? 'Installing…' : 'Install App'}</span>
                  </button>
                </div>
              ) : isIOS ? (
                <div className="rounded-lg border border-[#2A2D36] bg-[#141518] p-4 space-y-2 text-xs text-[#C5CBD6]">
                  <div className="font-semibold text-[#F5F7FA]">
                    Install on iPad / iPhone
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-[#A6AEBC]">
                    <li>
                      Tap the <strong className="text-[#EEF0F4]">Share</strong>{' '}
                      button in the Safari toolbar.
                    </li>
                    <li>
                      Select{' '}
                      <strong className="text-[#EEF0F4]">
                        Add to Home Screen
                      </strong>{' '}
                      to launch FlipDesk full screen.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="rounded-lg border border-[#2A2D36] bg-[#141518] p-4 space-y-2.5 text-xs text-[#C5CBD6]">
                  <div className="font-semibold text-[#F5F7FA]">
                    How to install on Windows 10 / 11 (Edge or Chrome)
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 text-[#A6AEBC]">
                    {isInIframe && (
                      <li>
                        Open FlipDesk directly in its own{' '}
                        <strong className="text-[#EEF0F4]">
                          Microsoft Edge or Chrome
                        </strong>{' '}
                        tab (embedded previews pause browser install prompts).
                      </li>
                    )}
                    <li>
                      Click the{' '}
                      <strong className="text-[#EEF0F4]">
                        Install FlipDesk
                      </strong>{' '}
                      icon in the right side of the address bar (or click{' '}
                      <strong className="text-[#EEF0F4]">Install App</strong>{' '}
                      here in the top bar).
                    </li>
                    <li>
                      Confirm{' '}
                      <strong className="text-[#EEF0F4]">Install</strong> to add
                      FlipDesk to your Windows Start Menu, Desktop, and Taskbar.
                    </li>
                  </ol>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3.5">
              <p className="text-xs leading-relaxed text-[#B8BFCC]">
                FlipDesk includes a complete{' '}
                <strong className="text-[#F5F7FA]">Windows Electron</strong>{' '}
                desktop wrapper (<code className="text-[#FF8770]">electron/main.cjs</code>,{' '}
                <code className="text-[#FF8770]">electron-builder.json</code>, and{' '}
                <code className="text-[#FF8770]">electron/icon.ico</code>) configured
                for Windows 10/11 NSIS installer &amp; portable{' '}
                <code className="text-[#FF8770]">.exe</code> builds with{' '}
                <code className="text-[#FF8770]">.flipdesk.json</code> file
                associations.
              </p>

              <div className="rounded-lg border border-[#2A2D36] bg-[#121317] overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#252832] px-3 py-2">
                  <span className="text-[11px] font-medium text-[#8D95A5]">
                    Windows PowerShell / Terminal
                  </span>
                  <button
                    onClick={handleCopyCommands}
                    className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-[#C5CBD6] hover:bg-[#262932] hover:text-white transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3 w-3 text-[#2A9D8F]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3.5 text-xs font-mono text-[#E4E7EE] leading-relaxed overflow-x-auto select-text">
                  {WIN_BUILD_COMMANDS}
                </pre>
              </div>

              <div className="rounded-lg border border-[#2A2D36] bg-[#141518] px-3.5 py-2.5 text-[11px] text-[#9BA3B4]">
                Output files are written to{' '}
                <code className="text-[#EEF0F4]">./release/</code> as both a
                standard Windows Setup installer (
                <code className="text-[#EEF0F4]">FlipDesk-*-x64-nsis.exe</code>)
                and a zero-install portable executable (
                <code className="text-[#EEF0F4]">
                  FlipDesk-*-x64-portable.exe
                </code>
                ).
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-[#2A2D36] bg-[#16181D] px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-md bg-[#262932] hover:bg-[#323642] px-3.5 py-1.5 text-xs font-medium text-[#EEF0F4] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
