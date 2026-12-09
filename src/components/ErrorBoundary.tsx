import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = 'Ocurrió un problema inesperado al cargar el registro.';
    if (error?.message?.includes('Quota exceeded')) {
      message =
        'Se alcanzó el límite diario gratuito de la base de datos. El límite se restablece mañana a medianoche (hora del Pacífico).';
    } else if (error?.message?.includes('permission') || error?.message?.includes('PERMISSION_DENIED')) {
      message =
        'No fue posible completar la operación en la nube por falta de permisos. Verifica tu sesión de maestro.';
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught error:', error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-sm">
            <h2 className="font-display text-lg font-bold text-slate-900 mb-2">
              Aviso del Registro de Tareas
            </h2>
            <p className="text-sm text-slate-600 mb-5 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[#1d4ed8] text-white text-sm font-semibold hover:bg-[#1e40af] transition-colors cursor-pointer"
            >
              Recargar página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
