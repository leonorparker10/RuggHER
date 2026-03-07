// src/config/api.ts

// Production API URL (Render deployment)
export const API_BASE_URL = "https://ruggher-backend.onrender.com";

// Local development (uncomment when working locally)
// const LOCAL_IP = "192.168.0.187";
// export const API_BASE_URL = `http://${LOCAL_IP}:8000`;

export const API_ENDPOINTS = {
    // Auth
    SIGNUP: `${API_BASE_URL}/api/auth/signup`,
    LOGIN: `${API_BASE_URL}/api/auth/login`,
    FORGOT_PASSWORD: `${API_BASE_URL}/api/auth/forgot-password`,
    CHANGE_PASSWORD: `${API_BASE_URL}/api/auth/change-password`,

    // Users
    GET_PROFILE: `${API_BASE_URL}/api/users/profile`,
    UPDATE_PROFILE: `${API_BASE_URL}/api/users/profile`,

    // Cycle
    GET_CYCLE_SETTINGS: `${API_BASE_URL}/api/cycle/settings`,
    UPDATE_CYCLE_SETTINGS: `${API_BASE_URL}/api/cycle/settings`,
    LOG_PERIOD_DAY: `${API_BASE_URL}/api/cycle/log-period-day`,
    GET_LOGGED_DAYS: `${API_BASE_URL}/api/cycle/logged-days`,

    // Workouts
    CREATE_RUN: `${API_BASE_URL}/api/workouts/runs`,
    CREATE_GYM: `${API_BASE_URL}/api/workouts/gym`,
    GET_WORKOUTS: `${API_BASE_URL}/api/workouts`,
    CREATE_RUGBY_EVENT: `${API_BASE_URL}/api/workouts/rugby-event`,

    // Injuries
    CREATE_INJURY: `${API_BASE_URL}/api/injuries`,
    GET_INJURIES: `${API_BASE_URL}/api/injuries`,
    UPDATE_INJURY: `${API_BASE_URL}/api/injuries`,

    // Emergency Contacts
    CREATE_CONTACT: `${API_BASE_URL}/api/contacts`,
    GET_CONTACTS: `${API_BASE_URL}/api/contacts`,
    DELETE_CONTACT: `${API_BASE_URL}/api/contacts`,
};