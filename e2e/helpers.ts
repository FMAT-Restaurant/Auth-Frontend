import { Page } from '@playwright/test';

export interface ConsoleIssue {
  type: string;
  text: string;
  location?: string;
}

export function setupConsoleMonitor(page: Page): {
  errors: ConsoleIssue[];
  warnings: ConsoleIssue[];
} {
  const errors: ConsoleIssue[] = [];
  const warnings: ConsoleIssue[] = [];

  page.on('console', (msg) => {
    const text = msg.text();
    const type = msg.type();
    const location = msg.location().url;

    if (type === 'error') {
      errors.push({ type, text, location });
    } else if (type === 'warning') {
      warnings.push({ type, text, location });
    }
  });

  page.on('pageerror', (err) => {
    errors.push({
      type: 'uncaught-exception',
      text: `${err.name}: ${err.message}\n${err.stack || ''}`,
    });
  });

  return { errors, warnings };
}

/**
 * La sesión vive solo en memoria (#6): al cargar, la app la recupera con
 * POST /auth/refresh (cookie HttpOnly) y GET /auth/me. Las pruebas simulan esas
 * dos respuestas del backend en lugar de escribir en localStorage.
 *
 * Los cuerpos de /auth/me siguen la forma real de AuthService.getMe en
 * Auth-Backend: staffId plano (el administrador inicial es 'ADM000001'), mustChangePassword y
 * allowedViews calculadas por rol.
 */
type MeResponse = {
  id: string;
  staffId: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  email: string | null;
  userType: 'ADMIN' | 'STAFF';
  roles: string[];
  permissions: string[];
  passwordStatus: 'ACTIVE' | 'TEMPORARY';
  mustChangePassword: boolean;
  allowedViews: string[];
};

/** Copia de ROLE_VIEWS_MAP (Auth-Backend, views.constant.ts) para los roles de las pruebas. */
const ROLE_VIEWS: Record<string, string[]> = {
  ADMINISTRADOR: [
    'admin-dashboard',
    'staff-management',
    'sala-view',
    'menu-view',
    'orders-view',
    'kitchen-view',
    'inventory-view',
    'billing-view',
  ],
  HOST: ['sala-view'],
  ALMACENISTA: ['inventory-view'],
  GESTOR_MENU: ['menu-view'],
  MESERO: ['orders-pos-view', 'sala-view'],
  CHEF_MASTER: ['kitchen-kds-view'],
  COCINERO: ['kitchen-kds-view'],
  CAJERO: ['billing-view'],
};

function viewsForRoles(roles: string[]): string[] {
  return [...new Set(roles.flatMap((role) => ROLE_VIEWS[role] ?? []))];
}

async function mockRestoredSession(page: Page, accessToken: string, me: MeResponse) {
  await page.route('**/api/v1/auth/refresh', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ accessToken }),
    }),
  );
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(me) }),
  );
}

export async function injectAdminSession(page: Page) {
  const roles = ['ADMINISTRADOR'];
  await mockRestoredSession(page, 'mock_admin_jwt_token_for_audit', {
    id: 'b29ba2fc-4ac9-4ac9-af46-986a4089dbd5',
    staffId: 'ADM000001',
    firstName: 'Héctor',
    lastName: 'Pizza',
    email: 'admin@fmat.com',
    userType: 'ADMIN',
    roles,
    permissions: ['*'],
    passwordStatus: 'ACTIVE',
    mustChangePassword: false,
    allowedViews: viewsForRoles(roles),
  });
}

export async function injectStaffSession(page: Page, roles: string[] = ['MESERO']) {
  await mockRestoredSession(page, 'mock_staff_jwt_token_for_audit', {
    id: '59aaa30e-4075-436e-9c61-b35a49fadbc3',
    staffId: 'M000003',
    firstName: 'Tony',
    lastName: 'Polanco',
    email: null,
    userType: 'STAFF',
    roles,
    permissions: [
      'orders:orders:view',
      'orders:orders:create',
      'menu:catalog:read',
      'sala:tables:view',
    ],
    passwordStatus: 'ACTIVE',
    mustChangePassword: false,
    allowedViews: viewsForRoles(roles),
  });
}

/**
 * En pantallas < 1024px la barra lateral vive en un drawer oculto (DEF-M-12, proyecto
 * mobile-375). Lo abre solo en esos anchos; en escritorio no hace nada.
 */
export async function abrirMenuSiEsMovil(page: Page) {
  const ancho = page.viewportSize()?.width ?? 1280;
  if (ancho < 1024) {
    await page.getByRole('button', { name: /Abrir navegación lateral/i }).click();
  }
}
