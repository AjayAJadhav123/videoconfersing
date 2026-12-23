// Backend API Configuration
const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "http://localhost:8080";

export const API_BASE_URL = `${BACKEND_URL}/api`;
export const SOCKET_URL = BACKEND_URL;

// API Endpoints
export const API_ENDPOINTS = {
  LOGIN: `${API_BASE_URL}/users/login`,
  REGISTER: `${API_BASE_URL}/users/register`,
  ADD_TO_ACTIVITY: `${API_BASE_URL}/users/add_to_activity`,
  GET_ALL_ACTIVITY: `${API_BASE_URL}/users/get_all_activity`,
  
  // Meeting endpoints
  CREATE_MEETING: `${API_BASE_URL}/meetings/create`,
  VALIDATE_MEETING_ACCESS: `${API_BASE_URL}/meetings/validate-access`,
  GET_MEETING_INFO: `${API_BASE_URL}/meetings/info`,
  END_MEETING: `${API_BASE_URL}/meetings/end`,
};
