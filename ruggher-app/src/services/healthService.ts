/**
 * healthService.ts
 * Cross-platform health data integration for RuggHER
 * iOS: Apple HealthKit (react-native-health)
 * Android: Google Health Connect (react-native-health-connect)
 * Reads steps, distance, calories, heart rate, sleep
 */
import { NativeModules, Platform } from 'react-native';

// iOS - Apple HealthKit
const { AppleHealthKit } = NativeModules;

const iosPermissions = {
  permissions: {
    read: [
      'Steps', 'DistanceWalkingRunning', 'ActiveEnergyBurned',
      'Workout', 'HeartRate', 'SleepAnalysis',
    ],
    write: ['Workout'],
  },
};

// Android - Health Connect
let HealthConnect: any = null;
if (Platform.OS === 'android') {
  try {
    HealthConnect = require('react-native-health-connect');
  } catch (e) {
    console.warn('⚠️ Health Connect unavailable:', e);
  }
}

// Public API - same interface for both platforms


/** Check if health integration is available on this platform */
export const isHealthAvailable = (): boolean => {
  return Platform.OS === 'ios' || Platform.OS === 'android';
};

/** Initialise health service and request permissions */
export const initializeHealthKit = async (): Promise<boolean> => {
  if (Platform.OS === 'ios') {
    return initIOS();
  } else if (Platform.OS === 'android') {
    return initAndroid();
  }
  return false;
};

/** Get today's step count */
export const getSteps = async (date: Date = new Date()): Promise<number> => {
  if (Platform.OS === 'ios') return getStepsIOS(date);
  if (Platform.OS === 'android') return getStepsAndroid(date);
  return 0;
};

/** Get walking/running distance in km */
export const getDistance = async (date: Date = new Date()): Promise<number> => {
  if (Platform.OS === 'ios') return getDistanceIOS(date);
  if (Platform.OS === 'android') return getDistanceAndroid(date);
  return 0;
};

/** Get active calories burned */
export const getCalories = async (date: Date = new Date()): Promise<number> => {
  if (Platform.OS === 'ios') return getCaloriesIOS(date);
  if (Platform.OS === 'android') return getCaloriesAndroid(date);
  return 0;
};

/** Get latest heart rate (bpm) */
export const getHeartRate = async (): Promise<number> => {
  if (Platform.OS === 'ios') return getHeartRateIOS();
  if (Platform.OS === 'android') return getHeartRateAndroid();
  return 0;
};

/** Get last night's sleep in hours */
export const getSleep = async (): Promise<number> => {
  if (Platform.OS === 'ios') return getSleepIOS();
  if (Platform.OS === 'android') return getSleepAndroid();
  return 0;
};

/** Get all health data for today in one call */
export const getTodaysSummary = async () => {
  const today = new Date();
  const [steps, distance, calories, heartRate, sleep] = await Promise.all([
    getSteps(today),
    getDistance(today),
    getCalories(today),
    getHeartRate(),
    getSleep(),
  ]);
  return { steps, distance, calories, heartRate, sleep };
};

// iOS implementations


function initIOS(): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      AppleHealthKit.initHealthKit(iosPermissions, (error: any) => {
        if (error) {
          console.log('HealthKit init error:', error);
          resolve(false);
        } else {
          console.log('HealthKit initialised');
          resolve(true);
        }
      });
    } catch (e) {
      console.log('HealthKit not supported:', e);
      resolve(false);
    }
  });
}

function getStepsIOS(date: Date): Promise<number> {
  return new Promise((resolve) => {
    try {
      AppleHealthKit.getStepCount({ date: date.toISOString() }, (err: any, results: any) => {
        if (err) { resolve(0); return; }
        resolve(Math.round(results.value));
      });
    } catch { resolve(0); }
  });
}

function getDistanceIOS(date: Date): Promise<number> {
  return new Promise((resolve) => {
    try {
      AppleHealthKit.getDistanceWalkingRunning({ date: date.toISOString() }, (err: any, results: any) => {
        if (err) { resolve(0); return; }
        resolve(parseFloat((results.value / 1000).toFixed(2)));
      });
    } catch { resolve(0); }
  });
}

function getCaloriesIOS(date: Date): Promise<number> {
  return new Promise((resolve) => {
    try {
      const options = {
        startDate: new Date(date.getFullYear(), date.getMonth(), date.getDate()).toISOString(),
        endDate: date.toISOString(),
      };
      AppleHealthKit.getActiveEnergyBurned(options, (err: any, results: any[]) => {
        if (err || !results.length) { resolve(0); return; }
        const total = results.reduce((sum: number, r: any) => sum + r.value, 0);
        resolve(Math.round(total));
      });
    } catch { resolve(0); }
  });
}

function getHeartRateIOS(): Promise<number> {
  return new Promise((resolve) => {
    try {
      const options = {
        unit: 'bpm',
        startDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        endDate: new Date().toISOString(),
        ascending: false,
        limit: 1,
      };
      AppleHealthKit.getHeartRateSamples(options, (err: any, results: any[]) => {
        if (err || !results.length) { resolve(0); return; }
        resolve(Math.round(results[0].value));
      });
    } catch { resolve(0); }
  });
}

function getSleepIOS(): Promise<number> {
  return new Promise((resolve) => {
    try {
      const now = new Date();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      AppleHealthKit.getSleepSamples(
          { startDate: yesterday.toISOString(), endDate: now.toISOString() },
          (err: any, results: any[]) => {
            if (err || !results.length) { resolve(0); return; }
            const asleep = results.filter((s: any) => s.value === 'ASLEEP' || s.value === 'INBED');
            let mins = 0;
            asleep.forEach((s: any) => {
              mins += (new Date(s.endDate).getTime() - new Date(s.startDate).getTime()) / 60000;
            });
            resolve(parseFloat((mins / 60).toFixed(1)));
          }
      );
    } catch { resolve(0); }
  });
}

// Android implementations

async function initAndroid(): Promise<boolean> {
  try {
    const isAvailable = await HealthConnect.getSdkStatus();
    if (isAvailable !== 3) {
      console.log('Health Connect not available, status:', isAvailable);
      return false;
    }
    await HealthConnect.initialize();
    const granted = await HealthConnect.requestPermission([
      { accessType: 'read', recordType: 'Steps' },
      { accessType: 'read', recordType: 'Distance' },
      { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
      { accessType: 'read', recordType: 'HeartRate' },
      { accessType: 'read', recordType: 'SleepSession' },
    ]);
    console.log('Health Connect initialised, permissions:', granted.length);
    return granted.length > 0;
  } catch (e) {
    console.log('Health Connect init error:', e);
    return false;
  }
}

function getTodayRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return {
    operator: 'between',
    startTime: start.toISOString(),
    endTime: now.toISOString(),
  };
}

async function getStepsAndroid(date: Date): Promise<number> {
  try {
    const result = await HealthConnect.readRecords('Steps', { timeRangeFilter: getTodayRange() });
    if (!result?.records?.length) return 0;
    return result.records.reduce((sum: number, r: any) => sum + (r.count || 0), 0);
  } catch { return 0; }
}

async function getDistanceAndroid(date: Date): Promise<number> {
  try {
    const result = await HealthConnect.readRecords('Distance', { timeRangeFilter: getTodayRange() });
    if (!result?.records?.length) return 0;
    const meters = result.records.reduce((sum: number, r: any) => sum + (r.distance?.inMeters || 0), 0);
    return parseFloat((meters / 1000).toFixed(2));
  } catch { return 0; }
}

async function getCaloriesAndroid(date: Date): Promise<number> {
  try {
    const result = await HealthConnect.readRecords('ActiveCaloriesBurned', { timeRangeFilter: getTodayRange() });
    if (!result?.records?.length) return 0;
    return Math.round(result.records.reduce((sum: number, r: any) => sum + (r.energy?.inKilocalories || 0), 0));
  } catch { return 0; }
}

async function getHeartRateAndroid(): Promise<number> {
  try {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const result = await HealthConnect.readRecords('HeartRate', {
      timeRangeFilter: {
        operator: 'between',
        startTime: yesterday.toISOString(),
        endTime: now.toISOString(),
      },
    });
    if (!result?.records?.length) return 0;
    const lastRecord = result.records[result.records.length - 1];
    if (lastRecord.samples?.length) {
      return Math.round(lastRecord.samples[lastRecord.samples.length - 1].beatsPerMinute);
    }
    return 0;
  } catch { return 0; }
}

async function getSleepAndroid(): Promise<number> {
  try {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const result = await HealthConnect.readRecords('SleepSession', {
      timeRangeFilter: {
        operator: 'between',
        startTime: yesterday.toISOString(),
        endTime: now.toISOString(),
      },
    });
    if (!result?.records?.length) return 0;
    let totalMins = 0;
    result.records.forEach((session: any) => {
      const start = new Date(session.startTime).getTime();
      const end = new Date(session.endTime).getTime();
      totalMins += (end - start) / 60000;
    });
    return parseFloat((totalMins / 60).toFixed(1));
  } catch { return 0; }
}