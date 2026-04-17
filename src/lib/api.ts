import axios from "axios";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
});

axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.message ||
      error.message ||
      "An unknown error occurred";
    return Promise.reject(new Error(message));
  }
);

const setAuthToken = (token: string | null) => {
  if (token) {
    axiosInstance.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  } else {
    delete axiosInstance.defaults.headers.common["Authorization"];
  }
};

export const api = {
  setAuthToken,
  async get(endpoint: string) {
    const response = await axiosInstance.get(endpoint);
    return response.data;
  },

  async post(endpoint: string, body: any) {
    const response = await axiosInstance.post(endpoint, body);
    return response.data;
  },

  async patch(endpoint: string, body: any) {
    const response = await axiosInstance.patch(endpoint, body);
    return response.data;
  },

  async delete(endpoint: string, body?: any) {
    const response = await axiosInstance.delete(endpoint, { data: body });
    return response.data;
  },

  async upload(url: string, file: File) {
    const response = await axios.put(url, file, {
      headers: {
        "Content-Type": file.type,
      },
    });
    return response;
  },

  async uploadMultipart(endpoint: string, file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const response = await axiosInstance.post(endpoint, formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
    return response.data;
  },
};
