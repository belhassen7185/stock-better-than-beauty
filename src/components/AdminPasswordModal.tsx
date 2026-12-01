import { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, X } from 'lucide-react';

interface AdminPasswordModalProps {
  isOpen: boolean;
  authToken: string;
  productName?: string;
  onClose: () => void;
  onVerified: (password: string) => void;
  onUnauthorized?: () => void;
}

export function AdminPasswordModal({
  isOpen,
  authToken,
  productName,
  onClose,
  onVerified,
  onUnauthorized,
}: AdminPasswordModalProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPassword('');
    setShowPassword(false);
    setError(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password) {
      setError('Veuillez saisir le mot de passe administrateur.');
      return;
    }
    setIsChecking(true);
    setError(null);
    try {
      const response = await fetch('/api/admin/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ password }),
      });
      if (response.status === 401) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        const message = body.error ?? 'Mot de passe administrateur incorrect.';
        if (message.toLowerCase().includes('session') || message.toLowerCase().includes('authentification')) {
          onClose();
          onUnauthorized?.();
          return;
        }
        throw new Error(message);
      }
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? 'Mot de passe administrateur incorrect.');
      }
      onVerified(password);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Mot de passe administrateur incorrect.'
      );
    } finally {
      setIsChecking(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/45"
      role="dialog"
      aria-modal="true"
      aria-label="Authentification administrateur"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white border border-zinc-200 rounded-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-700 shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-zinc-900">
                Mot de passe admin requis
              </h2>
              {productName && (
                <p className="text-xs text-zinc-500 truncate">{productName}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-500 hover:text-zinc-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="admin-password-input"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Mot de passe administrateur
            </label>
            <div className="relative">
              <input
                id="admin-password-input"
                type={showPassword ? 'text' : 'password'}
                autoFocus
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Entrez le mot de passe..."
                className="w-full min-h-[42px] pl-3.5 pr-10 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword
                    ? 'Masquer le mot de passe'
                    : 'Afficher le mot de passe'
                }
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-zinc-700"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-zinc-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isChecking}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50"
            >
              {isChecking ? 'Vérification...' : 'Déverrouiller'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
