import React from 'react';
import { Card, Button } from '../ui';
import {
  PackageIcon,
  UtensilsIcon,
  ReceiptIcon,
  MenuBookIcon,
  ArmchairIcon,
  CreditCardIcon,
} from '../ui/Icons';
import type { User } from '../../types/auth';
import type { NavModuleId } from '../layout/Sidebar';

interface DashboardHomeViewProps {
  currentUser: User;
  onNavigate: (moduleId: NavModuleId) => void;
}

interface ModuleCardData {
  moduleId: NavModuleId;
  permissionPrefix: string;
  title: string;
  description: string;
  Icon: React.FC<{ size?: number }>;
}

/** Tarjetas de acceso rápido, en el orden en que se muestran. */
const MODULE_CARDS: ModuleCardData[] = [
  {
    moduleId: 'inventario',
    permissionPrefix: 'inventory',
    title: 'Inventario y Almacén',
    description:
      'Gestión de existencias, control de ingredientes y actualización de estados de disponibilidad.',
    Icon: PackageIcon,
  },
  {
    moduleId: 'ordenes',
    permissionPrefix: 'orders',
    title: 'Órdenes y Pedidos (POS)',
    description:
      'Apertura y captura de comandas, gestión de pedidos por mesa o para llevar y solicitud de cuenta.',
    Icon: ReceiptIcon,
  },
  {
    moduleId: 'cocina',
    permissionPrefix: 'kitchen',
    title: 'Cocina y Pantalla KDS',
    description:
      'Cola de preparación en tiempo real, inicio de cocción de platillos y despacho de comandas.',
    Icon: UtensilsIcon,
  },
  {
    moduleId: 'menu',
    permissionPrefix: 'menu',
    title: 'Menú y Catálogo',
    description:
      'Consulta de catálogo gastronómico, categorías, recetas y disponibilidad comercial.',
    Icon: MenuBookIcon,
  },
  {
    moduleId: 'sala',
    permissionPrefix: 'sala',
    title: 'Sala y Mesas',
    description:
      'Mapa de distribución del restaurante, asignación de comensales y control de mesas.',
    Icon: ArmchairIcon,
  },
  {
    moduleId: 'caja',
    permissionPrefix: 'billing',
    title: 'Caja y Cuentas',
    description: 'Emisión de pre-cuentas de mesa, cobro y registro de formas de pago.',
    Icon: CreditCardIcon,
  },
];

const ModuleCard: React.FC<{
  card: ModuleCardData;
  onNavigate: (moduleId: NavModuleId) => void;
}> = ({ card, onNavigate }) => (
  <Card
    padding="md"
    style={{
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      gap: '16px',
    }}
  >
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          marginBottom: '8px',
        }}
      >
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: 'var(--radius-control)',
            backgroundColor: 'var(--color-primary-soft)',
            color: 'var(--color-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <card.Icon size={20} />
        </div>
        <h3
          style={{
            fontSize: '16px',
            fontWeight: 600,
            color: 'var(--color-ink)',
            margin: 0,
          }}
        >
          {card.title}
        </h3>
      </div>
      <p style={{ fontSize: '13px', color: 'var(--color-muted)', margin: 0 }}>{card.description}</p>
    </div>
    <Button variant="secondary" size="sm" onClick={() => onNavigate(card.moduleId)}>
      Abrir módulo →
    </Button>
  </Card>
);

export const DashboardHomeView: React.FC<DashboardHomeViewProps> = ({
  currentUser,
  onNavigate,
}) => {
  // Accesos rápidos derivados naturalmente de los módulos que tiene asignados
  const availableCards = MODULE_CARDS.filter((card) =>
    currentUser.permissions.some((p) => p === '*' || p.startsWith(`${card.permissionPrefix}:`)),
  );
  const availableModules = availableCards.length;
  const today = new Date().toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
      {/* Encabezado: la identidad (Staff ID y puesto) ya está fija en el Sidebar,
          así que aquí solo va un resumen de la jornada (UI-LAYOUT-006). */}
      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ fontSize: '26px', color: 'var(--color-ink)', fontWeight: 700, margin: 0 }}>
          Bienvenido, {currentUser.displayName}
        </h1>
        <p
          data-testid="dashboard-summary"
          style={{ fontSize: '14px', color: 'var(--color-muted)', margin: '8px 0 0' }}
        >
          <span style={{ textTransform: 'capitalize' }}>{today}</span>
          {' · '}
          {availableModules === 0
            ? 'Aún no tienes módulos asignados. Pide acceso al Administrador.'
            : `Tienes ${availableModules} ${availableModules === 1 ? 'módulo disponible' : 'módulos disponibles'}.`}
        </p>
      </div>

      {/* Módulos disponibles para el usuario */}
      <div style={{ marginBottom: '24px' }}>
        <h2
          style={{
            fontSize: '18px',
            marginBottom: '16px',
            color: 'var(--color-ink)',
            fontWeight: 700,
          }}
        >
          Módulos de trabajo
        </h2>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '16px',
          }}
        >
          {availableCards.map((card) => (
            <ModuleCard key={card.moduleId} card={card} onNavigate={onNavigate} />
          ))}
        </div>
      </div>
    </div>
  );
};
