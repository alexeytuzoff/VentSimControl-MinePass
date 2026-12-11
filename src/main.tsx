import { Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { LoginGate } from './components/LoginGate.tsx';
import './index.css';

const App = lazy(() => import('./App.tsx'));

const SceneLoader = () => (
  <div className="w-full h-full flex items-center justify-center bg-[#090d14] text-slate-300 font-mono text-xs">
    Загрузка 3D-сцены горизонта…
  </div>
);

createRoot(document.getElementById('root')!).render(
  <LoginGate>
    <Suspense fallback={<SceneLoader />}>
      <App />
    </Suspense>
  </LoginGate>
);
