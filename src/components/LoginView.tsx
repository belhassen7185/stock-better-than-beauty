import { useState } from 'react';
import { ArrowRight, KeyRound, User } from 'lucide-react';

interface LoginViewProps {
  initialNotice?: string | null;
  onLoginSuccess: (session: { token: string; userName: string }) => void;
}

export function LoginView({ initialNotice, onLoginSuccess }: LoginViewProps) {
  const [userName, setUserName] = useState('');
  const [login, setLogin] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialNotice ?? null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = userName.trim();
    const trimmedLogin = login.trim();

    if (!trimmedName) {
      setError('Veuillez saisir votre nom.');
      return;
    }
    if (!trimmedLogin) {
      setError('Veuillez saisir le login d’accès.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName: trimmedName,
          login: trimmedLogin,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        token?: string;
        userName?: string;
        error?: string;
      };

      if (!response.ok || !body.token || !body.userName) {
        throw new Error(body.error ?? 'Identifiant d’accès incorrect.');
      }

      onLoginSuccess({ token: body.token, userName: body.userName });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de vérifier votre accès.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-zinc-200 rounded-xl p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <img
            src="/assets/aistudio/BB01-1_ef32889f.svg"
            alt="Logo de l’application"
            className="w-16 h-16 object-contain mb-4"
          />
          <h1 className="text-xl font-semibold text-zinc-900 tracking-tight">
            Accès à l’espace stock
          </h1>
          <p className="mt-1.5 text-sm text-zinc-500">
            Entrez votre nom et le login d’accès pour continuer.
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="access-username-input"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Votre nom
            </label>
            <div className="relative">
              <User
                className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="access-username-input"
                type="text"
                autoFocus
                required
                maxLength={60}
                autoComplete="name"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="Ex : Sarra, Belhassen..."
                className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="access-login-input"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Login d’accès
            </label>
            <div className="relative">
              <KeyRound
                className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="access-login-input"
                type="text"
                required
                autoComplete="username"
                autoCapitalize="characters"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                placeholder="Saisissez le login"
                className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <span>{isSubmitting ? 'Connexion...' : 'Entrer dans l’application'}</span>
              {!isSubmitting && <ArrowRight className="w-4 h-4 shrink-0" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
