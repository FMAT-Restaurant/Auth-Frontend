import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AuthCard } from './components/auth/AuthCard';
import { ChangePasswordModal } from './components/auth/ChangePasswordModal';
import { AppLayout } from './components/layout/AppLayout';
import { DashboardHomeView } from './components/dashboard/DashboardHomeView';
import { StaffManagementView } from './components/admin/StaffManagementView';
import { ProfileSettingsView } from './components/profile/ProfileSettingsView';
import { ModulePlaceholderView } from './components/layout/ModulePlaceholderView';
import { SunIcon, MoonIcon } from './components/ui/Icons';
import { Modal, Button } from './components/ui';
import { authStorage } from './services/authStorage';
import { authApi } from './services/authApi';
import { requestSessionFromOtherTabs, startSessionSync } from './services/sessionSync';
import type { NavModuleId } from './components/layout/Sidebar';
import type { User, AuthSession } from './types/auth';

export const App: React.FC = () => {
  const [currentSession, setCurrentSession] = useState<AuthSession | null>(() =>
    authStorage.getSession(),
  );
  const [currentTheme, setCurrentTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('fmat_theme') as 'light' | 'dark') || 'light';
  });
  const [tempUser, setTempUser] = useState<User | null>(null);
  const [tempToken, setTempToken] = useState<string | undefined>(undefined);
  const [tempInitialPassword, setTempInitialPassword] = useState<string | undefined>(undefined);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [activeModule, setActiveModule] = useState<NavModuleId>('inicio');
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  // La sesión solo vive en memoria (#6): al cargar se intenta recuperar de otra
  // pestaña o con la cookie del refresh token antes de mostrar el login.
  const [isRestoring, setIsRestoring] = useState(() => !authStorage.getSession());
  const hasActiveSessionRef = useRef(Boolean(currentSession));
  const isLoggingOutRef = useRef(false);

  hasActiveSessionRef.current = Boolean(currentSession);

  useEffect(() => {
    const savedTheme = (localStorage.getItem('fmat_theme') as 'light' | 'dark') || 'light';
    setCurrentTheme(savedTheme);
    document.documentElement.setAttribute('data-theme', savedTheme);

    const unsubscribe = authStorage.subscribe((newSession) => {
      hasActiveSessionRef.current = Boolean(newSession);
      setCurrentSession(newSession);
    });

    // BUG-SEC-001: en lugar de expulsar al usuario de golpe, primero se le avisa
    const unsubscribeExpired = authStorage.onSessionExpired(() => {
      if (!hasActiveSessionRef.current || isLoggingOutRef.current) return;
      setIsSessionExpired(true);
    });

    const stopSync = startSessionSync();

    return () => {
      unsubscribe();
      unsubscribeExpired();
      stopSync();
    };
  }, []);

  useEffect(() => {
    if (!isRestoring) return;
    let cancelled = false;
    void (async () => {
      // Si el efecto corre dos veces (StrictMode), ambas esperan la MISMA
      // restauración (authApi.restoreSession comparte la petición en curso).
      const fromOtherTab = await requestSessionFromOtherTabs();
      const restored = fromOtherTab ?? (await authApi.restoreSession());
      if (cancelled) return;
      if (restored && !authStorage.getSession()) {
        authStorage.saveSession(restored);
      }
      setIsRestoring(false);
    })();
    return () => {
      cancelled = true;
    };
    // Solo al montar: después, login/logout manejan la sesión.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Una sesión expirada ya no se vuelve a guardar (sus tokens ya fueron borrados)
    if (isSessionExpired) return;
    if (currentSession) {
      authStorage.saveSession(currentSession);
    } else {
      authStorage.clearSession();
    }
  }, [currentSession, isSessionExpired]);

  const handleLoginSuccess = (session: AuthSession) => {
    isLoggingOutRef.current = false;
    hasActiveSessionRef.current = true;
    setIsSessionExpired(false);
    setCurrentSession(session);
    setActiveModule('inicio');
  };

  const handleRequirePasswordChange = (user: User, token?: string, currentPassword?: string) => {
    setTempUser(user);
    setTempToken(token || currentSession?.accessToken);
    setTempInitialPassword(currentPassword);
    setIsChangePasswordOpen(true);
  };

  const handlePasswordChangeSuccess = (newToken?: string) => {
    isLoggingOutRef.current = false;
    setIsSessionExpired(false);
    if (tempUser) {
      const activeUser: User = {
        ...tempUser,
        mustChangePassword: false,
      };
      const resolvedToken =
        newToken || tempToken || currentSession?.accessToken || 'mock_jwt_activated_token';
      // El refresh token vive en cookie HttpOnly; accessToken y user solo se guardan
      // en memoria (authStorage), nunca en localStorage (OBS-M-04).
      const newSession: AuthSession = {
        accessToken: resolvedToken,
        user: activeUser,
      };
      hasActiveSessionRef.current = true;
      authStorage.saveSession(newSession);
      setCurrentSession(newSession);
    }
    setIsChangePasswordOpen(false);
    setTempUser(null);
    setTempToken(undefined);
    setTempInitialPassword(undefined);
    setActiveModule('inicio');
  };

  const handleLogout = async () => {
    isLoggingOutRef.current = true;
    hasActiveSessionRef.current = false;
    setIsSessionExpired(false);
    const tokenToRevoke = currentSession?.accessToken;
    setCurrentSession(null);
    setTempUser(null);
    setTempToken(undefined);
    setIsChangePasswordOpen(false);
    setActiveModule('inicio');
    authStorage.clearSession();
    try {
      if (tokenToRevoke) {
        await authApi.logout(tokenToRevoke);
      }
    } finally {
      isLoggingOutRef.current = false;
    }
  };

  const handleSessionExpiredConfirm = () => {
    hasActiveSessionRef.current = false;
    setIsSessionExpired(false);
    setCurrentSession(null);
    setActiveModule('inicio');
    authStorage.clearSession();
  };

  const handleUpdateUser = useCallback((updatedUser: User) => {
    setCurrentSession((prev) => (prev ? { ...prev, user: updatedUser } : null));
  }, []);

  const handleToggleTheme = () => {
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    setCurrentTheme(nextTheme);
    localStorage.setItem('fmat_theme', nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
  };

  // 1. Pantalla de AutenticaciÃ³n (si no hay sesiÃ³n)
  if (!currentSession && isRestoring) {
    return (
      <div
        role="status"
        aria-live="polite"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'var(--color-canvas)',
          color: 'var(--color-muted)',
          fontSize: '14px',
        }}
      >
        Cargando sesión…
      </div>
    );
  }

  if (!currentSession) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px 16px',
          backgroundColor: 'var(--color-canvas)',
          position: 'relative',
        }}
      >
        {/* Selector de tema flotante en la pantalla de login */}
        <div style={{ position: 'absolute', top: '24px', right: '24px', zIndex: 10 }}>
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label="Alternar modo visual"
            title="Alternar modo visual"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 14px',
              color: 'var(--color-ink)',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {currentTheme === 'dark' ? <SunIcon size={20} /> : <MoonIcon size={20} />}
          </button>
        </div>

        <AuthCard
          onLoginSuccess={handleLoginSuccess}
          onRequirePasswordChange={handleRequirePasswordChange}
        />

        <ChangePasswordModal
          isOpen={isChangePasswordOpen}
          user={tempUser}
          token={tempToken}
          initialCurrentPassword={tempInitialPassword}
          onSuccess={handlePasswordChangeSuccess}
          onCancel={() => {
            setIsChangePasswordOpen(false);
            setTempUser(null);
            setTempToken(undefined);
            setTempInitialPassword(undefined);
          }}
        />
      </div>
    );
  }

  const { user } = currentSession;

  // 2. Renderizado de la vista segÃºn el mÃ³dulo activo en la Sidebar
  const renderActiveModuleContent = () => {
    switch (activeModule) {
      case 'inicio':
        return <DashboardHomeView currentUser={user} onNavigate={setActiveModule} />;
      case 'personal':
        if (user.userType === 'ADMIN') {
          return (
            <StaffManagementView
              currentUser={user}
              token={currentSession.accessToken}
              onLogout={handleLogout}
            />
          );
        }
        return <DashboardHomeView currentUser={user} onNavigate={setActiveModule} />;
      case 'perfil':
        return (
          <ProfileSettingsView
            currentUser={user}
            token={currentSession.accessToken}
            onUpdateUser={handleUpdateUser}
            onLogout={handleLogout}
            onThemeChange={(th) => setCurrentTheme(th)}
          />
        );
      case 'inventario':
      case 'sala':
      case 'menu':
      case 'ordenes':
      case 'cocina':
      case 'caja':
      default:
        return (
          <ModulePlaceholderView
            key={activeModule}
            moduleId={activeModule}
            currentUser={user}
            token={currentSession.accessToken}
            theme={currentTheme}
          />
        );
    }
  };

  // 3. Layout principal con Sidebar lateral y contenido
  return (
    <AppLayout
      currentUser={user}
      activeModule={activeModule}
      onSelectModule={setActiveModule}
      onLogout={handleLogout}
    >
      {renderActiveModuleContent()}

      <Modal
        isOpen={isSessionExpired}
        title="Tu sesión ha expirado"
        description="Por seguridad, tu sesión se cerró. Los cambios que no hayas guardado no se enviaron. Inicia sesión de nuevo para continuar."
        maxWidth="420px"
      >
        <Button
          type="button"
          variant="primary"
          size="md"
          fullWidth
          onClick={handleSessionExpiredConfirm}
        >
          Iniciar sesión de nuevo
        </Button>
      </Modal>
    </AppLayout>
  );
};

export default App;
