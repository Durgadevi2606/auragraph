/**
 * @module data/india-weather
 * Climatological normals for All-India monthly rainfall (mm) and temperature (°C).
 * Source: India Meteorological Department (IMD) 1981–2010 normal records.
 *
 * Provides a seasonal multimodal pattern:
 * - Rain peak: July / August (Southwest Monsoon)
 * - Rain trough: December / January (Dry winter)
 * - Temperature peak: May (Pre-monsoon summer)
 * - Temperature trough: January (Winter)
 */

export interface ClimatePoint {
  readonly month: string;
  readonly rainfallMm: number;
  readonly tempCelsius: number;
}

export const INDIA_CLIMATE_DATA: ClimatePoint[] = [
  { month: 'Jan', rainfallMm: 17.3, tempCelsius: 18.5 },
  { month: 'Feb', rainfallMm: 21.4, tempCelsius: 21.2 },
  { month: 'Mar', rainfallMm: 29.8, tempCelsius: 25.8 },
  { month: 'Apr', rainfallMm: 38.2, tempCelsius: 29.6 },
  { month: 'May', rainfallMm: 61.5, tempCelsius: 32.4 }, // Temp Peak
  { month: 'Jun', rainfallMm: 165.3, tempCelsius: 31.2 }, // Monsoon arrival
  { month: 'Jul', rainfallMm: 286.5, tempCelsius: 28.7 }, // Rainfall Peak
  { month: 'Aug', rainfallMm: 254.8, tempCelsius: 28.3 },
  { month: 'Sep', rainfallMm: 168.2, tempCelsius: 28.1 },
  { month: 'Oct', rainfallMm: 78.4, tempCelsius: 26.5 },
  { month: 'Nov', rainfallMm: 28.1, tempCelsius: 23.0 },
  { month: 'Dec', rainfallMm: 14.6, tempCelsius: 19.4 }, // Rain Trough
];
