import { HttpService } from '@nestjs/axios';
import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';

export interface PedidoAgente {
  producto: string;
  precio: number;
  canal: string;
  cliente: string;
  temporada: string;
  fecha_pedido: string; // ISO
  tiempo_resolucion_min?: number;
}

export interface PrediccionConversion {
  probabilidad_conversion: number;
  riesgo: 'Alto' | 'Medio' | 'Bajo';
  modelo_version?: string | number;
}

export interface PrediccionMotivo {
  motivo_probable: string;
  alternativas: { motivo: string; probabilidad: number }[];
  modelo_version?: string | number;
}

export interface VentaDiaria {
  fecha: string; // YYYY-MM-DD
  producto: string;
  unidades: number;
}

export interface MetricasDemanda {
  mae?: number;
  rmse?: number;
  mape?: number;
  wape?: number;
  r2?: number;
}

export interface ResumenDemanda extends MetricasDemanda {
  modelo: string;
  version: number;
  algoritmo: string;
  datos: string;
  filas_entrenamiento: number;
  filas_prueba: number;
}

export interface ProyeccionDemanda {
  modelo: string;
  version: number;
  algoritmo: string;
  datos: string;
  filas_entrenamiento: number;
  filas_prueba: number;
  metricas: MetricasDemanda;
  predicciones: VentaDiaria[];
}

/** Cliente HTTP del Agente Inteligente (FastAPI + MLflow). */
@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);

  constructor(private http: HttpService) { }

  private get baseUrl() {
    return process.env.AGENT_API_URL || 'http://localhost:8000';
  }

  private async call<T>(method: 'get' | 'post', path: string, body?: unknown, timeout = 15000): Promise<T> {
    try {
      const url = `${this.baseUrl}${path}`;
      const res = await firstValueFrom(
        method === 'get'
          ? this.http.get<T>(url, { timeout })
          : this.http.post<T>(url, body, { timeout }),
      );
      return res.data;
    } catch (error: any) {
      const status = error?.response?.status;
      const detail = error?.response?.data?.detail;
      if (status) {
        throw new HttpException(
          typeof detail === 'string' ? detail : 'El Agente Inteligente rechazó la solicitud',
          status >= 400 && status < 500 ? status : HttpStatus.BAD_GATEWAY,
        );
      }
      this.logger.warn(`Agente Inteligente no disponible (${this.baseUrl}${path}): ${error?.message}`);
      throw new HttpException(
        'El Agente Inteligente no está disponible. Verifica que el servicio esté levantado.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  predecirConversion(pedido: PedidoAgente) {
    return this.call<PrediccionConversion>('post', '/predecir-conversion', pedido);
  }

  predecirMotivo(pedido: PedidoAgente) {
    return this.call<PrediccionMotivo>('post', '/predecir-motivo', pedido);
  }

  salud() {
    return this.call<any>('get', '/salud', undefined, 5000);
  }

  modelos() {
    return this.call<{ versiones: any[] }>('get', '/modelos', undefined, 20000);
  }

  reentrenar(pedidos: unknown[]) {
    return this.call<any>('post', '/reentrenar', { pedidos }, 180000);
  }

  /** Modelo de demanda (Reportes): reentrena con el historial de ventas reales del SPP. */
  entrenarDemanda(ventas: VentaDiaria[]) {
    return this.call<ResumenDemanda>('post', '/train', { ventas }, 300000);
  }

  /** Modelo de demanda (Reportes): unidades estimadas por producto y día. */
  proyectarDemanda(body: { desde: string; dias: number; productos: string[] }) {
    return this.call<ProyeccionDemanda>('post', '/predict', body, 300000);
  }
}
