import React, { useState } from 'react';
import { Eye, EyeOff, Lock, LogOut, ShieldCheck } from 'lucide-react';
import {
  clearDemoSession,
  isDemoSessionActive,
  saveDemoSession,
  verifyDemoCredentials,
} from '../utils/demoAuth';

export {
  DEFAULT_DEMO_LOGIN_SHA256,
  DEFAULT_DEMO_PASS_SHA256,
  DEMO_AUTH_STORAGE_KEY,
  clearDemoSession,
  constantTimeEqual,
  isDemoSessionActive,
  resolveTargetHashes,
  saveDemoSession,
  sha256FallbackHex,
  sha256Hex,
  verifyDemoCredentials,
} from '../utils/demoAuth';

interface LoginGateProps {
  children: React.ReactNode;
}

export const LoginGate: React.FC<LoginGateProps> = ({ children }) => {
  const [authenticated, setAuthenticated] = useState<boolean>(() => isDemoSessionActive());
  const [login, setLogin] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedLogin = login.trim();
    if (!trimmedLogin || !password) {
      setError('Введите логин и пароль.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const ok = await verifyDemoCredentials(trimmedLogin, password);
      if (ok) {
        saveDemoSession();
        setAuthenticated(true);
        setLogin('');
        setPassword('');
      } else {
        setError('Неверный логин или пароль. Проверьте введённые данные и повторите попытку.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    clearDemoSession();
    setAuthenticated(false);
    setLogin('');
    setPassword('');
    setShowPassword(false);
    setError(null);
  };

  if (authenticated) {
    return (
      <>
        {children}
        <button
          type="button"
          onClick={handleLogout}
          title="Завершить демо-сессию и вернуться на экран входа"
          aria-label="Выйти из демонстрации"
          className="fixed bottom-3 right-3 z-40 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-700/80 bg-[#0d1320]/90 hover:bg-slate-800/95 hover:border-slate-500 text-slate-300 hover:text-white text-xs font-medium backdrop-blur-sm shadow-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 text-slate-400" />
          <span>Выйти</span>
        </button>
      </>
    );
  }

  return (
    <div
      className="w-full h-full min-h-0 flex items-center justify-center bg-[#090d14] text-slate-100 p-4 overflow-y-auto relative"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 0%, rgba(14, 165, 233, 0.12), transparent 55%), linear-gradient(rgba(148, 163, 184, 0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(148, 163, 184, 0.04) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 32px 32px, 32px 32px',
      }}
    >
      <div className="w-full max-w-md rounded-lg border border-slate-700/75 bg-[#0d1320]/95 shadow-2xl backdrop-blur-md overflow-hidden">
        {/* Верхняя инженерная полоса */}
        <div className="px-6 pt-5 pb-4 border-b border-slate-800/90 bg-slate-950/40">
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-sky-500/35 bg-sky-500/10 text-sky-300 font-mono text-[10px] uppercase tracking-wider mb-3">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Демо-доступ · 3D-горизонт</span>
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-100 leading-snug">
            Alpha-Safety MinePass <span className="text-slate-500 font-normal">+</span> Ventsim Control
          </h1>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">
            Интерактивная 3D-демонстрация подземного горизонта −150…−180&nbsp;м. Введите учётные данные для запуска сцены.
          </p>
        </div>

        {/* Форма авторизации */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="demo-login"
              className="block text-xs font-medium text-slate-300"
            >
              Логин
            </label>
            <input
              id="demo-login"
              name="username"
              type="text"
              autoComplete="username"
              autoFocus
              required
              value={login}
              onChange={(e) => {
                setLogin(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Введите логин"
              className="w-full px-3 py-2 rounded border border-slate-700/85 bg-slate-950/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500/50 transition-colors select-text"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="demo-password"
              className="block text-xs font-medium text-slate-300"
            >
              Пароль
            </label>
            <div className="relative">
              <input
                id="demo-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Введите пароль"
                className="w-full pl-3 pr-10 py-2 rounded border border-slate-700/85 bg-slate-950/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500/50 transition-colors select-text"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                className="absolute inset-y-0 right-0 px-2.5 flex items-center text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="px-3 py-2 rounded border border-red-500/60 bg-red-950/45 text-xs text-red-200 leading-snug"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>{submitting ? 'Проверка…' : 'Войти'}</span>
          </button>
        </form>

        {/* Нижняя техническая строка */}
        <div className="px-6 py-3 border-t border-slate-800/80 bg-slate-950/50 flex items-center justify-between gap-2 font-mono text-[10px] text-slate-500">
          <span>WebGL запускается после входа</span>
          <span>SHA-256 · sessionStorage</span>
        </div>
      </div>
    </div>
  );
};
