// User types
export interface User {
  id: number;
  email: string;
  username: string;
  fullName: string;
  phoneNumber: string;
  age: number;
  height: number;
  weight: number;
  rugbyPosition: string;
}

// Auth types
export interface LoginCredentials {
  email: string;
  password: string;
}

export interface SignupData extends LoginCredentials {
  username: string;
  fullName: string;
  phoneNumber: string;
  age: number;
  height: number;
  weight: number;
  rugbyPosition: string;
}

// API Response
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}
