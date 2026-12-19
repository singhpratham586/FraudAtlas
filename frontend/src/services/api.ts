import type {
  DashboardData,
  OverviewMetrics,
  Transaction,
  DetectionRunResponse,
  BusinessImpactSimResponse,
  SQLQueryItem,
  SQLQueryResult,
  Investigation,
  UserAccount,
  EvaluateSheetResponse,
  NetworkGraphResponse,
  WhatIfResponse,
  AuditEvent,
  GovernanceBenchmarksResponse,
  DataQualityReport,
} from "../types";

const BASE_URL = import.meta.env.VITE_API_URL || "/api";

async function fetchJson<T>(
  endpoint: string,
  options?: RequestInit,
): Promise<T> {
  const url = `${BASE_URL}${endpoint}`;
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "X-FraudAtlas": "1",
      ...options?.headers,
    },
    ...options,
  });

  if (!response.ok) {
    if (response.status === 401 && !endpoint.startsWith("/auth"))
      window.dispatchEvent(new Event("expired"));
    const problem = await response.json().catch(() => ({}));
    throw new Error(problem.detail || "Service unavailable. Please try again.");
  }
  return response.json();
}

export const api = {
  // Analytics
  getOverview: (category?: string, risk?: string) => {
    const params = new URLSearchParams();
    if (category && category !== "all")
      params.append("merchant_category", category);
    if (risk && risk !== "all") params.append("risk_level", risk);
    return fetchJson<OverviewMetrics>(
      `/analytics/overview?${params.toString()}`,
    );
  },

  getDashboard: (category?: string, risk?: string) => {
    const params = new URLSearchParams();
    if (category && category !== "all")
      params.append("merchant_category", category);
    if (risk && risk !== "all") params.append("risk_level", risk);
    return fetchJson<DashboardData>(
      `/analytics/dashboard?${params.toString()}`,
    );
  },

  // Transactions
  getTransactions: (params: {
    alertsOnly?: boolean;
    page?: number;
    pageSize?: number;
    search?: string;
    merchantCategory?: string;
    riskLevel?: string;
    reviewStatus?: string;
    minAmount?: number;
    maxAmount?: number;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
  }) => {
    const q = new URLSearchParams();
    if (params.alertsOnly) q.set("alerts_only", "true");
    if (params.page) q.append("page", params.page.toString());
    if (params.pageSize) q.append("page_size", params.pageSize.toString());
    if (params.search) q.append("search", params.search);
    if (params.merchantCategory && params.merchantCategory !== "all")
      q.append("merchant_category", params.merchantCategory);
    if (params.riskLevel && params.riskLevel !== "all")
      q.append("risk_level", params.riskLevel);
    if (params.reviewStatus && params.reviewStatus !== "all")
      q.append("review_status", params.reviewStatus);
    if (params.minAmount !== undefined)
      q.append("min_amount", params.minAmount.toString());
    if (params.maxAmount !== undefined)
      q.append("max_amount", params.maxAmount.toString());
    if (params.sortBy) q.append("sort_by", params.sortBy);
    if (params.sortOrder) q.append("sort_order", params.sortOrder);

    return fetchJson<{
      total: number;
      page: number;
      page_size: number;
      total_pages: number;
      transactions: Transaction[];
    }>(`/transactions?${q.toString()}`);
  },

  getTransaction: (id: string) => fetchJson<Transaction>(`/transactions/${id}`),

  updateInvestigation: (
    id: string,
    payload: {
      review_status: string;
      analyst_notes?: string;

      escalation_reason?: string;
    },
  ) =>
    fetchJson<Investigation>(`/transactions/${id}/review`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  // Detection Lab
  getDetectionSummary: () => fetchJson<any>("/detection/summary"),

  runDetection: (payload: {
    iqr?: { feature: string; multiplier: number };
    iforest?: {
      contamination: number;
      features: string[];
      n_estimators?: number;
    };
    timeseries?: {
      velocity_count_threshold: number;
      amount_deviation_sigma: number;
      short_window_seconds: number;
    };
  }) =>
    fetchJson<DetectionRunResponse>("/detection/run", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Business Impact
  simulateBusinessImpact: (payload: {
    cost_per_investigation: number;
    loss_recovery_rate_pct: number;
    unmitigated_loss_multiplier: number;
    risk_score_threshold: number;
    selected_model: string;
  }) =>
    fetchJson<BusinessImpactSimResponse>("/business-impact/simulate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // SQL Insights
  getSQLQueries: () => fetchJson<SQLQueryItem[]>("/sql-insights"),

  executeSQLQuery: (queryId: number) =>
    fetchJson<SQLQueryResult>(`/sql-insights/${queryId}/execute`),

  // Session
  profile: () => fetchJson<UserAccount>("/auth/me"),
  signIn: (mode: "demo" | "login" | "register", data?: object) =>
    fetchJson<UserAccount>("/auth/" + mode, {
      method: "POST",
      body: JSON.stringify(data ?? {}),
    }),
  generate: (count: number, seed: number) =>
    fetchJson<EvaluateSheetResponse>(
      "/datasets/regenerate?total_records=" + count + "&random_seed=" + seed,
      { method: "POST", body: "{}" },
    ),
  saved: () => fetchJson<EvaluateSheetResponse>("/datasets/saved"),
  logout: () =>
    fetchJson<{ success: boolean; message: string }>("/auth/logout", {
      method: "POST",
      body: "{}",
    }),

  // Sheet & Excel Drop Evaluation
  evaluateSheet: (payload: {
    filename: string;
    file_base64?: string;
    csv_text?: string;
    persist_to_db?: boolean;
  }) =>
    fetchJson<EvaluateSheetResponse>("/datasets/evaluate-sheet", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getSampleSheetUrl: () => `${BASE_URL}/datasets/sample-sheet`,

  // Transaction Network Graph
  getNetworkGraph: (params?: {
    limit?: number;
    risk_level?: string;
    min_amount?: number;
    category?: string;
    focus_mules?: boolean;
  }) => {
    const query = new URLSearchParams();
    if (params?.limit) query.append("limit", params.limit.toString());
    if (params?.risk_level && params.risk_level !== "all")
      query.append("risk_level", params.risk_level);
    if (params?.min_amount)
      query.append("min_amount", params.min_amount.toString());
    if (params?.category && params.category !== "all")
      query.append("category", params.category);
    if (params?.focus_mules) query.append("focus_mules", "true");
    return fetchJson<NetworkGraphResponse>(
      `/transactions/network-graph?${query.toString()}`,
    );
  },

  // What-If Detection Scenario Simulator
  simulateWhatIf: (payload: {
    transaction_id?: string;
    amount: number;
    time_since_last_txn_sec: number;
    rolling_count_1h: number;
    merchant_category: string;
    is_device_changed: boolean;
    is_location_changed: boolean;
    user_historical_mean: number;
    user_historical_std: number;
  }) =>
    fetchJson<WhatIfResponse>("/scenarios/simulate-what-if", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Audit Trail
  getAuditTrail: (transactionId: string) =>
    fetchJson<AuditEvent[]>(`/transactions/${transactionId}/audit-trail`),

  // Governance Benchmarking
  getGovernanceBenchmarks: () =>
    fetchJson<GovernanceBenchmarksResponse>("/detection/governance-benchmarks"),

  // Data Quality & Profile Report
  getDataQualityReport: () =>
    fetchJson<DataQualityReport>("/datasets/quality-report"),
};
