// src/services/api.ts
/**
 * API Service - Central HTTP client for backend communication.
 *
 * Structure:
 * - API_URL: Backend server base URL (development environment)
 * - getToken(): Retrieves JWT authentication token from AsyncStorage
 * - authService: User authentication and profile retrieval
 * - cycleService: Menstrual cycle tracking and settings
 * - userService: User profile management and account operations
 * - workoutService: Workout logging, rugby events, and training data
 * - injuryService: Injury tracking and recovery management
 * - safetyContactsService: Emergency contact management
 *
 * Authentication:
 * - JWT bearer token stored in AsyncStorage after login
 * - Token automatically included in all authenticated requests
 * - Token cleared on logout
 *
 * Error Handling:
 * - All methods throw errors with descriptive messages
 * - HTTP error responses trigger exception throwing
 * - Calling code responsible for try-catch and user feedback
 *
 * Field Name Transformations:
 * - Safety contacts: Frontend uses 'relationship', backend uses 'contact_relationship'
 * - Transformations handled automatically in service methods
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { API_BASE_URL } from '../config/api';
const API_URL = API_BASE_URL;

/**
 * Retrieve JWT authentication token from AsyncStorage.
 * @returns Token string or null if not logged in
 */
const getToken = async () => {
  return await AsyncStorage.getItem('token');
};

/**
 * Authentication Service
 * Handles user registration, login, logout, and current user retrieval.
 */
export const authService = {
  /**
   * Register new user account.
   * @param email - User email address
   * @param password - User password (plain text, hashed by backend)
   * @param firstName - User's first name
   * @param lastName - User's last name
   * @returns Registration response with user details
   */
  register: async (email: string, password: string, firstName: string, lastName: string) => {
    const response = await fetch(`${API_URL}/auth/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password,
        first_name: firstName,
        last_name: lastName,
      }),
    });
    if (!response.ok) throw new Error('Registration failed');
    return response.json();
  },

  signup: async (userData: {
    first_name: string;
    last_name: string;
    email: string;
    password: string;
    date_of_birth: string;
    height: number;
    weight: number;
    rugby_position: string;
    last_period_date: string;
    cycle_length: number;
    period_length: number;
  }) => {
    const response = await fetch(`${API_URL}/auth/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: userData.email,
        password: userData.password,
        first_name: userData.first_name,
        last_name: userData.last_name,
        date_of_birth: userData.date_of_birth,
        height: Number(userData.height),
        weight: Number(userData.weight),
        rugby_position: userData.rugby_position,
        last_period_date: userData.last_period_date,
        cycle_length: Number(userData.cycle_length),
        period_length: Number(userData.period_length),
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      console.log('Backend error:', error);
      throw new Error(typeof error.detail === 'string' ? error.detail : JSON.stringify(error.detail) || 'Signup failed');
    }

    const data = await response.json();
    await AsyncStorage.setItem('token', data.access_token);
    return data;
  },

  /**
   * Authenticate user and store JWT token.
   * @param email - User email address
   * @param password - User password
   * @returns Login response with access_token
   */
  login: async (email: string, password: string) => {
    const requestBody = {email, password};
    console.log('Sending login request:', requestBody);

    const response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    console.log('Response status:', response.status);

    if (!response.ok) {
      const error = await response.json();
      console.log('Error response:', error);
      if (response.status === 403) {
        throw new Error('EMAIL_NOT_VERIFIED');
      }
      throw new Error(error.detail || 'Login failed');
    }

    const data = await response.json();
    // Store JWT token for authenticated requests
    await AsyncStorage.setItem('token', data.access_token);
    return data;
  },

  /**
   * Logout user by clearing stored token.
   */
  logout: async () => {
    await AsyncStorage.removeItem('token');
  },

  /**
   * Get current authenticated user details.
   * @returns User object with profile information
   */
  getUser: async () => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/auth/me`, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to get user');
    return response.json();
  },

  verifyEmail: async (email: string, code: string) => {
    const response = await fetch(`${API_URL}/auth/verify-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({email, code}),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Verification failed');
    }
    return response.json();
  },

  resendVerification: async (email: string) => {
    const response = await fetch(`${API_URL}/auth/resend-verification`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({email}),
    });
    if (!response.ok) throw new Error('Failed to resend verification code');
    return response.json();
  },

  forgotPassword: async (email: string) => {
    const response = await fetch(`${API_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Failed to send reset code');
    }
    return response.json();
  },

  verifyResetCode: async (email: string, code: string) => {
    const response = await fetch(`${API_URL}/auth/verify-reset-code`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, code }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Invalid reset code');
    }
    return response.json();
  },

  resetPassword: async (email: string, code: string, newPassword: string) => {
    const response = await fetch(`${API_URL}/auth/reset-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, code, new_password: newPassword }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Failed to reset password');
    }
    return response.json();
  },
};

/**
 * Cycle Service
 * Manages menstrual cycle tracking, period logging, and cycle settings.
 */
export const cycleService = {
    /**
     * Get user's cycle settings (cycle length and period length).
     * @returns Cycle settings object
     */
    getSettings: async () => {
      const token = await getToken();
      const response = await fetch(`${API_URL}/cycle/settings`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (!response.ok) throw new Error('Failed to get settings');
      return response.json();
    },


  /**
   * Update cycle settings.
   * @param cycleLength - Total cycle length in days (e.g., 28)
   * @param periodLength - Period duration in days (e.g., 5)
   * @returns Updated settings object
   */
  updateSettings: async (cycleLength: number, periodLength: number) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/cycle/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        cycle_length: cycleLength,
        period_length: periodLength,
      }),
    });
    if (!response.ok) throw new Error('Failed to update settings');
    return response.json();
  },

  /**
   * Log a period day.
   * @param date - Date string in YYYY-MM-DD format
   * @returns Created period day record
   */
  logPeriodDay: async (date: string) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/cycle/period-days`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ date }),
    });
    if (!response.ok) throw new Error('Failed to log period day');
    return response.json();
  },

  /**
   * Delete a logged period day.
   * @param date - Date string in YYYY-MM-DD format
   * @returns Deletion confirmation
   */
  deletePeriodDay: async (date: string) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/cycle/period-days/${date}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to delete period day');
    return response.json();
  },

  /**
   * Get all logged period days for the user.
   * @returns Array of period day records
   */
  getLoggedDays: async () => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/cycle/logged-days`, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to get logged days');
    return response.json();
  },
};

/**
 * User Service
 * Manages user profile, password changes, and account deletion.
 */
export const userService = {
  /**
   * Get user profile details.
   * @returns User profile object with all fields
   */
  getProfile: async () => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/users/me`, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to get profile');
    return response.json();
  },

  /**
   * Update user profile.
   * All fields are optional - only provided fields are updated.
   * @param data - Profile fields to update
   * @returns Updated user profile
   */
  updateProfile: async (data: {
    first_name?: string;
    last_name?: string;
    email?: string;
    date_of_birth?: string;
    height?: number;
    weight?: number;
    rugby_position?: string;
  }) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/users/me`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to update profile');
    return response.json();
  },

  /**
   * Change user password.
   * Requires current password for verification.
   * @param currentPassword - User's current password
   * @param newPassword - New password (min 8 characters)
   * @returns Password change confirmation
   */
  changePassword: async (currentPassword: string, newPassword: string) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/users/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword,
      }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Failed to change password');
    }
    return response.json();
  },

  /**
   * Delete user account permanently.
   * This action cannot be undone - all user data is deleted.
   * @returns Deletion confirmation
   */
  deleteAccount: async () => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/users/me`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to delete account');
    return response.json();
  },
};

/**
 * Workout Service
 * Manages workout logging (runs and gym), rugby events, and training data.
 */
export const workoutService = {
  /**
   * Log a run workout.
   * Backend automatically calculates pace from distance and duration.
   * @param date - Date in DD/MM/YYYY format
   * @param distance - Distance in kilometres
   * @param duration - Time in HH:MM:SS format
   * @param notes - Optional workout notes
   * @returns Created workout with calculated pace
   */
  logRun: async (date: string, distance: number, duration: string, notes?: string) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/workouts/runs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        date,
        distance,
        duration,
        notes,
      }),
    });
    if (!response.ok) throw new Error('Failed to log run');
    return response.json();
  },

  /**
   * Log a gym workout with exercises.
   * @param date - Date in DD/MM/YYYY format
   * @param exercises - Array of exercises with sets (reps and weight)
   * @param notes - Optional session notes
   * @returns Created gym workout
   */
  logGym: async (date: string, exercises: any[], notes?: string) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/workouts/gym`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        date,
        exercises,
        notes,
      }),
    });
    if (!response.ok) throw new Error('Failed to log gym session');
    return response.json();
  },

  /**
   * Get workouts within date range.
   * @param startDate - Optional start date (YYYY-MM-DD)
   * @param endDate - Optional end date (YYYY-MM-DD)
   * @returns Array of workouts
   */
  getWorkouts: async (startDate?: string, endDate?: string) => {
    const token = await getToken();
    let url = `${API_URL}/workouts/`;
    const params = new URLSearchParams();
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    if (params.toString()) url += `?${params.toString()}`;

    const response = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to get workouts');
    return response.json();
  },

  /**
   * Mark workout as completed.
   * @param workoutId - Workout ID
   * @returns Updated workout
   */
  completeWorkout: async (workoutId: number) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/workouts/${workoutId}/complete`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to complete workout');
    return response.json();
  },

  /**
   * Skip workout (triggers AI adaptation message).
   * @param workoutId - Workout ID
   * @returns Skip response with AI message
   */
  skipWorkout: async (workoutId: number) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/workouts/${workoutId}/skip`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to skip workout');
    return response.json();
  },

  /**
   * Delete workout permanently.
   * @param workoutId - Workout ID
   * @returns Deletion confirmation
   */
  deleteWorkout: async (workoutId: number) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/workouts/${workoutId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to delete workout');
    return response.json();
  },

  /**
   * Add rugby event (training or match).
   * @param date - Date in DD/MM/YYYY format
   * @param type - 'Training' or 'Match'
   * @param time - Optional time in HH:MM format
   * @param location - Optional location
   * @param opponent - Optional opponent (required for matches)
   * @returns Created rugby event
   */
  addRugbyEvent: async (date: string, type: string, time?: string, location?: string, opponent?: string, durationMinutes?: number, warmupTime?: string, kickoffTime?: string) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/workouts/rugby-events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        date,
        rugby_type: type,
        time,
        location,
        opponent,
        duration_minutes: durationMinutes,
        warmup_time: warmupTime,
        kickoff_time: kickoffTime,
      }),
    });
    if (!response.ok) {
      const error = await response.json();
      console.error('Backend error response:', JSON.stringify(error, null, 2));
      throw new Error(error.detail || 'Failed to add rugby event');
    }
    return response.json();
  },

  /**
   * Get rugby events within date range.
   * @param startDate - Optional start date (YYYY-MM-DD)
   * @param endDate - Optional end date (YYYY-MM-DD)
   * @returns Array of rugby events
   */
  getRugbyEvents: async (startDate?: string, endDate?: string) => {
    const token = await getToken();
    let url = `${API_URL}/workouts/rugby-events`;
    const params = new URLSearchParams();
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    if (params.toString()) url += `?${params.toString()}`;

    const response = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to get rugby events');
    return response.json();
  },

  /**
   * Cancel rugby event (triggers AI adaptation message).
   * @param eventId - Rugby event ID
   * @returns Skip response with AI message
   */
  skipRugbyEvent: async (eventId: number) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/workouts/rugby-events/${eventId}/skip`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to skip rugby event');
    return response.json();
  },

  /**
   * Delete rugby event permanently.
   * @param eventId - Rugby event ID
   * @returns Deletion confirmation
   */
  deleteRugbyEvent: async (eventId: number) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/workouts/rugby-events/${eventId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to delete rugby event');
    return response.json();
  },
};

/**
 * Injury Service
 * Manages injury tracking, recovery status, and injury history.
 */
export const injuryService = {
  /**
   * Get injuries with optional status filter.
   * @param status - Optional filter: 'current', 'recovered', or undefined for all
   * @returns Array of injuries
   */
  getInjuries: async (status?: string) => {
    const token = await getToken();
    let url = `${API_URL}/injuries/`;
    if (status) {
      url += `?status=${status.toLowerCase()}`;
    }

    const response = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to get injuries');
    return response.json();
  },

  /**
   * Create new injury record.
   * @param name - Injury name/description
   * @param bodyPart - Affected body part
   * @param dateOccurred - Date in DD/MM/YYYY format
   * @param severity - 'Minor', 'Moderate', or 'Severe'
   * @param notes - Optional injury notes
   * @returns Created injury record
   */
  createInjury: async (
      name: string,
      bodyPart: string,
      dateOccurred: string,
      severity: string,
      notes?: string
  ) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/injuries/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        name,
        body_part: bodyPart,
        date_occurred: dateOccurred,
        severity,
        notes,
      }),
    });
    if (!response.ok) throw new Error('Failed to create injury');
    return response.json();
  },

  /**
   * Mark injury as recovered.
   * Sets status to 'recovered' and records recovery date.
   * @param injuryId - Injury ID
   * @returns Updated injury with recovery date
   */
  markAsRecovered: async (injuryId: number) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/injuries/${injuryId}/recover`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to mark injury as recovered');
    return response.json();
  },

  /**
   * Delete injury permanently.
   * @param injuryId - Injury ID
   * @returns Deletion confirmation
   */
  deleteInjury: async (injuryId: number) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/injuries/${injuryId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to delete injury');
    return response.json();
  },
};

/**
 * Safety Contacts Service
 * Manages emergency contacts for safety alert system.
 *
 * Field Name Transformation:
 * - Frontend uses 'relationship' field
 * - Backend uses 'contact_relationship' field
 * - Service automatically handles transformation in both directions
 */
export const safetyContactsService = {
  /**
   * Get all emergency contacts sorted by priority.
   * @returns Array of contacts with 'relationship' field
   */
  getContacts: async () => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/safety-contacts/`, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to get contacts');
    const contacts = await response.json();

    // Transform backend field name to frontend field name
    return contacts.map((contact: any) => ({
      ...contact,
      relationship: contact.contact_relationship,
    }));
  },

  /**
   * Create new emergency contact.
   * @param name - Contact name
   * @param phone - Phone number (digits only)
   * @param relationship - Relationship to user (e.g., 'Coach', 'Friend')
   * @param priority - Priority order (1 = primary contact)
   * @returns Created contact with 'relationship' field
   */
  createContact: async (
      name: string,
      phone: string,
      relationship: string,
      priority: number
  ) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/safety-contacts/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        name,
        phone,
        contact_relationship: relationship,  // Transform to backend field name
        priority,
      }),
    });
    if (!response.ok) throw new Error('Failed to create contact');
    const contact = await response.json();

    // Transform backend field name to frontend field name
    return {
      ...contact,
      relationship: contact.contact_relationship,
    };
  },

  /**
   * Update emergency contact.
   * All fields are optional - only provided fields are updated.
   * @param contactId - Contact ID
   * @param data - Fields to update
   * @returns Updated contact with 'relationship' field
   */
  updateContact: async (
      contactId: number,
      data: {
        name?: string;
        phone?: string;
        relationship?: string;
        priority?: number;
      }
  ) => {
    const token = await getToken();

    // Transform frontend field name to backend field name
    const backendData: any = {};
    if (data.name !== undefined) backendData.name = data.name;
    if (data.phone !== undefined) backendData.phone = data.phone;
    if (data.relationship !== undefined) backendData.contact_relationship = data.relationship;
    if (data.priority !== undefined) backendData.priority = data.priority;

    const response = await fetch(`${API_URL}/safety-contacts/${contactId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(backendData),
    });
    if (!response.ok) throw new Error('Failed to update contact');
    const contact = await response.json();

    // Transform backend field name to frontend field name
    return {
      ...contact,
      relationship: contact.contact_relationship,
    };
  },

  /**
   * Delete emergency contact permanently.
   * @param contactId - Contact ID
   * @returns Deletion confirmation
   */
  deleteContact: async (contactId: number) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/safety-contacts/${contactId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to delete contact');
    return response.json();
  },
};

export const aiService = {
  regeneratePlan: async (healthData?: { steps?: number; distance?: number; calories?: number; heartRate?: number; sleep?: number }) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/ai/regenerate-plan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ health_data: healthData || null }),
    });
    if (!response.ok) throw new Error('Failed to regenerate plan');
    return response.json();
  },

  generatePlan: async (healthData?: { steps?: number; distance?: number; calories?: number; heartRate?: number; sleep?: number }) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/ai/generate-plan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ health_data: healthData || null }),
    });
    if (!response.ok) throw new Error('Failed to generate plan');
    return response.json();
  },

  getCurrentPlan: async () => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/ai/current-plan`, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to get current plan');
    return response.json();
  },

  getCycleTips: async (phase: string) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/ai/cycle-tips?phase=${phase}`, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to get cycle tips');
    return response.json();
  },

  markDayUnavailable: async (date: string, reason?: string) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/ai/mark-unavailable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ date, reason }),
    });
    if (!response.ok) throw new Error('Failed to mark day unavailable');
    return response.json();
  },

  removeDayUnavailable: async (date: string) => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/ai/unavailable/${date}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to remove unavailable day');
    return response.json();
  },

  getUnavailableDays: async () => {
    const token = await getToken();
    const response = await fetch(`${API_URL}/ai/unavailable`, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!response.ok) throw new Error('Failed to get unavailable days');
    return response.json();
  },
};