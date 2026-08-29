import axios from "axios";
import type {
  AnalysisRecord,
  AnalysisResult,
  ClassInfo,
  DatasetStatusResponse,
  HealthResponse,
  ModelMetricsResponse,
  ModelStatusResponse,
  TrainingProgressResponse,
  TrainingStartResponse,
} from "@/types";

const baseURL = import.meta.env.VITE_API_BASE_URL || "";

export const api = axios.create({ baseURL: `${baseURL}/api` });

export async function analyzeRoom(file: File): Promise<AnalysisResult> {
  const form = new FormData();
  form.append("file", file);
  const { data } = await api.post<AnalysisResult>("/analyze", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function getHistory(limit = 50): Promise<AnalysisRecord[]> {
  const { data } = await api.get<AnalysisRecord[]>("/history", { params: { limit } });
  return data;
}

export async function getAnalysis(id: string): Promise<AnalysisRecord> {
  const { data } = await api.get<AnalysisRecord>(`/analysis/${id}`);
  return data;
}

export async function deleteAnalysis(id: string): Promise<void> {
  await api.delete(`/analysis/${id}`);
}

export async function getHealth(): Promise<HealthResponse> {
  const { data } = await api.get<HealthResponse>("/health");
  return data;
}

export async function getModelStatus(): Promise<ModelStatusResponse> {
  const { data } = await api.get<ModelStatusResponse>("/model/status");
  return data;
}

export async function getModelMetrics(): Promise<ModelMetricsResponse> {
  const { data } = await api.get<ModelMetricsResponse>("/model/metrics");
  return data;
}

export async function getModelClasses(): Promise<ClassInfo[]> {
  const { data } = await api.get<ClassInfo[]>("/model/classes");
  return data;
}

export async function getDatasetStatus(): Promise<DatasetStatusResponse> {
  const { data } = await api.get<DatasetStatusResponse>("/dataset/status");
  return data;
}

export async function startTraining(params: {
  model: string;
  epochs: number;
  imgsz: number;
  batch: number;
  device?: string;
}): Promise<TrainingStartResponse> {
  const { data } = await api.post<TrainingStartResponse>("/model/train", params);
  return data;
}

export async function startValidation(): Promise<TrainingStartResponse> {
  const { data } = await api.post<TrainingStartResponse>("/model/validate");
  return data;
}

export async function startTest(): Promise<TrainingStartResponse> {
  const { data } = await api.post<TrainingStartResponse>("/model/test");
  return data;
}

export async function getTrainingProgress(trainingId: string): Promise<TrainingProgressResponse> {
  const { data } = await api.get<TrainingProgressResponse>(`/model/training/${trainingId}`);
  return data;
}

export function resolveMediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const clean = path.replace(/^\/+/, "");
  return `${baseURL}/${clean}`;
}
