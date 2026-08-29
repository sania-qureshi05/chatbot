export type TidinessStatus = "TIDY" | "MOSTLY_TIDY" | "UNORGANIZED";
export type ObjectStatus = "proper" | "misplaced" | "needs_attention" | "not_detected";

export interface BoundingBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface DetectedObject {
  label: string;
  class_id: number;
  status: ObjectStatus;
  confidence: number;
  box: BoundingBox | null;
  reason: string | null;
}

export interface AnalysisResult {
  id: string | null;
  status: TidinessStatus;
  overall_score: number;
  confidence: number;
  objects: DetectedObject[];
  issues: string[];
  recommendations: string[];
  image_path: string;
  annotated_image_path: string | null;
  is_demo: boolean;
  created_at: string;
}

export interface AnalysisRecord extends AnalysisResult {
  id: string;
}

export interface HealthResponse {
  status: "ok";
  demo_mode: boolean;
  mongo_connected: boolean;
  model_loaded: boolean;
}

export interface ModelStatusResponse {
  demo_mode: boolean;
  model_available: boolean;
  weights_path: string | null;
  dataset_status: string;
  num_train_images: number;
  num_val_images: number;
  num_test_images: number;
  num_classes: number;
  class_names: Record<string, string>;
}

export interface PerClassMetric {
  precision: number | null;
  recall: number | null;
  map50?: number | null;
  f1?: number | null;
  tp?: number;
  fp?: number;
  fn?: number;
}

export interface ModelMetricsResponse {
  model_available: boolean;
  is_demo_data: boolean;
  precision?: number | null;
  recall?: number | null;
  f1?: number | null;
  map50?: number | null;
  map50_95?: number | null;
  model_performance_score?: number | null;
  per_class: Record<string, PerClassMetric>;
  training?: Record<string, unknown> | null;
  validation?: Record<string, unknown> | null;
  test?: Record<string, unknown> | null;
  message?: string | null;
}

export interface ClassInfo {
  class_id: number;
  name: string;
}

export interface DatasetStatusResponse {
  status: "READY" | "NO DATA" | "ISSUES FOUND";
  num_train_images: number;
  num_val_images: number;
  num_test_images: number;
  num_classes: number;
  class_counts: Record<string, number>;
  issues_found: number;
}

export interface TrainingStartResponse {
  training_id: string;
  status: "queued" | "running" | "completed" | "failed";
}

export interface TrainingProgressResponse {
  training_id: string;
  status: "queued" | "running" | "completed" | "failed";
  epoch: number | null;
  total_epochs: number | null;
  metrics: Record<string, unknown>;
  log_tail: string[];
  error: string | null;
}
