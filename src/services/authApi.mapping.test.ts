import { describe, it, expect, beforeEach, vi } from 'vitest';
import { authApi } from './authApi';
import { authStorage } from './authStorage';

/**
 * [DEF-M-11] Rutas que no cubrían las otras suites: respuestas que no son JSON
 * (el backend o el gateway devuelven HTML/texto) y respuestas con campos ausentes.
 */
const noJson = (status: number) =>
  new Response('<html>Bad Gateway</html>', { status, headers: { 'Content-Type': 'text/html' } });
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  localStorage.clear();
  authStorage.clearSession();
  vi.restoreAllMocks();
  fetchMock = vi.spyOn(globalThis, 'fetch');
});

describe('authApi: respuestas de error que no son JSON usan el mensaje por defecto', () => {
  it.each([
    ['requestPasswordReset', () => authApi.requestPasswordReset(' M000001 '), /restablecimiento/],
    ['login', () => authApi.login('M000001', 'x'), /Error al iniciar sesión/],
    [
      'setupAdmin',
      () => authApi.setupAdmin({ email: 'a@b.mx', password: 'x' }),
      /configurar administrador/,
    ],
    ['refreshSession', () => authApi.refreshSession('rt'), /renovar sesión/],
    [
      'changeInitialPassword',
      () => authApi.changeInitialPassword('a', 'b', 'tok'),
      /actualizar contraseña/,
    ],
    ['getMe', () => authApi.getMe('tok'), /obtener sesión/],
    [
      'updateProfile',
      () => authApi.updateProfile({ firstName: 'A', lastName: 'B' }, 'tok'),
      /actualizar perfil/,
    ],
    ['deleteAccount', () => authApi.deleteAccount('tok'), /eliminar la cuenta/],
    ['updateStaff', () => authApi.updateStaff('id-1', { isActive: false }, 'tok'), /colaborador/],
    ['deleteStaff', () => authApi.deleteStaff('id-1', 'tok'), /eliminar colaborador/],
    ['createRole', () => authApi.createRole({ name: 'X', permissions: [] }, 'tok'), /crear rol/],
    ['updateRole', () => authApi.updateRole('R', { name: 'X' }, 'tok'), /actualizar rol/],
    ['deleteRole', () => authApi.deleteRole('R', 'tok'), /eliminar rol/],
    ['getRoles', () => authApi.getRoles('tok'), /consultar roles/],
    ['getPermissionsCatalog', () => authApi.getPermissionsCatalog('tok'), /catálogo/],
  ])('%s', async (_name, call, message) => {
    fetchMock.mockResolvedValue(noJson(502));
    await expect(call()).rejects.toThrow(message);
  });

  it('getSetupStatus devuelve configured=false si la respuesta no es 2xx', async () => {
    fetchMock.mockResolvedValue(noJson(503));
    await expect(authApi.getSetupStatus()).resolves.toEqual({ configured: false });
  });

  it('logout ignora los errores de red y no envía Authorization sin token', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(authApi.logout()).resolves.toBeUndefined();
    const headers = fetchMock.mock.calls[0][1]?.headers as Headers;
    expect(headers.has('Authorization')).toBe(false);
  });

  it('los endpoints de personal usan el mensaje por defecto si el error no trae message', async () => {
    fetchMock.mockImplementation(async () => json({}, 500));
    await expect(authApi.getAllStaff('tok')).rejects.toThrow('Error al obtener personal');
    await expect(
      authApi.createStaff({ firstName: 'A', lastName: 'B', roles: ['MESERO'] }, 'tok'),
    ).rejects.toThrow('Error al crear personal');
    await expect(authApi.updateStaffStatus('id', true, 'tok')).rejects.toThrow(
      'Error al actualizar estado del empleado',
    );
    await expect(authApi.resetStaffPassword('id', 'tok')).rejects.toThrow(
      'Error al resetear contraseña',
    );
  });
});

describe('authApi.login: tipo de usuario y permisos', () => {
  it('reconoce al administrador por correo con staffId ADM* y envía loginType', async () => {
    fetchMock.mockResolvedValue(
      json({
        accessToken: 'at',
        mustChangePassword: false,
        user: { id: 'u1', email: 'admin@fmat.mx', staffId: 'ADM000001', roles: [] },
      }),
    );

    const { user } = await authApi.login(' admin@fmat.mx ', 'x', 'ADMIN');

    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({
      identifier: 'admin@fmat.mx',
      password: 'x',
      loginType: 'ADMIN',
    });
    expect(user.userType).toBe('ADMIN');
    expect(user.displayName).toBe('Gerente General');
    expect(user.roleLabel).toBe('Administrador');
    expect(user.permissions).toEqual([]);
  });

  it('personal sin roles: etiqueta "Personal" y permisos enviados por el backend', async () => {
    fetchMock.mockResolvedValue(
      json({
        accessToken: 'at',
        mustChangePassword: true,
        user: { id: 'u2', staffId: 'M000002', permissions: ['sala:tables:view'] },
      }),
    );

    const { user } = await authApi.login('M000002', 'x');

    expect(user.userType).toBe('STAFF');
    expect(user.roleLabel).toBe('Personal');
    expect(user.displayName).toBe('Colaborador M000002');
    expect(user.permissions).toEqual(['sala:tables:view']);
    expect(user.mustChangePassword).toBe(true);
  });

  it('une los permisos por defecto de varios roles sin duplicados (incluye el alias CHEF)', async () => {
    fetchMock.mockResolvedValue(
      json({ accessToken: 'at', user: { id: 'u3', staffId: 'C1', roles: ['CHEF', 'COCINERO'] } }),
    );

    const { user } = await authApi.login('C1', 'x');

    expect(user.permissions).toContain('kitchen:orders:void_error');
    expect(new Set(user.permissions).size).toBe(user.permissions.length);
  });
});

describe('authApi.setupAdmin', () => {
  it('sin nombre usa "Administrador Principal" y el staffId por defecto', async () => {
    fetchMock.mockResolvedValue(json({ accessToken: 'at', user: { id: 'a1', email: 'a@b.mx' } }));

    const { user } = await authApi.setupAdmin({ email: 'a@b.mx', password: 'x' });

    expect(user.displayName).toBe('Administrador Principal');
    expect(user.staffId).toBe('ADM000001');
  });
});

describe('authApi.getMe: formas alternativas de /auth/me', () => {
  it('roles como objetos y datos dentro de staffProfile', async () => {
    fetchMock.mockResolvedValue(
      json({
        id: 's1',
        roles: [{ code: 'MESERO' }, {}],
        staffProfile: { staffId: 'M000009', firstName: 'Ana', lastName: 'Ruiz' },
        passwordStatus: 'TEMPORARY',
      }),
    );

    const user = await authApi.getMe('tok');

    expect(user.roles).toEqual(['MESERO', '']);
    expect(user.staffId).toBe('M000009');
    expect(user.displayName).toBe('Ana Ruiz');
    expect(user.userType).toBe('STAFF');
    expect(user.mustChangePassword).toBe(true);
    expect(user.permissions).toContain('orders:orders:create');
  });

  it('administrador sin nombre: usa el correo y staffId ADMIN', async () => {
    fetchMock.mockResolvedValue(json({ id: 'a1', email: 'jefe@fmat.mx' }));

    const user = await authApi.getMe('tok');

    expect(user.userType).toBe('ADMIN');
    expect(user.staffId).toBe('ADMIN');
    expect(user.displayName).toBe('jefe@fmat.mx');
    expect(user.roleLabel).toBe('Administrador');
  });

  it('personal sin nombre ni correo: "Colaborador" y staffId por defecto', async () => {
    fetchMock.mockResolvedValue(json({ id: 's2' }));

    const user = await authApi.getMe('tok');

    expect(user.userType).toBe('STAFF');
    expect(user.staffId).toBe('E000000');
    expect(user.displayName).toBe('Colaborador');
    expect(user.roleLabel).toBe('Personal');
  });

  it('staffId en la raíz de la respuesta', async () => {
    fetchMock.mockResolvedValue(json({ id: 's3', staffId: 'H000001', roles: ['HOST'] }));
    expect((await authApi.getMe('tok')).staffId).toBe('H000001');
  });
});

describe('authApi: mapeo de personal con campos ausentes', () => {
  it('getAllStaff completa nombre, staffId, roles y permisos', async () => {
    fetchMock.mockResolvedValue(
      json([
        { id: 'x1', isActive: true, passwordStatus: 'TEMPORARY' },
        {
          id: 'x2',
          staffId: 'M1',
          firstName: 'Luis',
          roles: ['MESERO'],
          permissions: ['orders:orders:view'],
          isActive: false,
          passwordStatus: 'ACTIVE',
          passwordResetRequested: true,
        },
      ]),
    );

    const [sinDatos, conDatos] = await authApi.getAllStaff('tok');

    expect(sinDatos).toMatchObject({
      staffId: 'E000000',
      displayName: 'Colaborador',
      roles: [],
      permissions: [],
      mustChangePassword: true,
      passwordResetRequested: false,
    });
    expect(conDatos).toMatchObject({
      displayName: 'Luis',
      permissions: ['orders:orders:view'],
      passwordResetRequested: true,
    });
  });

  it('updateStaff sin nombre ni roles devuelve "Colaborador" y conserva permisos del backend', async () => {
    fetchMock.mockResolvedValueOnce(json({ id: 'x1', passwordStatus: 'ACTIVE' }));
    const sinDatos = await authApi.updateStaff('x1', { isActive: true }, 'tok');
    expect(sinDatos).toMatchObject({ displayName: 'Colaborador', roles: [], permissions: [] });

    fetchMock.mockResolvedValueOnce(
      json({ id: 'x1', lastName: 'Paz', roles: ['HOST'], permissions: ['sala:tables:view'] }),
    );
    const conPermisos = await authApi.updateStaff('x1', { roles: ['HOST'] }, 'tok');
    expect(conPermisos).toMatchObject({ displayName: 'Paz', permissions: ['sala:tables:view'] });
  });

  it('createStaff toma staffId, id y permisos del objeto employee', async () => {
    fetchMock.mockResolvedValue(
      json({
        temporaryPassword: 'Tmp-123',
        employee: { id: 'e1', staffId: 'M000010', permissions: ['orders:orders:view'] },
      }),
    );

    const result = await authApi.createStaff(
      { firstName: 'Eva', lastName: 'Sol', roles: ['MESERO'] },
      'tok',
    );

    expect(result.staffId).toBe('M000010');
    expect(result.temporaryPassword).toBe('Tmp-123');
    expect(result.user).toMatchObject({ id: 'e1', permissions: ['orders:orders:view'] });
  });

  it('createStaff sin employee usa el id de la raíz y los permisos de los roles', async () => {
    fetchMock.mockResolvedValue(json({ id: 'r1', staffId: 'H000002' }));

    const result = await authApi.createStaff(
      { firstName: 'Ivo', lastName: 'Gil', roles: ['HOST'] },
      'tok',
    );

    expect(result.user.id).toBe('r1');
    expect(result.user.permissions).toContain('sala:reservations:create');
  });
});
