import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthCard } from './AuthCard';
import { authApi } from '../../services/authApi';

vi.mock('../../services/authApi', () => ({
  authApi: {
    login: vi.fn(),
    setupAdmin: vi.fn(),
    getSetupStatus: vi.fn().mockResolvedValue({ configured: false }),
    requestPasswordReset: vi.fn(),
  },
}));

describe('AuthCard Component - Error Presentation & Setup Status UX', () => {
  const mockOnLoginSuccess = vi.fn();
  const mockOnRequirePasswordChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authApi.getSetupStatus).mockResolvedValue({ configured: false });
  });

  describe('LoginForm', () => {
    it('displays backend error message in alert banner above submit button and not inside inputs', async () => {
      vi.mocked(authApi.login).mockRejectedValueOnce(
        new Error('Credenciales inválidas o cuenta deshabilitada'),
      );

      const { container } = render(
        <AuthCard
          onLoginSuccess={mockOnLoginSuccess}
          onRequirePasswordChange={mockOnRequirePasswordChange}
        />,
      );

      const idInput = screen.getByLabelText(/Staff ID/i);
      const passwordInput = screen.getByLabelText(/Contraseña/i);
      const submitBtn = screen.getByRole('button', { name: /Iniciar Sesión/i });
      const form = container.querySelector('form')!;

      fireEvent.change(idInput, { target: { value: 'M000001' } });
      fireEvent.change(passwordInput, { target: { value: 'wrongpassword' } });
      fireEvent.submit(form);

      await waitFor(() => {
        const alert = screen.getByRole('alert');
        expect(alert).toBeInTheDocument();
        expect(alert).toHaveTextContent('Credenciales inválidas o cuenta deshabilitada');
      });

      // Verify the alert is rendered before the submit button in DOM order
      const alert = screen.getByRole('alert');
      expect(
        alert.compareDocumentPosition(submitBtn) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      // Verify input container does not contain the error text as an input child
      expect(passwordInput.parentElement).not.toHaveTextContent('Credenciales inválidas');
    });

    it('clears error banner when user modifies input fields', async () => {
      vi.mocked(authApi.login).mockRejectedValueOnce(new Error('Credenciales inválidas'));

      const { container } = render(
        <AuthCard
          onLoginSuccess={mockOnLoginSuccess}
          onRequirePasswordChange={mockOnRequirePasswordChange}
        />,
      );

      const idInput = screen.getByLabelText(/Staff ID/i);
      const passwordInput = screen.getByLabelText(/Contraseña/i);
      const form = container.querySelector('form')!;

      fireEvent.change(idInput, { target: { value: 'M000001' } });
      fireEvent.change(passwordInput, { target: { value: 'wrongpassword' } });
      fireEvent.submit(form);

      await waitFor(() => {
        expect(screen.getByRole('alert')).toBeInTheDocument();
      });

      // Typing in password clears the alert
      fireEvent.change(passwordInput, { target: { value: 'newattempt' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('displays ambiguous user-friendly error when network or server is offline', async () => {
      vi.mocked(authApi.login).mockRejectedValueOnce(new TypeError('Failed to fetch'));

      const { container } = render(
        <AuthCard
          onLoginSuccess={mockOnLoginSuccess}
          onRequirePasswordChange={mockOnRequirePasswordChange}
        />,
      );

      const idInput = screen.getByLabelText(/Staff ID/i);
      const passwordInput = screen.getByLabelText(/Contraseña/i);
      const form = container.querySelector('form')!;

      fireEvent.change(idInput, { target: { value: 'M000001' } });
      fireEvent.change(passwordInput, { target: { value: 'password123' } });
      fireEvent.submit(form);

      await waitFor(() => {
        const alert = screen.getByRole('alert');
        expect(alert).toBeInTheDocument();
        expect(alert).toHaveTextContent(
          'Estamos teniendo problemas actualmente, intente de nuevo más tarde.',
        );
      });
    });

    it('handles staff password reset request flow with success notification', async () => {
      vi.mocked(authApi.requestPasswordReset).mockResolvedValueOnce({
        message: 'Solicitud de cambio de contraseña enviada exitosamente',
      });

      render(
        <AuthCard
          onLoginSuccess={mockOnLoginSuccess}
          onRequirePasswordChange={mockOnRequirePasswordChange}
        />,
      );

      const forgotBtn = screen.getByText('¿Olvidaste tu contraseña?');
      fireEvent.click(forgotBtn);

      expect(screen.getByText('Solicitar restablecimiento')).toBeInTheDocument();

      const modalInput = screen.getByLabelText(/Staff ID \/ Matrícula/i);
      fireEvent.change(modalInput, { target: { value: 'M000101' } });

      const submitRequestBtn = screen.getByRole('button', { name: 'Solicitar restablecimiento' });
      const modalForm = submitRequestBtn.closest('form');
      if (modalForm) fireEvent.submit(modalForm);

      await waitFor(() => {
        expect(authApi.requestPasswordReset).toHaveBeenCalledWith('M000101');
        const banners = screen.getAllByText(
          /Solicitud de cambio de contraseña enviada exitosamente/i,
        );
        expect(banners.length).toBeGreaterThan(0);
      });
    });

    it('blocks admin email submission when Personal (Staff ID) tab is active', async () => {
      const { container } = render(
        <AuthCard
          onLoginSuccess={mockOnLoginSuccess}
          onRequirePasswordChange={mockOnRequirePasswordChange}
        />,
      );

      fireEvent.change(screen.getByLabelText(/Staff ID/i), { target: { value: 'admin@fmat.com' } });
      fireEvent.change(screen.getByLabelText(/Contraseña/i), {
        target: { value: 'AdminPassword123!' },
      });
      fireEvent.submit(container.querySelector('form')!);

      await waitFor(() => {
        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent(/El acceso de Personal requiere tu Staff ID/i);
      });
      expect(authApi.login).not.toHaveBeenCalled();
    });
  });

  describe('SetupAdminForm - Configured State UX', () => {
    it('displays informational view with solutions when admin is already configured', async () => {
      vi.mocked(authApi.getSetupStatus).mockResolvedValue({ configured: true });

      render(
        <AuthCard
          onLoginSuccess={mockOnLoginSuccess}
          onRequirePasswordChange={mockOnRequirePasswordChange}
        />,
      );

      const setupLink = screen.getByRole('button', { name: /Registrar al administrador/i });
      fireEvent.click(setupLink);

      await waitFor(() => {
        expect(screen.getByText('Ya se configuró un administrador')).toBeInTheDocument();
      });

      // Form inputs should NOT be visible
      expect(
        screen.queryByLabelText(/Correo electrónico del Administrador/i),
      ).not.toBeInTheDocument();

      // Solutions should be present
      expect(screen.getByText('¿Ya eres el Administrador?')).toBeInTheDocument();
      expect(
        screen.getByText(/¿Olvidaste tu acceso o necesitas reconfigurar el sistema\?/i),
      ).toBeInTheDocument();
      expect(screen.getByText(/¿Eres Personal Operativo \(Staff\)\?/i)).toBeInTheDocument();

      // Clicking "Ir a Iniciar Sesión" switches to login tab
      const goToLoginBtn = screen.getByRole('button', { name: /Ir a Iniciar Sesión/i });
      fireEvent.click(goToLoginBtn);

      expect(screen.getByLabelText(/Staff ID/i)).toBeInTheDocument();
    });

    it('displays registration form when admin is NOT yet configured', async () => {
      vi.mocked(authApi.getSetupStatus).mockResolvedValue({ configured: false });

      render(
        <AuthCard
          onLoginSuccess={mockOnLoginSuccess}
          onRequirePasswordChange={mockOnRequirePasswordChange}
        />,
      );

      const setupLink = screen.getByRole('button', { name: /Registrar al administrador/i });
      fireEvent.click(setupLink);

      await waitFor(() => {
        expect(screen.getByLabelText(/Correo electrónico del Administrador/i)).toBeInTheDocument();
      });
    });

    it('displays backend error message in alert banner above submit button when setup fails', async () => {
      vi.mocked(authApi.setupAdmin).mockRejectedValueOnce(
        new Error('Error de validación del servidor'),
      );

      const { container } = render(
        <AuthCard
          onLoginSuccess={mockOnLoginSuccess}
          onRequirePasswordChange={mockOnRequirePasswordChange}
        />,
      );

      // Switch to setup tab
      const setupLink = screen.getByRole('button', { name: /Registrar al administrador/i });
      fireEvent.click(setupLink);

      await waitFor(() => {
        expect(screen.getByLabelText(/Correo electrónico del Administrador/i)).toBeInTheDocument();
      });

      const firstNameInput = screen.getByLabelText(/Nombre\(s\)/i);
      const lastNameInput = screen.getByLabelText(/Apellidos/i);
      const emailInput = screen.getByLabelText(/Correo electrónico del Administrador/i);
      const passwordInput = screen.getByLabelText(/^Contraseña/i);
      const confirmInput = screen.getByLabelText(/Confirmar/i);
      const submitBtn = screen.getByRole('button', { name: /Registrar Administrador/i });
      const form = container.querySelector('form')!;

      fireEvent.change(firstNameInput, { target: { value: 'Roberto' } });
      fireEvent.change(lastNameInput, { target: { value: 'González' } });
      fireEvent.change(emailInput, { target: { value: 'admin@fmat.com' } });
      fireEvent.change(passwordInput, { target: { value: 'AdminPassword123!' } });
      fireEvent.change(confirmInput, { target: { value: 'AdminPassword123!' } });

      fireEvent.submit(form);

      await waitFor(() => {
        const alert = screen.getByRole('alert');
        expect(alert).toBeInTheDocument();
        expect(alert).toHaveTextContent('Error de validación del servidor');
      });

      const alert = screen.getByRole('alert');
      expect(
        alert.compareDocumentPosition(submitBtn) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('displays password mismatch error above submit button', async () => {
      const { container } = render(
        <AuthCard
          onLoginSuccess={mockOnLoginSuccess}
          onRequirePasswordChange={mockOnRequirePasswordChange}
        />,
      );

      const setupLink = screen.getByRole('button', { name: /Registrar al administrador/i });
      fireEvent.click(setupLink);

      await waitFor(() => {
        expect(screen.getByLabelText(/Correo electrónico del Administrador/i)).toBeInTheDocument();
      });

      const firstNameInput = screen.getByLabelText(/Nombre\(s\)/i);
      const emailInput = screen.getByLabelText(/Correo electrónico del Administrador/i);
      const passwordInput = screen.getByLabelText(/^Contraseña/i);
      const confirmInput = screen.getByLabelText(/Confirmar/i);
      const submitBtn = screen.getByRole('button', { name: /Registrar Administrador/i });
      const form = container.querySelector('form')!;

      fireEvent.change(firstNameInput, { target: { value: 'Admin' } });
      fireEvent.change(emailInput, { target: { value: 'admin@fmat.com' } });
      fireEvent.change(passwordInput, { target: { value: 'Password123!' } });
      fireEvent.change(confirmInput, { target: { value: 'Different123!' } });

      fireEvent.submit(form);

      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent('Las contraseñas no coinciden');
      expect(
        alert.compareDocumentPosition(submitBtn) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
  });

  describe('Navegación entre login y registro', () => {
    it('subraya los enlaces al pasar el cursor y regresa al login desde el registro', async () => {
      render(
        <AuthCard
          onLoginSuccess={mockOnLoginSuccess}
          onRequirePasswordChange={mockOnRequirePasswordChange}
        />,
      );

      const setupLink = screen.getByRole('button', { name: /Registrar al administrador/i });
      fireEvent.mouseEnter(setupLink);
      expect(setupLink.style.textDecoration).toBe('underline');
      fireEvent.mouseLeave(setupLink);
      expect(setupLink.style.textDecoration).toBe('none');

      fireEvent.click(setupLink);
      expect(await screen.findByText('Configuración Inicial de Administrador')).toBeInTheDocument();
      expect(authApi.getSetupStatus).toHaveBeenCalledTimes(2);

      const backLink = screen.getByRole('button', { name: /← Iniciar Sesión/i });
      fireEvent.mouseEnter(backLink);
      expect(backLink.style.textDecoration).toBe('underline');
      fireEvent.mouseLeave(backLink);
      expect(backLink.style.textDecoration).toBe('none');
      fireEvent.click(backLink);

      expect(screen.getByLabelText(/Staff ID/i)).toBeInTheDocument();
    });

    it('si falla la consulta del estado, permite registrar al administrador', async () => {
      vi.mocked(authApi.getSetupStatus).mockRejectedValue(new Error('red'));

      render(
        <AuthCard
          onLoginSuccess={mockOnLoginSuccess}
          onRequirePasswordChange={mockOnRequirePasswordChange}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /Registrar al administrador/i }));

      expect(
        await screen.findByRole('button', { name: /Registrar Administrador/i }),
      ).toBeInTheDocument();
    });
  });
});
