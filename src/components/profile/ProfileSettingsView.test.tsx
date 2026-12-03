import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ProfileSettingsView } from './ProfileSettingsView';
import type { User } from '../../types/auth';
import { authApi } from '../../services/authApi';

const mockAdminUser: User = {
  id: 'usr-admin-1',
  userType: 'ADMIN',
  email: 'admin@restaurant.com',
  displayName: 'Rolando Castro',
  firstName: 'Rolando',
  lastName: 'Castro',
  roleLabel: 'Administrador',
  roles: ['ADMINISTRADOR'],
  permissions: ['*'],
};

const mockStaffUser: User = {
  id: 'usr-staff-1',
  userType: 'STAFF',
  staffId: 'M000001',
  displayName: 'Colaborador M000001',
  firstName: 'Carlos',
  lastName: 'López',
  roleLabel: 'Mesero',
  roles: ['MESERO'],
  permissions: ['sala:tables:view'],
};

describe('ProfileSettingsView Component', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    vi.clearAllMocks();
  });

  it('renders personal, theme, and danger sections without restaurant section', () => {
    render(
      <ProfileSettingsView currentUser={mockAdminUser} onUpdateUser={vi.fn()} onLogout={vi.fn()} />,
    );

    expect(screen.getByText('Perfil y Configuración')).toBeInTheDocument();
    expect(screen.getByText('Información Personal')).toBeInTheDocument();
    expect(screen.queryByText('Datos del Restaurante')).not.toBeInTheDocument();
    expect(screen.getByText('Apariencia y Tema')).toBeInTheDocument();
    expect(screen.getByText('Zona de Peligro')).toBeInTheDocument();
  });

  it('shows read-only notice and disables inputs for staff user', () => {
    render(
      <ProfileSettingsView currentUser={mockStaffUser} onUpdateUser={vi.fn()} onLogout={vi.fn()} />,
    );

    expect(screen.getByText(/Modo de solo lectura/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ej. Roberto')).toBeDisabled();
    expect(screen.getByPlaceholderText('Ej. Castro')).toBeDisabled();
    expect(screen.queryByText('Guardar cambios personales')).not.toBeInTheDocument();
    expect(screen.queryByText('Zona de Peligro')).not.toBeInTheDocument();
    expect(screen.queryByText('Eliminar mi cuenta')).not.toBeInTheDocument();
  });

  it('allows toggling dark mode and persists in document and localStorage', () => {
    render(
      <ProfileSettingsView currentUser={mockAdminUser} onUpdateUser={vi.fn()} onLogout={vi.fn()} />,
    );

    const darkModeButton = screen.getByRole('button', { name: /Modo Oscuro/i });
    fireEvent.click(darkModeButton);

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('fmat_theme')).toBe('dark');

    const lightModeButton = screen.getByRole('button', { name: /Modo Claro/i });
    fireEvent.click(lightModeButton);

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem('fmat_theme')).toBe('light');
  });

  it('opens danger zone confirmation modal and requires typing ELIMINAR', async () => {
    render(
      <ProfileSettingsView currentUser={mockAdminUser} onUpdateUser={vi.fn()} onLogout={vi.fn()} />,
    );

    const openDeleteBtn = screen.getByRole('button', { name: /Eliminar mi cuenta/i });
    fireEvent.click(openDeleteBtn);

    expect(screen.getByText(/¿Eliminar cuenta de usuario definitivamente\?/i)).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /Confirmar y eliminar/i });
    expect(confirmBtn).toBeDisabled();

    const input = screen.getByPlaceholderText('ELIMINAR');
    fireEvent.change(input, { target: { value: 'eliminar' } });

    await waitFor(() => {
      expect(confirmBtn).not.toBeDisabled();
    });
  });
});

describe('ProfileSettingsView con token (llamadas a la API)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('al montar sincroniza nombre y apellidos con GET /auth/me', async () => {
    const fresh: User = { ...mockAdminUser, firstName: 'Rolo', lastName: 'Cast' };
    vi.spyOn(authApi, 'getMe').mockResolvedValue(fresh);
    const onUpdateUser = vi.fn();

    render(
      <ProfileSettingsView
        currentUser={mockAdminUser}
        token="tok"
        onUpdateUser={onUpdateUser}
        onLogout={vi.fn()}
      />,
    );

    await waitFor(() => expect(onUpdateUser).toHaveBeenCalledWith(fresh));
    expect(screen.getByPlaceholderText('Ej. Roberto')).toHaveValue('Rolo');
    expect(screen.getByPlaceholderText('Ej. Castro')).toHaveValue('Cast');
  });

  it('si GET /auth/me falla conserva los valores locales', async () => {
    const getMe = vi.spyOn(authApi, 'getMe').mockRejectedValue(new Error('red'));
    const onUpdateUser = vi.fn();

    render(
      <ProfileSettingsView
        currentUser={mockAdminUser}
        token="tok"
        onUpdateUser={onUpdateUser}
        onLogout={vi.fn()}
      />,
    );

    await waitFor(() => expect(getMe).toHaveBeenCalled());
    expect(onUpdateUser).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText('Ej. Roberto')).toHaveValue('Rolando');
  });

  it('guarda los datos personales del administrador', async () => {
    vi.spyOn(authApi, 'getMe').mockRejectedValue(new Error('red'));
    const updateProfile = vi.spyOn(authApi, 'updateProfile').mockResolvedValue({
      message: 'Perfil actualizado',
      user: { id: mockAdminUser.id, firstName: 'Ana', lastName: 'Ruiz', displayName: 'Ana Ruiz' },
    });
    const onUpdateUser = vi.fn();

    render(
      <ProfileSettingsView
        currentUser={mockAdminUser}
        token="tok"
        onUpdateUser={onUpdateUser}
        onLogout={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText('Ej. Roberto'), { target: { value: ' Ana ' } });
    fireEvent.change(screen.getByPlaceholderText('Ej. Castro'), { target: { value: 'Ruiz' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios personales/i }));

    await waitFor(() => expect(screen.getByText('Guardado')).toBeInTheDocument());
    expect(updateProfile).toHaveBeenCalledWith({ firstName: 'Ana', lastName: 'Ruiz' }, 'tok');
    expect(onUpdateUser).toHaveBeenCalledWith(
      expect.objectContaining({ firstName: 'Ana', lastName: 'Ruiz', displayName: 'Ana Ruiz' }),
    );
  });

  it('exige nombre y apellidos antes de guardar', async () => {
    vi.spyOn(authApi, 'getMe').mockRejectedValue(new Error('red'));
    const updateProfile = vi.spyOn(authApi, 'updateProfile');

    const { container } = render(
      <ProfileSettingsView
        currentUser={mockAdminUser}
        token="tok"
        onUpdateUser={vi.fn()}
        onLogout={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText('Ej. Roberto'), { target: { value: '   ' } });
    fireEvent.submit(container.querySelector('form')!);

    expect(
      await screen.findByText('El nombre y los apellidos son obligatorios'),
    ).toBeInTheDocument();
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('traduce un error Unauthorized a un mensaje de sesión expirada', async () => {
    vi.spyOn(authApi, 'getMe').mockRejectedValue(new Error('red'));
    vi.spyOn(authApi, 'updateProfile').mockRejectedValue(new Error('Unauthorized'));

    render(
      <ProfileSettingsView
        currentUser={mockAdminUser}
        token="tok"
        onUpdateUser={vi.fn()}
        onLogout={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios personales/i }));

    expect(await screen.findByText(/Tu sesión ha expirado/i)).toBeInTheDocument();
  });

  it('muestra el mensaje del backend si falla el guardado', async () => {
    vi.spyOn(authApi, 'getMe').mockRejectedValue(new Error('red'));
    vi.spyOn(authApi, 'updateProfile').mockRejectedValue(new Error('Nombre inválido'));

    render(
      <ProfileSettingsView
        currentUser={mockAdminUser}
        token="tok"
        onUpdateUser={vi.fn()}
        onLogout={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios personales/i }));

    expect(await screen.findByText('Nombre inválido')).toBeInTheDocument();
  });

  it('bloquea el guardado del personal operativo', async () => {
    vi.spyOn(authApi, 'getMe').mockRejectedValue(new Error('red'));
    const updateProfile = vi.spyOn(authApi, 'updateProfile');

    const { container } = render(
      <ProfileSettingsView
        currentUser={mockStaffUser}
        token="tok"
        onUpdateUser={vi.fn()}
        onLogout={vi.fn()}
      />,
    );

    fireEvent.submit(container.querySelector('form')!);

    expect(
      await screen.findByText(/Solo el Administrador tiene permisos para editar/i),
    ).toBeInTheDocument();
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('elimina la cuenta y cierra la sesión al confirmar', async () => {
    vi.spyOn(authApi, 'getMe').mockRejectedValue(new Error('red'));
    const deleteAccount = vi.spyOn(authApi, 'deleteAccount').mockResolvedValue(undefined as never);
    const onLogout = vi.fn();

    render(
      <ProfileSettingsView
        currentUser={mockAdminUser}
        token="tok"
        onUpdateUser={vi.fn()}
        onLogout={onLogout}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Eliminar mi cuenta/i }));
    fireEvent.change(screen.getByPlaceholderText('ELIMINAR'), { target: { value: 'ELIMINAR' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar y eliminar/i }));

    await waitFor(() => expect(onLogout).toHaveBeenCalled());
    expect(deleteAccount).toHaveBeenCalledWith('tok');
  });

  it('muestra el error si la eliminación falla y no cierra la sesión', async () => {
    vi.spyOn(authApi, 'getMe').mockRejectedValue(new Error('red'));
    vi.spyOn(authApi, 'deleteAccount').mockRejectedValue(new Error('No se pudo eliminar'));
    const onLogout = vi.fn();

    render(
      <ProfileSettingsView
        currentUser={mockAdminUser}
        token="tok"
        onUpdateUser={vi.fn()}
        onLogout={onLogout}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Eliminar mi cuenta/i }));
    fireEvent.change(screen.getByPlaceholderText('ELIMINAR'), { target: { value: 'eliminar' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar y eliminar/i }));

    expect(await screen.findByText('No se pudo eliminar')).toBeInTheDocument();
    expect(onLogout).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/i }));
  });
});
