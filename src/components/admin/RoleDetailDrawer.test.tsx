import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { RoleDetailDrawer } from './RoleDetailDrawer';
import type { RoleDefinition, ServicePermissionGroup } from '../../types/auth';

const catalog: ServicePermissionGroup[] = [
  {
    serviceKey: 'menu',
    serviceName: 'Menú y Carta',
    permissions: [
      { code: 'menu:catalog:read', label: 'Ver catálogo', description: 'Consultar el catálogo' },
      { code: 'menu:catalog:print', label: 'Imprimir carta', description: 'Generar PDF' },
    ],
  },
];

const customRole: RoleDefinition = {
  code: 'LIDER_MENU',
  name: 'Líder de menú',
  description: 'Gestiona la carta',
  permissions: ['menu:catalog:read'],
  isSystemRole: false,
};

const systemRole: RoleDefinition = {
  code: 'MESERO',
  name: 'Mesero',
  permissions: ['menu:catalog:read', 'permiso:fuera:de:catalogo'],
  isSystemRole: true,
};

const adminRole: RoleDefinition = {
  code: 'ADMINISTRADOR',
  name: 'Administrador',
  permissions: ['*'],
  isSystemRole: true,
};

function renderDrawer(
  role: RoleDefinition | null,
  overrides: Partial<Parameters<typeof RoleDetailDrawer>[0]> = {},
) {
  const props = {
    isOpen: true,
    role,
    catalog,
    onClose: vi.fn(),
    onSave: vi.fn().mockResolvedValue(undefined),
    onRequestDelete: vi.fn(),
    ...overrides,
  };
  render(<RoleDetailDrawer {...props} />);
  return props;
}

describe('RoleDetailDrawer', () => {
  it('no renderiza nada sin rol', () => {
    const { container } = render(
      <RoleDetailDrawer isOpen role={null} catalog={catalog} onClose={vi.fn()} onSave={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('guarda nombre, descripción y permisos de un rol personalizado', async () => {
    const props = renderDrawer(customRole);

    fireEvent.change(screen.getByLabelText(/Nombre del Rol/i), {
      target: { value: ' Jefe de carta ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Seleccionar todos/i }));
    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    await waitFor(() =>
      expect(
        screen.getByText('Permisos y datos del rol actualizados correctamente'),
      ).toBeInTheDocument(),
    );
    expect(props.onSave).toHaveBeenCalledWith('LIDER_MENU', {
      name: 'Jefe de carta',
      description: 'Gestiona la carta',
      permissions: ['menu:catalog:read', 'menu:catalog:print'],
    });
  });

  it('exige nombre para un rol personalizado', async () => {
    const props = renderDrawer(customRole);

    fireEvent.change(screen.getByLabelText(/Nombre del Rol/i), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    expect(await screen.findByText('El nombre del rol es requerido')).toBeInTheDocument();
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it('exige al menos un permiso y muestra el aviso de lista vacía', async () => {
    const props = renderDrawer(customRole);

    fireEvent.click(screen.getByRole('button', { name: /Quitar permiso Ver catálogo/i }));
    expect(screen.getByText(/Este rol no tiene permisos seleccionados/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    expect(
      await screen.findByText('El rol debe tener al menos un permiso asignado'),
    ).toBeInTheDocument();
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it('deselecciona todo un servicio cuando ya estaba completo', () => {
    renderDrawer({ ...customRole, permissions: ['menu:catalog:read', 'menu:catalog:print'] });

    fireEvent.click(screen.getByRole('button', { name: /Deseleccionar todos/i }));

    expect(screen.getByText(/Este rol no tiene permisos seleccionados/i)).toBeInTheDocument();
  });

  it('en un rol del sistema no envía el nombre y muestra el código si el permiso no está en el catálogo', async () => {
    const props = renderDrawer(systemRole);

    expect(screen.getByLabelText(/Nombre del Rol/i)).toBeDisabled();
    expect(screen.getByText('permiso:fuera:de:catalogo')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Eliminar rol/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    await waitFor(() => expect(props.onSave).toHaveBeenCalled());
    expect(props.onSave).toHaveBeenCalledWith('MESERO', {
      description: '',
      permissions: ['menu:catalog:read', 'permiso:fuera:de:catalogo'],
    });
  });

  it('un rol con comodín (*) no edita permisos ni los envía', async () => {
    const props = renderDrawer(adminRole);

    expect(screen.getByText(/Control Total del Sistema/i)).toBeInTheDocument();
    expect(screen.queryByText(/Agregar o quitar permisos del catálogo/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    await waitFor(() =>
      expect(props.onSave).toHaveBeenCalledWith('ADMINISTRADOR', { description: '' }),
    );
  });

  it('muestra el error del backend si falla el guardado', async () => {
    renderDrawer(customRole, {
      onSave: vi.fn().mockRejectedValue(new Error('Conflicto de nombre')),
    });

    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    expect(await screen.findByText('Conflicto de nombre')).toBeInTheDocument();
  });

  it('usa un mensaje genérico si el error no es una instancia de Error', async () => {
    renderDrawer(customRole, { onSave: vi.fn().mockRejectedValue('x') });

    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    expect(await screen.findByText('Error al actualizar el rol')).toBeInTheDocument();
  });

  it('pide eliminar el rol personalizado y permite cerrar', () => {
    const props = renderDrawer(customRole);

    fireEvent.click(screen.getByRole('button', { name: /Eliminar rol/i }));
    expect(props.onRequestDelete).toHaveBeenCalledWith(customRole);

    fireEvent.click(screen.getByRole('button', { name: /^Cerrar$/i }));
    expect(props.onClose).toHaveBeenCalled();
  });
});
