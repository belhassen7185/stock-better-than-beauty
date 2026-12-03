import { useEffect, useState } from 'react';
import { signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import { ArrowRight, KeyRound, LogOut, User } from 'lucide-react';
import { auth, googleProvider } from '../firebase.ts';

interface LoginViewProps {
  firebaseUser: FirebaseUser | null;
  initialNotice?: string | null;
  onLoginSuccess: (session: { token: string; userName: string }) => void;
}

export function LoginView({
  firebaseUser,
  initialNotice,
  onLoginSuccess,
}: LoginViewProps) {
  const [userName, setUserName] = useState(firebaseUser?.displayName || '');
  const [login, setLogin] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialNotice ?? null);

  useEffect(() => {
    if (firebaseUser?.displayName && !userName) {
      setUserName(firebaseUser.displayName);
    }
  }, [firebaseUser, userName]);

  async function handleGoogleSignIn() {
    setError(null);
    setIsGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Connexion Google annulée.');
      } else if (code === 'auth/unauthorized-domain') {
        setError(
          'Ce domaine n’est pas encore autorisé dans Firebase Auth (Authorized domains).'
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Impossible de connecter votre compte Google.'
        );
      }
    } finally {
      setIsGoogleLoading(false);
    }
  }

  async function handleSwitchGoogleAccount() {
    setError(null);
    try {
      await signOut(auth);
      setLogin('');
    } catch {
      setError('Impossible de changer de compte.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) {
      setError('Connectez d’abord votre compte Google pour accéder à la base de données.');
      return;
    }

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
            {firebaseUser
              ? 'Entrez votre nom et le login d’accès pour continuer.'
              : 'Connectez votre compte Google pour synchroniser la base de données.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        {!firebaseUser ? (
          <div className="space-y-4">
            <button
              type="button"
              disabled={isGoogleLoading}
              onClick={() => void handleGoogleSignIn()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800 disabled:opacity-50 inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.08.73-2.46 1.16-4.23 1.16-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.2 7.21 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.02 14.01c-.25-.73-.39-1.51-.39-2.31s.14-1.58.39-2.31V6.25H1.01C.37 7.53 0 8.97 0 10.5c0 1.53.37 2.97 1.01 4.25l4.01-2.74Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.79 0 3.4.62 4.67 1.82l3.5-3.5C18.07 1.19 15.29 0 12 0 7.21 0 3.05 2.8 1.01 6.85l4.01 3.14C6 6.94 8.75 4.75 12 4.75Z"
                />
              </svg>
              <span>
                {isGoogleLoading ? 'Connexion en cours...' : 'Continuer avec Google'}
              </span>
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="px-3.5 py-2.5 rounded-lg border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] text-zinc-500">Base de données connectée</p>
                <p className="text-xs font-medium text-zinc-900 truncate">
                  {firebaseUser.email || firebaseUser.displayName || 'Compte Google'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSwitchGoogleAccount()}
                className="text-xs font-medium text-zinc-600 hover:text-zinc-900 inline-flex items-center gap-1 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Changer</span>
              </button>
            </div>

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
        )}
      </div>
    </div>
  );
}
