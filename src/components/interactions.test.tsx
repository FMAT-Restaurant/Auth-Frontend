import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Sidebar } from './layout/Sidebar';
import { AppLayout } from './layout/AppLayout';
import { Modal } from './ui/Modal';
import { LoginForm } from './auth/LoginForm';
import type { User } from '../types/auth';

/**
 * [DEF-M-11] Interacciones de puntero, cierre y cambio de pestaña que no cubrían
 * las suites de cada componente.
 */
vi.mock('../services/authApi', () => ({
  authApi: { login: vi.fn(), requestPasswordReset: vi.fn() },
}));

const admin: User = {
  id: 'a1',
  userType: 'ADMIN',
  staffId: 'ADMIN',
  email: 'admin@fmat.com',
  displayName: 'Roberto Admin',
  roleLabel: 'Administrador',
  roles: ['ADMINISTRADOR'],
  permissions: ['*'],
};

const hover = (el: HTMLElement) => {
  fireEvent.mouseEnter(el);
  const during = el.getAttribute('style');
  fireEvent.mouseLeave(el);
  return during;
};

describe('Sidebar: resaltado al pasar el puntero', () => {
  it('resalta un módulo inactivo y lo restaura; el activo no cambia', () => {
    render(
      <Sidebar
        currentUser={admin}
        activeModule="inicio"
        onSelectModule={vi.fn()}
        onLogout={vi.fn()}
      />,
    );

    const inactivo = screen.getByRole('button', { name: /Personal y Roles/i });
    expect(hover(inactivo)).toContain('var(--color-canvas)');
    expect(inactivo.style.backgroundColor).toBe('transparent');

    const activo = screen.getByRole('button', { name: /^Inicio$/i });
    const antes = activo.style.backgroundColor;
    hover(activo);
    expect(activo.style.backgroundColor).toBe(antes);
  });

  it('la tarjeta de perfil y el botón de salir cambian de color con el puntero', () => {
    const { rerender } = render(
      <Sidebar
        currentUser={admin}
        activeModule="inicio"
        onSelectModule={vi.fn()}
        onLogout={vi.fn()}
      />,
    );

    const perfil = screen.getByRole('button', { name: /Ver perfil y configuración/i });
    expect(hover(perfil)).toContain('var(--color-primary)');
    expect(perfil.style.borderColor).toBe('var(--color-border)');

    const salir = screen.getByRole('button', { name: /Cerrar sesión/i });
    expect(hover(salir)).toContain('var(--color-error)');
    expect(salir.style.color).toBe('var(--color-text)');

    rerender(
      <Sidebar
        currentUser={admin}
        activeModule="perfil"
        onSelectModule={vi.fn()}
        onLogout={vi.fn()}
      />,
    );
    const perfilActivo = screen.getByRole('button', { name: /Ver perfil y configuración/i });
    const borde = perfilActivo.style.borderColor;
    hover(perfilActivo);
    expect(perfilActivo.style.borderColor).toBe(borde);
  });
});

describe('AppLayout: menú lateral móvil', () => {
  it('el fondo oscuro cierra el menú abierto', () => {
    const { container } = render(
      <AppLayout
        currentUser={admin}
        activeModule="inicio"
        onSelectModule={vi.fn()}
        onLogout={vi.fn()}
      >
        <div>Contenido</div>
      </AppLayout>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Abrir navegación lateral/i }));
    expect(container.querySelector('.fmat-sidebar--open')).not.toBeNull();

    fireEvent.click(container.querySelector('div[aria-hidden="true"]') as HTMLElement);
    expect(container.querySelector('.fmat-sidebar--open')).toBeNull();
  });
});

describe('Modal: botón de cierre', () => {
  it('tiene nombre accesible, se resalta con el puntero y llama a onClose', () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen onClose={onClose} title="Prueba">
        <p>Cuerpo</p>
      </Modal>,
    );

    const cerrar = screen.getByRole('button', { name: 'Cerrar' });
    expect(hover(cerrar)).toContain('var(--color-ink)');
    expect(cerrar.style.color).toBe('var(--color-muted)');
    fireEvent.click(cerrar);
    expect(onClose).toHaveBeenCalled();
  });
});

describe('LoginForm: pestañas y modal de recuperación', () => {
  it('alterna entre Gerente/Admin y Personal', () => {
    render(<LoginForm onSuccess={vi.fn()} onRequirePasswordChange={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Gerente \/ Admin/i }));
    expect(screen.getByLabelText(/Correo/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Personal \(Staff ID\)/i }));
    expect(screen.queryByLabelText(/Correo/i)).not.toBeInTheDocument();
  });

  it('el enlace se subraya con el puntero y el modal se cierra con Cancelar o con la X', () => {
    render(<LoginForm onSuccess={vi.fn()} onRequirePasswordChange={vi.fn()} />);

    const enlace = screen.getByRole('button', { name: /¿Olvidaste tu contraseña\?/i });
    expect(hover(enlace)).toContain('underline');
    expect(enlace.style.textDecoration).toBe('none');

    fireEvent.click(enlace);
    fireEvent.click(screen.getByRole('button', { name: /^Cancelar$/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(enlace);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('en la pestaña de administrador el modal explica el proceso y se cierra con Entendido', () => {
    render(<LoginForm onSuccess={vi.fn()} onRequirePasswordChange={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Gerente \/ Admin/i }));
    fireEvent.click(screen.getByRole('button', { name: /¿Olvidaste tu contraseña\?/i }));
    fireEvent.click(screen.getByRole('button', { name: /Entendido/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
