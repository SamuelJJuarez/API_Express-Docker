/**
 * Módulo de conexión a PostgreSQL (Pool).
 * - Carga variables de entorno desde .env
 * - Crea un Pool de conexiones reutilizable (ideal para APIs Node/Express)
 * - Configura la zona horaria por conexión
 * - Incluye lógica de reintento al iniciar para entornos como Docker
 */

const { Pool } = require('pg');           // Cliente oficial de PostgreSQL para Node.js (pool de conexiones)
require('dotenv').config();               // Carga variables de entorno definidas en el archivo .env a process.env

/**
 * Instancia del pool de conexiones.
 * Se recomienda usar Pool para evitar abrir/cerrar conexiones por cada request,
 * mejorando rendimiento y estabilidad.
 */
const pool = new Pool({
  // Parámetros de conexión (provenientes de variables de entorno)
  host: process.env.DB_HOST,              // Host/IP del servidor PostgreSQL (ej. "localhost" o nombre del servicio en Docker)
  port: process.env.DB_PORT,              // Puerto de PostgreSQL (por defecto 5432)
  user: process.env.DB_USER,              // Usuario de la base de datos
  password: process.env.DB_PASSWORD,      // Contraseña del usuario
  database: process.env.DB_NAME,          // Nombre de la base de datos

  // Configuraciones adicionales (útiles en contenedores o entornos concurrentes)
  max: 20,                                // Máximo número de conexiones simultáneas en el pool
  idleTimeoutMillis: 30000,               // Tiempo máximo (ms) que una conexión puede estar inactiva antes de cerrarse
  connectionTimeoutMillis: 10000,         // Tiempo máximo (ms) para establecer una conexión antes de lanzar error
});

/**
 * Evento "connect": se dispara cada vez que el pool crea una nueva conexión.
 * Aquí se configura la zona horaria para asegurar consistencia en timestamps
 * (fechas/horas) al consultar o insertar datos.
 */
pool.on('connect', (client) => {
  client.query("SET timezone = 'America/Mexico_City'");
});

/**
 * Intenta conectarse al pool con reintentos.
 * Esto es especialmente útil cuando la app arranca antes que la BD (caso típico en Docker Compose).
 *
 * @param {number} maxRetries - Número máximo de reintentos.
 * @param {number} delay - Tiempo de espera (ms) entre reintentos.
 * @returns {Promise<void>}
 */
const connectWithRetry = async (maxRetries = 5, delay = 5000) => {
  // Se realizan múltiples intentos de conexión, esperando "delay" ms entre cada uno.
  for (let i = 0; i < maxRetries; i++) {
    try {
      // Solicita una conexión al pool para validar conectividad.
      const client = await pool.connect();

      console.log('Conectado a la base de datos PostgreSQL');

      // Importante: liberar el cliente para devolverlo al pool.
      client.release();
      return; // Si conecta, se termina la función.
    } catch (err) {
      // Log de error controlado para diagnóstico (sin detener el proceso inmediatamente).
      console.log(
        `Intento ${i + 1}/${maxRetries} - Error al conectar a la base de datos:`,
        err.message
      );

      // Si aún quedan reintentos, espera antes de volver a intentar.
      if (i < maxRetries - 1) {
        console.log(`Reintentando en ${delay / 1000} segundos...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  // Si llega aquí, se agotaron los reintentos.
  console.error('No se pudo conectar a la base de datos después de varios intentos');
};

/**
 * Se ejecuta el intento de conexión al iniciar el módulo.
 * Nota: este módulo se importa normalmente al arrancar la API, por lo que este check
 * valida disponibilidad de la BD desde el inicio.
 */
connectWithRetry();

/**
 * Evento "error": se dispara cuando ocurre un error inesperado en el pool
 * (por ejemplo, conexiones terminadas abruptamente).
 * Se registra para monitoreo y diagnóstico.
 */
pool.on('error', (err) => {
  console.error('Error inesperado en el pool de conexiones:', err);
});

/**
 * Exporta el pool para reutilizarlo en toda la aplicación:
 * - Controladores
 * - Servicios
 * - Repositorios/DAOs
 */
module.exports = pool;
